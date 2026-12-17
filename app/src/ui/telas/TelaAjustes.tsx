// Tela Ajustes: conexão com o Google, preferências e informações do aparelho.
import { useEffect, useState } from 'preact/hooks';
import type { Config, Tema } from '../../dominio/tipos';
import { salvarConfig } from '../../dados/repositorio';
import { useConfig } from '../../dados/ganchos';
import { baixarTudo, sincronizar } from '../../sync/motor';
import { APP } from '../../app.config';
import { descreverUltimaSync, ROTULO_STATUS, useSync } from '../../sync/ganchos';
import { useEstado } from '../estado';
import { aplicarTema } from '../tema';
import { useEntidade } from '../../dados/ganchos';
import { ordenarCategorias } from '../../dominio/categorias';
import { ordenarUsuarios } from '../../dominio/usuarios';
import { usePessoas } from '../acoes/pessoas';
import { useSessao, useUsuario } from '../sessao';
import { AJUSTE_MAX_X, AJUSTE_MAX_Y, POR_FOLHA } from '../../dominio/etiquetas';
import { novoEquipamento } from '../../dominio/equipamentos';
import { baixar, compartilhar, gerarPdfEtiquetas, podeCompartilhar } from '../etiquetas/gerarPdf';

export function TelaAjustes() {
  return (
    <>
      <header class="cabecalho">
        <h1>Ajustes</h1>
      </header>
      <div class="conteudo ajustes">
        <CartaoConta />
        <CartaoUsuarios />
        <CartaoCategorias />
        <CartaoImpressao />
        <CartaoGoogle />
        <CartaoPreferencias />
        <CartaoAparelho />
      </div>
    </>
  );
}

/* ---------------- Conta, pessoas e categorias ---------------- */

function CartaoConta() {
  const eu = useUsuario();
  const { sair } = useSessao();
  const { abrirPainel, perguntar } = useEstado();
  async function aoSair(trocar: boolean) {
    const r = await perguntar(
      trocar ? 'Trocar de usuário?' : 'Sair do app neste aparelho?',
      [{ valor: 'sim', rotulo: trocar ? 'Trocar' : 'Sair' }],
      trocar ? 'Você sai e a outra pessoa entra com o nome e o PIN dela.' : 'Para entrar de novo, basta o PIN.',
    );
    if (r) await sair(trocar);
  }
  return (
    <section class="cartao">
      <h2>Minha conta</h2>
      <p class="dica">
        Você entrou como <strong>{eu.nome}</strong>
        {eu.administrador ? ' (administrador)' : ''}.
      </p>
      <div class="linha">
        <button class="botao" onClick={() => abrirPainel({ tipo: 'meu-pin' })}>Trocar meu PIN</button>
        <button class="botao" onClick={() => aoSair(true)}>Trocar de usuário</button>
        <button class="botao perigo" onClick={() => aoSair(false)}>Sair</button>
      </div>
    </section>
  );
}

function CartaoUsuarios() {
  const eu = useUsuario();
  const { abrirPainel } = useEstado();
  const { pessoas, erro } = usePessoas();
  if (!eu.administrador) return null;
  return (
    <section class="cartao">
      <h2>Pessoas que usam o app</h2>
      {!pessoas ? (
        <p class="dica">{erro ? `Sem conexão com o servidor (${erro.replace(/\. O app.*$/, '')}). A lista precisa de internet.` : 'Carregando…'}</p>
      ) : (
        <ul class="lista-itens compacta">
          {ordenarUsuarios(pessoas).map((u) => (
            <li key={u.id}>
              <button class={`linha-item${u.ativo ? '' : ' baixado'}`} onClick={() => abrirPainel({ tipo: 'usuario', id: u.id })}>
                <span class="linha-item-texto">
                  <strong>{u.nome}</strong>
                  <small>{[u.administrador && 'Administrador', !u.ativo && 'Inativo', u.id === eu.id && 'você'].filter(Boolean).join(' · ') || 'Usuário'}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div class="linha">
        <button class="botao primario" disabled={!pessoas} onClick={() => abrirPainel({ tipo: 'usuario' })}>Cadastrar pessoa</button>
      </div>
      <p class="dica">Toque numa pessoa para trocar o PIN dela (se esqueceu) ou desativá-la. Precisa de internet.</p>
    </section>
  );
}

function CartaoCategorias() {
  const eu = useUsuario();
  const { abrirPainel } = useEstado();
  const categorias = ordenarCategorias(useEntidade('categorias'));
  if (!eu.administrador) return null;
  return (
    <section class="cartao">
      <h2>Categorias</h2>
      <div class="chips">
        {categorias.map((c) => (
          <button key={c.id} class={`chip${c.status === 'inativa' ? ' inativa' : ''}`} onClick={() => abrirPainel({ tipo: 'categoria', id: c.id })}>
            <span class="prefixo">{c.prefixo}</span> {c.nome}
          </button>
        ))}
      </div>
      <div class="linha">
        <button class="botao primario" onClick={() => abrirPainel({ tipo: 'categoria' })}>Nova categoria</button>
      </div>
    </section>
  );
}

/* ---------------- Impressão das etiquetas ---------------- */

const passos = (max: number) => {
  const lista: number[] = [];
  for (let v = -max; v <= max + 1e-9; v += 0.5) lista.push(Math.round(v * 10) / 10);
  return lista;
};

function CartaoImpressao() {
  const config = useConfig();
  const [gerando, setGerando] = useState(false);

  /** Folha inteira com etiquetas de exemplo (não mexe em nenhum equipamento). */
  async function folhaDeTeste() {
    setGerando(true);
    const exemplos = Array.from({ length: POR_FOLHA }, (_, i) =>
      novoEquipamento({ id: `teste-${i}`, codigo: `TST-${String(i + 1).padStart(3, '0')}`, nome: 'Folha de teste — confira o corte' }),
    );
    const blob = await gerarPdfEtiquetas(exemplos, { pular: 0, ajuste: { x: config.etiqueta_ajuste_x, y: config.etiqueta_ajuste_y } });
    const arquivo = new File([blob], 'folha-de-teste-etiquetas.pdf', { type: 'application/pdf' });
    setGerando(false);
    if (podeCompartilhar(arquivo)) await compartilhar(arquivo).catch(() => baixar(arquivo));
    else baixar(arquivo);
  }

  return (
    <section class="cartao">
      <h2>Impressão das etiquetas</h2>
      <p class="dica">
        Se a impressora deslocar o desenho, imprima a folha de teste em papel comum, compare com o corte e ajuste aqui (vale para
        este aparelho).
      </p>
      <div class="preferencias">
        <Numero
          rotulo="Mover para a direita (mm; negativo = esquerda)"
          sufixo="mm"
          valor={config.etiqueta_ajuste_x}
          opcoes={passos(AJUSTE_MAX_X)}
          aoMudar={(v) => salvarConfig({ etiqueta_ajuste_x: v })}
        />
        <Numero
          rotulo="Mover para baixo (mm; negativo = cima)"
          sufixo="mm"
          valor={config.etiqueta_ajuste_y}
          opcoes={passos(AJUSTE_MAX_Y)}
          aoMudar={(v) => salvarConfig({ etiqueta_ajuste_y: v })}
        />
      </div>
      <div class="linha">
        <button class="botao" disabled={gerando} onClick={folhaDeTeste}>
          {gerando ? 'Gerando…' : 'Gerar folha de teste'}
        </button>
      </div>
    </section>
  );
}

/* ---------------- Sincronização ---------------- */

function CartaoGoogle() {
  const sync = useSync();
  const eu = useUsuario();
  const { avisar } = useEstado();
  const [ocupado, setOcupado] = useState(false);
  const [, forcarRelogio] = useState(0);

  useEffect(() => {
    const id = setInterval(() => forcarRelogio((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  async function aoBaixarTudo() {
    setOcupado(true);
    await baixarTudo();
    setOcupado(false);
    avisar({ texto: 'Dados da planilha conferidos' });
  }

  return (
    <section class="cartao">
      <h2>Sincronização</h2>
      <div class="sync-painel">
        <div class={`sync-status ${sync.status}`}>
          <span class={`status-ponto ${sync.status}`} />
          <strong>{ROTULO_STATUS[sync.status]}</strong>
          <span>
            {sync.pendentes > 0 ? `${sync.pendentes} alteraç${sync.pendentes > 1 ? 'ões' : 'ão'} a enviar · ` : ''}
            última sincronização: {descreverUltimaSync(sync.ultimaSync)}
          </span>
        </div>
        {sync.erro && <p class="erros" role="alert">{sync.erro}</p>}
        <div class="linha">
          <button class="botao primario" disabled={sync.status === 'sincronizando'} onClick={() => sincronizar()}>
            Sincronizar agora
          </button>
          <button class="botao" disabled={ocupado} onClick={aoBaixarTudo}>
            Baixar tudo de novo
          </button>
          {eu.administrador && sync.planilha && (
            <a class="botao" href={sync.planilha} target="_blank" rel="noopener noreferrer">
              Abrir planilha
            </a>
          )}
        </div>
        <p class="dica">
          Tudo fica guardado na planilha do Google e chega aos outros celulares sozinho: ao abrir o app, logo depois de cada
          alteração, quando a internet volta e a cada 5 minutos. Sem internet, o app continua funcionando e envia depois.
        </p>
      </div>
    </section>
  );
}

/* ---------------- Preferências ---------------- */

const TEMAS: { valor: Tema; rotulo: string }[] = [
  { valor: 'sistema', rotulo: 'Sistema' },
  { valor: 'claro', rotulo: 'Claro' },
  { valor: 'escuro', rotulo: 'Escuro' },
];

function CartaoPreferencias() {
  const config = useConfig();
  const mudar = (parcial: Partial<Config>) => salvarConfig(parcial);
  const escolherTema = (tema: Tema) => {
    aplicarTema(tema);
    mudar({ tema });
  };

  return (
    <section class="cartao">
      <h2>Preferências</h2>
      <div class="preferencias">
        <label>
          <span>Tema</span>
          <div class="segmentado pequeno" role="radiogroup" aria-label="Tema">
            {TEMAS.map((t) => (
              <button key={t.valor} type="button" role="radio" aria-checked={config.tema === t.valor} onClick={() => escolherTema(t.valor)}>
                {t.rotulo}
              </button>
            ))}
          </div>
        </label>
      </div>
      <p class="dica">As preferências valem para este aparelho. “Sistema” acompanha o modo claro/escuro do aparelho.</p>
    </section>
  );
}

export function Numero(props: { rotulo: string; sufixo: string; valor: number; opcoes: number[]; aoMudar: (v: number) => void }) {
  return (
    <label>
      <span>{props.rotulo}</span>
      <span class="linha">
        <select class="campo" value={props.valor} onChange={(e) => props.aoMudar(Number(e.currentTarget.value))}>
          {props.opcoes.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
        {props.sufixo}
      </span>
    </label>
  );
}

/* ---------------- Este aparelho ---------------- */

function CartaoAparelho() {
  const [persistente, setPersistente] = useState<boolean | null>(null);
  const [uso, setUso] = useState<string>('');

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistente).catch(() => setPersistente(null));
    navigator.storage
      ?.estimate?.()
      .then((e) => setUso(e.usage ? `${(e.usage / 1024 / 1024).toFixed(1)} MB` : ''))
      .catch(() => undefined);
  }, []);

  return (
    <section class="cartao">
      <h2>Este aparelho</h2>
      <ul class="info-lista">
        <li>
          <span>Proteção dos dados locais</span>
          <strong>
            {persistente === null ? '—' : persistente ? '✔ Ativa' : '⚠ Inativa (instale o app na tela inicial)'}
          </strong>
        </li>
        {uso && (
          <li>
            <span>Espaço usado</span>
            <strong>{uso}</strong>
          </li>
        )}
        <li>
          <span>Pensado para</span>
          <strong>{APP.dispositivos.join(', ')}</strong>
        </li>
        <li>
          <span>Versão do app</span>
          <strong>{__VERSAO__}</strong>
        </li>
      </ul>
    </section>
  );
}
