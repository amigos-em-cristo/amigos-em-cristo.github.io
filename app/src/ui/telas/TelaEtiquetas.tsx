// Etiquetas: escolher os equipamentos, ver a folha, gerar o PDF e compartilhar (WhatsApp, e-mail…) ou baixar.
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Equipamento } from '../../dominio/tipos';
import { filtrarEquipamentos } from '../../dominio/equipamentos';
import { ordenarCategorias } from '../../dominio/categorias';
import { contarFolhas, POR_FOLHA } from '../../dominio/etiquetas';
import { useConfig, useEntidade } from '../../dados/ganchos';
import { gravar, type Alteracao } from '../../dados/repositorio';
import { useEstado } from '../estado';
import { parametroDaRota } from '../rotas';
import { baixar, compartilhar, enderecoProvisorio, gerarPdfEtiquetas, podeCompartilhar } from '../etiquetas/gerarPdf';
import { IconeEtiqueta } from '../icones';

export function TelaEtiquetas() {
  const { avisar } = useEstado();
  const config = useConfig();
  const todos = useEntidade('equipamentos');
  const categorias = ordenarCategorias(useEntidade('categorias'));
  const ativos = useMemo(() => filtrarEquipamentos(todos, {}), [todos]);
  const [selecao, setSelecao] = useState<Set<string> | null>(null);
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [pular, setPular] = useState('0');
  const [gerando, setGerando] = useState(false);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState('');

  // Seleção inicial: o que veio no endereço (ex.: "Imprimir etiqueta" no equipamento) ou os sem etiqueta
  useEffect(() => {
    if (selecao || !todos.length) return;
    const ids = parametroDaRota('ids');
    setSelecao(new Set(ids ? ids.split(',') : ativos.filter((e) => !e.etiqueta_impressa).map((e) => e.id)));
  }, [todos]);

  const marcados = new Set(selecao ?? []);
  const escolhidos = ativos.filter((e) => marcados.has(e.id));
  const visiveis = categoriaId ? ativos.filter((e) => e.categoria_id === categoriaId) : ativos;
  const nPular = Math.min(Number(pular) || 0, POR_FOLHA - 1);
  const folhas = contarFolhas(escolhidos.length, nPular);
  const semEtiqueta = ativos.filter((e) => !e.etiqueta_impressa);
  const nomeCategoria = (id: string) => categorias.find((c) => c.id === id)?.nome ?? '';

  function mudarSelecao(nova: Set<string>) {
    setSelecao(nova);
    setArquivo(null);
  }
  function alternar(e: Equipamento) {
    const nova = new Set(marcados);
    if (nova.has(e.id)) nova.delete(e.id);
    else nova.add(e.id);
    mudarSelecao(nova);
  }

  async function gerar() {
    setGerando(true);
    setErro('');
    try {
      const blob = await gerarPdfEtiquetas(escolhidos, { pular: nPular, ajuste: { x: config.etiqueta_ajuste_x, y: config.etiqueta_ajuste_y } });
      const data = new Date().toLocaleDateString('sv-SE');
      setArquivo(new File([blob], `etiquetas-amigos-em-cristo-${data}.pdf`, { type: 'application/pdf' }));
      // Regra: gerar o PDF marca as etiquetas como impressas (com "Desfazer", e dá para desmarcar no equipamento)
      const pendentes = escolhidos.filter((e) => !e.etiqueta_impressa);
      if (pendentes.length) {
        await gravar(pendentes.map((e) => ({ entidade: 'equipamentos', registro: { ...e, etiqueta_impressa: true } }) as Alteracao));
        avisar({
          texto: `${pendentes.length} marcado${pendentes.length > 1 ? 's' : ''} como "etiqueta impressa"`,
          desfazer: async () => {
            await gravar(pendentes.map((e) => ({ entidade: 'equipamentos', registro: e }) as Alteracao));
          },
        });
      }
    } catch (x) {
      console.error(x);
      setErro('Não foi possível gerar o PDF. Tente de novo.');
    } finally {
      setGerando(false);
    }
  }

  async function enviar() {
    try {
      await compartilhar(arquivo!);
    } catch {
      baixar(arquivo!);
    }
  }

  if (!ativos.length)
    return (
      <>
        <header class="cabecalho">
          <h1>Etiquetas</h1>
        </header>
        <div class="conteudo">
          <div class="vazio">
            <IconeEtiqueta />
            <strong>Nenhum equipamento cadastrado</strong>
            Cadastre os equipamentos para imprimir as etiquetas.
          </div>
        </div>
      </>
    );

  return (
    <>
      <header class="cabecalho">
        <h1>Etiquetas</h1>
        <span class="sub">{escolhidos.length} escolhida{escolhidos.length === 1 ? '' : 's'}</span>
      </header>
      <div class="conteudo etiquetas">
        {enderecoProvisorio() && (
          <p class="alerta">
            <strong>Versão de testes:</strong> o QR code ainda aponta para o endereço provisório. Imprima as etiquetas
            definitivas depois que o app for publicado.
          </p>
        )}

        <section class="cartao">
          <h2>1. Quais equipamentos?</h2>
          <div class="linha">
            <button class="chip" onClick={() => mudarSelecao(new Set(semEtiqueta.map((e) => e.id)))}>
              Sem etiqueta ({semEtiqueta.length})
            </button>
            <button class="chip" onClick={() => mudarSelecao(new Set([...marcados, ...visiveis.map((e) => e.id)]))}>
              Marcar {categoriaId ? 'os da categoria' : 'todos'}
            </button>
            <button class="chip" onClick={() => mudarSelecao(new Set())}>
              Limpar
            </button>
          </div>
          <div class="chips rolagem-lateral">
            <button class="chip" aria-pressed={!categoriaId} onClick={() => setCategoriaId(null)}>
              Todas
            </button>
            {categorias
              .filter((c) => ativos.some((e) => e.categoria_id === c.id))
              .map((c) => (
                <button key={c.id} class="chip" aria-pressed={categoriaId === c.id} onClick={() => setCategoriaId(categoriaId === c.id ? null : c.id)}>
                  {c.nome}
                </button>
              ))}
          </div>
          <ul class="lista-itens compacta lista-escolha">
            {visiveis.map((e) => (
              <li key={e.id}>
                <label class="linha-item">
                  <input type="checkbox" checked={marcados.has(e.id)} onChange={() => alternar(e)} />
                  <span class="codigo">{e.codigo}</span>
                  <span class="linha-item-texto">
                    <strong>{e.nome}</strong>
                    <small>
                      {nomeCategoria(e.categoria_id)}
                      {e.etiqueta_impressa ? ' · já impressa' : ''}
                    </small>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>

        <section class="cartao">
          <h2>2. Folha</h2>
          <label class="rotulo">
            Pular as primeiras etiquetas (folha já usada)
            <span class="linha">
              <input class="campo campo-curto" inputMode="numeric" value={pular} onInput={(e) => {
                  setPular(e.currentTarget.value.replace(/\D/g, '').slice(0, 2));
                  setArquivo(null);
                }} />
              <small class="dica">de {POR_FOLHA} por folha</small>
            </span>
          </label>
          <MiniFolha pular={nPular} quantidade={escolhidos.length} />
          {escolhidos[0] && <PreviaEtiqueta eq={escolhidos[0]} />}
          <p class="dica">
            Folha A4 adesiva inteira, 5 × 14 etiquetas de 4 × 2 cm. Na impressão, escolha <strong>tamanho real (100%)</strong>,
            sem “ajustar à página”. Depois, recorte nas linhas cinzas.
          </p>
        </section>

        {erro && <p class="erros" role="alert">{erro}</p>}

        {arquivo ? (
          <section class="cartao pdf-pronto">
            <h2>PDF pronto ✔</h2>
            <p class="dica">
              {escolhidos.length} etiqueta{escolhidos.length > 1 ? 's' : ''} em {folhas} folha{folhas > 1 ? 's' : ''}. Envie para quem vai
              imprimir ou abra para imprimir.
            </p>
            <div class="linha">
              {podeCompartilhar(arquivo) && (
                <button class="botao primario" onClick={enviar}>
                  Compartilhar (WhatsApp, e-mail…)
                </button>
              )}
              <button class="botao" onClick={() => baixar(arquivo)}>
                Baixar / abrir PDF
              </button>
            </div>
          </section>
        ) : (
          <div class="barra-gerar">
            <button class="botao primario" disabled={!escolhidos.length || gerando} onClick={gerar}>
              {gerando ? 'Gerando…' : escolhidos.length ? `Gerar PDF · ${escolhidos.length} etiqueta${escolhidos.length > 1 ? 's' : ''} · ${folhas} folha${folhas > 1 ? 's' : ''}` : 'Escolha os equipamentos'}
            </button>
          </div>
        )}
      </div>
    </>
  );
}

/** Desenho da 1ª folha: cinza = já usada (pulada), azul = será impressa agora. */
function MiniFolha({ pular, quantidade }: { pular: number; quantidade: number }) {
  return (
    <div class="mini-folha" aria-label="Prévia da primeira folha">
      {Array.from({ length: POR_FOLHA }, (_, i) => (
        <span key={i} class={i < pular ? 'usada' : i < pular + quantidade ? 'nova' : ''} />
      ))}
    </div>
  );
}

/** Como a etiqueta vai sair (aproximado). */
function PreviaEtiqueta({ eq }: { eq: Equipamento }) {
  return (
    <div class="previa-etiqueta" aria-label="Prévia da etiqueta">
      <div class="previa-qr">
        <svg viewBox="0 0 7 7" aria-hidden="true">
          <path d="M0 0h3v3H0zM4 0h3v3H4zM0 4h3v3H0zM4 4h1v1H4zM6 4h1v1H6zM5 5h1v1H5zM4 6h1v1H4zM6 6h1v1H6z" />
        </svg>
      </div>
      <div class="previa-texto">
        <img src="logo.png" alt="" />
        <strong>{eq.codigo}</strong>
        <small>{eq.nome}</small>
      </div>
    </div>
  );
}
