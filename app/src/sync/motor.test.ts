// Testa o ciclo completo app ↔ servidor usando o MESMO código do Apps Script (backend/nucleo.js e
// backend/acesso_nucleo.js), com a planilha simulada em memória. O "servidor falso" faz o mesmo que
// atender() em backend/api.js.
import 'fake-indexeddb/auto';
import { createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { abrirBanco, fecharBanco, NOME_BANCO } from '../dados/db';
import { buscar, lerInterno, listarFila, salvar, salvarInterno } from '../dados/repositorio';
import { novoEquipamento } from '../dominio/equipamentos';
import { novaCategoria } from '../dominio/categorias';
import { baixarTudo, chamarServidor, lerEstadoSync, sincronizar, aoTerminarSessao } from './motor';
import { APP } from '../app.config';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const acesso = require('../../../backend/acesso_nucleo.js');

const URL = 'https://exemplo/exec';
let tabelas: Record<string, ReturnType<typeof nucleo.tabelaEmMemoria>>;
let ctxBase: { usuarios: unknown; sessoes: unknown };
let relogio = 0;
let agoraFixo: string | null = null;
const agoraServidor = () => agoraFixo ?? new Date(Date.UTC(2026, 0, 1, 12, 0, relogio++)).toISOString();

const cripto = {
  sha256: (t: string) => createHash('sha256').update(t, 'utf8').digest('hex'),
  aleatorioHex: (n: number) => randomBytes(Math.ceil(n / 2)).toString('hex').slice(0, n),
};

/** O mesmo que atender() em backend/api.js. */
function atender(req: Record<string, unknown>) {
  const ctx = { ...ctxBase, agora: agoraServidor(), cripto };
  const semSessao = acesso.processarAcesso(ctx, req);
  if (semSessao) return semSessao;
  const sessao = acesso.validarSessao(ctx, req.token);
  if (!sessao.ok) return sessao;
  const usuario = acesso.usuarioPublico(sessao.usuario.u);
  const r = acesso.processarAcessoComSessao(ctx, sessao, req);
  if (r) return { ...r, usuario: r.usuario ?? usuario };
  const resposta = nucleo.processar(tabelas, req, ctx.agora, { categorias: usuario.administrador });
  delete resposta.log;
  return { ...resposta, usuario };
}

function instalarServidor() {
  tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
  ctxBase = { usuarios: nucleo.tabelaEmMemoria(), sessoes: nucleo.tabelaEmMemoria() };
  nucleo.garantirCategoriasPadrao(tabelas, agoraServidor());
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const corpo = atender(JSON.parse(String(init.body)));
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(corpo)) } as Response;
  });
}

/** Entra (pelo servidor) e liga a sincronização deste "aparelho". */
async function entrarComo(nome: string, pin: string) {
  const r = await chamarServidor<{ token: string }>({ acao: 'entrar', nome, pin });
  await salvarInterno('_conexao', { url: URL, token: r.token });
  return r.token;
}

beforeEach(async () => {
  agoraFixo = null;
  (APP as { enderecoServidor: string }).enderecoServidor = URL;
  await fecharBanco();
  await new Promise<void>((ok) => {
    const req = indexedDB.deleteDatabase(NOME_BANCO);
    req.onsuccess = req.onerror = req.onblocked = () => ok();
  });
  instalarServidor();
});

const equip = (id: string, nome: string, atualizado = '2026-01-01T10:00:00.000Z') =>
  ({ ...novoEquipamento({ id, nome, codigo: 'CAB-001', categoria_id: 'cat-cab' }), atualizado_em: atualizado, criado_em: atualizado });

describe('login pelo servidor (sem código de conexão)', () => {
  it('primeiro acesso cria o administrador uma única vez', async () => {
    expect((await chamarServidor<{ temUsuarios: boolean }>({ acao: 'estado' })).temUsuarios).toBe(false);
    const r = await chamarServidor<{ token: string; usuario: { administrador: boolean } }>({ acao: 'primeiro_acesso', nome: 'Iristenio', pin: '1234' });
    expect(r.token).toHaveLength(48);
    expect(r.usuario.administrador).toBe(true);
    await expect(chamarServidor({ acao: 'primeiro_acesso', nome: 'Intruso', pin: '0000' })).rejects.toThrow(/já foi criado/);
  });

  it('PIN e sessão ficam embaralhados na planilha', async () => {
    const r = await chamarServidor<{ token: string }>({ acao: 'primeiro_acesso', nome: 'Iristenio', pin: '1234' });
    const planilha = JSON.stringify([ctxBase.usuarios, ctxBase.sessoes].map((t) => (t as { linhas: () => unknown }).linhas()));
    expect(planilha).not.toContain(r.token);
    expect(planilha).not.toMatch(/"1234"/);
  });

  it('entra com nome sem acento/maiúsculas; 5 PINs errados bloqueiam por 15 min', async () => {
    await chamarServidor({ acao: 'primeiro_acesso', nome: 'José', pin: '1234' });
    expect(await entrarComo('  jose ', '1234')).toBeTruthy();
    for (let n = 1; n < 5; n++) await expect(chamarServidor({ acao: 'entrar', nome: 'José', pin: '9999' })).rejects.toThrow('Nome ou PIN incorreto.');
    await expect(chamarServidor({ acao: 'entrar', nome: 'José', pin: '9999' })).rejects.toThrow(/bloqueada por 15 minutos/);
    await expect(chamarServidor({ acao: 'entrar', nome: 'José', pin: '1234' })).rejects.toThrow(/Tente de novo em/);
    agoraFixo = '2026-01-01T13:00:00.000Z'; // 1 hora depois
    expect(await entrarComo('José', '1234')).toBeTruthy();
  });

  it('administrador cadastra pessoas; quem não é administrador não pode', async () => {
    const adm = (await chamarServidor<{ token: string }>({ acao: 'primeiro_acesso', nome: 'Iristenio', pin: '1234' })).token;
    await chamarServidor({ acao: 'salvar_usuario', usuario: { nome: 'Maria', pin: '5555', administrador: false, ativo: true } }, adm);
    await expect(chamarServidor({ acao: 'salvar_usuario', usuario: { nome: 'maria', pin: '1111', administrador: false, ativo: true } }, adm)).rejects.toThrow(/mesmo nome|esse nome/);
    const maria = await entrarComo('Maria', '5555');
    await expect(chamarServidor({ acao: 'usuarios' }, maria)).rejects.toThrow(/Só o administrador/);
    const lista = await chamarServidor<{ usuarios: { nome: string }[] }>({ acao: 'usuarios' }, adm);
    expect(lista.usuarios.map((u) => u.nome)).toEqual(['Iristenio', 'Maria']);
    expect(JSON.stringify(lista)).not.toMatch(/hash|sal/);
  });

  it('desativar a pessoa encerra a sessão dela: o app volta para "Entrar"', async () => {
    const adm = (await chamarServidor<{ token: string }>({ acao: 'primeiro_acesso', nome: 'Iristenio', pin: '1234' })).token;
    await chamarServidor({ acao: 'salvar_usuario', usuario: { nome: 'Maria', pin: '5555', administrador: false, ativo: true } }, adm);
    await entrarComo('Maria', '5555');
    const id = (await chamarServidor<{ usuarios: { id: string; nome: string }[] }>({ acao: 'usuarios' }, adm)).usuarios.find((u) => u.nome === 'Maria')!.id;
    await chamarServidor({ acao: 'salvar_usuario', usuario: { id, nome: 'Maria', administrador: false, ativo: false } }, adm);
    const terminou = vi.fn();
    aoTerminarSessao(terminou);
    await sincronizar();
    expect(terminou).toHaveBeenCalled();
    expect(await lerInterno('_conexao')).toBeUndefined();
    await expect(chamarServidor({ acao: 'entrar', nome: 'Maria', pin: '5555' })).rejects.toThrow('Nome ou PIN incorreto.');
  });

  it('administrador não pode se desativar nem perder o próprio acesso', async () => {
    const r = await chamarServidor<{ token: string; usuario: { id: string } }>({ acao: 'primeiro_acesso', nome: 'Iristenio', pin: '1234' });
    await expect(
      chamarServidor({ acao: 'salvar_usuario', usuario: { id: r.usuario.id, nome: 'Iristenio', administrador: false, ativo: true } }, r.token),
    ).rejects.toThrow(/próprio/);
  });

  it('trocar o próprio PIN; sair encerra a sessão', async () => {
    const t = (await chamarServidor<{ token: string }>({ acao: 'primeiro_acesso', nome: 'Iristenio', pin: '1234' })).token;
    await chamarServidor({ acao: 'meu_pin', pin: '4321' }, t);
    await chamarServidor({ acao: 'sair' }, t);
    await expect(chamarServidor({ acao: 'usuarios' }, t)).rejects.toThrow(/sessão terminou/);
    expect(await entrarComo('Iristenio', '4321')).toBeTruthy();
  });
});

describe('núcleo do backend', () => {
  it('linha ↔ registro preserva tipos (inclusive o valor)', () => {
    const reg = { ...equip('a', 'x'), data_aquisicao: null, etiqueta_impressa: true, valor: 1250.5 };
    expect(nucleo.linhaParaRegistro('equipamentos', nucleo.registroParaLinha('equipamentos', reg, 'T'))).toEqual(reg);
    const semValor = { ...reg, valor: null };
    expect(nucleo.linhaParaRegistro('equipamentos', nucleo.registroParaLinha('equipamentos', semValor, 'T')).valor).toBeNull();
  });
  it('texto que viraria fórmula na planilha é protegido e volta igual', () => {
    const reg = { ...equip('a', '=IMPORTDATA("http://x")'), data_aquisicao: null };
    const linha = nucleo.registroParaLinha('equipamentos', reg, 'T');
    expect(linha[3]).toBe('\'=IMPORTDATA("http://x")');
    expect(nucleo.linhaParaRegistro('equipamentos', linha).nome).toBe('=IMPORTDATA("http://x")');
  });
  it('categorias padrão criadas uma vez só', () => {
    nucleo.garantirCategoriasPadrao(tabelas, 'T');
    expect(tabelas.categorias.linhas()).toHaveLength(8);
  });
});

describe('sincronização com sessão', () => {
  beforeEach(async () => {
    const adm = (await chamarServidor<{ token: string }>({ acao: 'primeiro_acesso', nome: 'Iristenio', pin: '1234' })).token;
    await chamarServidor({ acao: 'salvar_usuario', usuario: { nome: 'Maria', pin: '5555', administrador: false, ativo: true } }, adm);
  });

  it('envia a fila, recebe as categorias da planilha e devolve quem está logado', async () => {
    await entrarComo('Maria', '5555');
    await salvar('equipamentos', equip('e1', 'Cabo XLR'));
    await sincronizar();
    expect(await listarFila()).toHaveLength(0);
    expect(tabelas.equipamentos.linhas().map((l: string[]) => l[3])).toEqual(['Cabo XLR']);
    expect((await buscar('categorias', 'cat-som'))?.prefixo).toBe('SOM');
    expect(lerEstadoSync().status).toBe('sincronizado');
  });

  it('só o administrador altera categorias (o servidor recusa as dos outros)', async () => {
    await entrarComo('Maria', '5555');
    await salvar('categorias', novaCategoria({ id: 'x', nome: 'Projeção', prefixo: 'PRJ' }));
    await sincronizar();
    expect(tabelas.categorias.linhas()).toHaveLength(8);
    expect((await listarFila())[0].ultimo_erro).toMatch(/administrador/);
  });

  it('dois celulares: o que um envia chega ao outro', async () => {
    await entrarComo('Iristenio', '1234');
    await salvar('equipamentos', equip('e1', 'Caixa de som'));
    await sincronizar();
    // "Outro celular": banco local vazio, mesma planilha
    await fecharBanco();
    await new Promise<void>((ok) => {
      const req = indexedDB.deleteDatabase(NOME_BANCO);
      req.onsuccess = req.onerror = req.onblocked = () => ok();
    });
    await entrarComo('Maria', '5555');
    await sincronizar();
    expect((await buscar('equipamentos', 'e1'))?.nome).toBe('Caixa de som');
  });

  it('envia em lotes e "baixar tudo" restaura um aparelho vazio', async () => {
    await entrarComo('Maria', '5555');
    for (let n = 0; n < 120; n++) await salvar('equipamentos', equip(`e${n}`, `item ${n}`));
    await sincronizar();
    expect(await listarFila()).toHaveLength(0);
    expect(tabelas.equipamentos.linhas()).toHaveLength(120);
    await (await abrirBanco()).clear('equipamentos');
    await baixarTudo();
    expect((await buscar('equipamentos', 'e7'))?.nome).toBe('item 7');
  });
});
