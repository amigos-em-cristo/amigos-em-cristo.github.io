// Testa o ciclo completo app ↔ backend usando o MESMO núcleo do Apps Script (backend/nucleo.js),
// com a planilha simulada em memória.
import 'fake-indexeddb/auto';
import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { abrirBanco, fecharBanco, NOME_BANCO } from '../dados/db';
import { buscar, lerInterno, listarFila, salvar, salvarInterno } from '../dados/repositorio';
import { novoEquipamento } from '../dominio/equipamentos';
import { baixarTudo, decodificarCodigo, lerEstadoSync, sincronizar } from './motor';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');

const TOKEN = 'segredo';
let tabelas: Record<string, ReturnType<typeof nucleo.tabelaEmMemoria>>;
let relogio = 0;
const agoraServidor = () => new Date(Date.UTC(2026, 0, 1, 12, 0, relogio++)).toISOString();

function instalarServidor() {
  tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const req = JSON.parse(String(init.body));
    const corpo = req.token !== TOKEN ? { ok: false, erro: 'Token inválido', codigo: 401 } : nucleo.processar(tabelas, req, agoraServidor());
    return { ok: true, status: 200, json: async () => corpo } as Response;
  });
}

/** Simula outro aparelho enviando uma alteração direto ao servidor. */
function outroAparelhoEnvia(entidade: string, payload: { id: string }) {
  nucleo.processar(tabelas, { acao: 'sincronizar', operacoes: [{ id: 'x' + payload.id, entidade, registro_id: payload.id, operacao: 'alterar', payload }] }, agoraServidor());
}

beforeEach(async () => {
  await fecharBanco();
  await new Promise<void>((ok) => {
    const req = indexedDB.deleteDatabase(NOME_BANCO);
    req.onsuccess = req.onerror = req.onblocked = () => ok();
  });
  instalarServidor();
  await salvarInterno('_conexao', { url: 'https://exemplo/exec', token: TOKEN });
});

const item = (id: string, nome: string, atualizado = '2026-01-01T10:00:00.000Z') =>
  ({ ...novoEquipamento({ id, nome }), atualizado_em: atualizado, criado_em: atualizado });

describe('código de conexão', () => {
  it('decodifica o formato APP1', () => {
    const b64 = btoa(JSON.stringify({ u: 'https://script.google.com/macros/s/x/exec', t: 'abc' })).replace(/\+/g, '-').replace(/\//g, '_');
    expect(decodificarCodigo(`  APP1:${b64} `)).toEqual({ url: 'https://script.google.com/macros/s/x/exec', token: 'abc' });
    expect(decodificarCodigo('qualquer coisa')).toBeNull();
  });
});

describe('núcleo do backend', () => {
  it('linha ↔ registro preserva tipos', () => {
    const reg = { ...item('a', 'x'), data_aquisicao: null, etiqueta_impressa: true };
    expect(nucleo.linhaParaRegistro('equipamentos', nucleo.registroParaLinha('equipamentos', reg, 'T'))).toEqual(reg);
  });
  it('versão antiga não sobrescreve a mais nova', () => {
    outroAparelhoEnvia('equipamentos', item('a', 'nova', '2026-01-01T12:00:00.000Z'));
    outroAparelhoEnvia('equipamentos', item('a', 'velha', '2026-01-01T09:00:00.000Z'));
    expect(tabelas.equipamentos.linhas()[0][3]).toBe('nova');
  });
});

describe('sincronização', () => {
  it('envia a fila local e a esvazia', async () => {
    await salvar('equipamentos', item('i1', 'Primeiro'));
    await sincronizar();
    expect(await listarFila()).toHaveLength(0);
    expect(tabelas.equipamentos.linhas().map((l: string[]) => l[3])).toEqual(['Primeiro']);
    expect(lerEstadoSync().status).toBe('sincronizado');
  });

  it('recebe o que outro aparelho enviou, sem devolver à fila', async () => {
    outroAparelhoEnvia('equipamentos', item('i9', 'Do celular'));
    await sincronizar();
    expect((await buscar('equipamentos', 'i9'))?.nome).toBe('Do celular');
    expect(await listarFila()).toHaveLength(0);
  });

  it('token inválido vira erro e mantém a fila', async () => {
    await salvarInterno('_conexao', { url: 'https://exemplo/exec', token: 'errado' });
    await salvar('equipamentos', item('i1', 'x'));
    await sincronizar();
    expect(lerEstadoSync().status).toBe('erro');
    expect(await listarFila()).toHaveLength(1);
  });

  it('envia em lotes', async () => {
    for (let n = 0; n < 120; n++) await salvar('equipamentos', item(`i${n}`, `item ${n}`));
    await sincronizar();
    expect(await listarFila()).toHaveLength(0);
    expect(tabelas.equipamentos.linhas()).toHaveLength(120);
  });

  it('"baixar tudo" restaura um aparelho vazio', async () => {
    outroAparelhoEnvia('equipamentos', item('i1', 'a'));
    await sincronizar();
    await (await abrirBanco()).clear('equipamentos');
    await baixarTudo();
    expect((await buscar('equipamentos', 'i1'))?.nome).toBe('a');
  });
});

describe('entidade nova numa versão nova do app', () => {
  it('se o aparelho não conhecia a entidade na última sincronização, baixa tudo uma vez', async () => {
    outroAparelhoEnvia('equipamentos', item('n1', 'Criado antes de o aparelho se atualizar'));
    await salvarInterno('_cursor', '2999-01-01T00:00:00.000Z'); // cursor já passou do registro
    await salvarInterno('_entidades', []); // versão antiga: não conhecia "equipamentos"
    await sincronizar();
    expect((await buscar('equipamentos', 'n1'))?.nome).toBe('Criado antes de o aparelho se atualizar');
    expect(await lerInterno<string[]>('_entidades')).toContain('equipamentos');
  });
});
