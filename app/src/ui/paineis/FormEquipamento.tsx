// Formulário do equipamento (painel lateral; tela cheia no celular).
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Equipamento, EstadoConservacao, Origem } from '../../dominio/tipos';
import {
  codigoAoMudarCategoria,
  descreverCodigos,
  formatarCodigo,
  formatarReais,
  lerCodigo,
  proximoNumero,
  lerReais,
  gerarCodigos,
  locaisUsados,
  MOTIVOS_BAIXA,
  novoEquipamento,
  QTD_MAXIMA_LOTE,
  ROTULO_ESTADO,
  ROTULO_ORIGEM,
  validarEquipamento,
} from '../../dominio/equipamentos';
import { ordenarCategorias } from '../../dominio/categorias';
import { buscar, novoId } from '../../dados/repositorio';
import { useEntidade } from '../../dados/ganchos';
import { cadastrarEquipamentos, darBaixa, excluirEquipamento, reativar, salvarEquipamento } from '../acoes/equipamentos';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { irPara } from '../rotas';

const ESTADOS = Object.keys(ROTULO_ESTADO) as EstadoConservacao[];
const ORIGENS = Object.keys(ROTULO_ORIGEM) as Exclude<Origem, ''>[];

export function FormEquipamento({ id, categoriaId }: { id?: string; categoriaId?: string }) {
  const { fecharPainel, avisar, perguntar } = useEstado();
  const usuario = useUsuario();
  const todos = useEntidade('equipamentos');
  const categorias = ordenarCategorias(useEntidade('categorias'));
  const [eq, setEq] = useState<Equipamento | null>(null);
  const [quantidade, setQuantidade] = useState('1');
  const [erros, setErros] = useState<string[]>([]);
  const [mais, setMais] = useState(false);
  const [valorTexto, setValorTexto] = useState('');
  const nomeRef = useRef<HTMLInputElement>(null);
  const novo = !id;

  useEffect(() => {
    (async () => {
      const existente = id ? await buscar('equipamentos', id) : undefined;
      setEq(existente ?? novoEquipamento({ id: novoId(), categoria_id: categoriaId ?? '', cadastrado_por: usuario.nome }));
      setMais(!!existente && !!(existente.marca_modelo || existente.numero_serie || existente.origem || existente.data_aquisicao || existente.observacoes));
      setValorTexto(existente?.valor != null ? formatarReais(existente.valor).replace('R$', '').trim() : '');
      setQuantidade('1');
      setErros([]);
      if (!existente) setTimeout(() => nomeRef.current?.focus(), 50);
    })();
  }, [id]);

  if (!eq) return null;
  const mudar = (parcial: Partial<Equipamento>) => setEq({ ...eq, ...parcial });
  const categoria = categorias.find((c) => c.id === eq.categoria_id);
  const qtd = Number(quantidade);
  const ativas = categorias.filter((c) => c.status === 'ativa' || c.id === eq.categoria_id);

  // Código que será usado (novo: calculado na hora; existente: recalculado se trocar a categoria)
  const codigoPrevisto = novo
    ? categoria
      ? descreverCodigos(gerarCodigos(categoria.prefixo, Number.isInteger(qtd) && qtd > 0 ? Math.min(qtd, QTD_MAXIMA_LOTE) : 1, todos))
      : '—'
    : eq.codigo;

  function escolherCategoria(catId: string) {
    const nova = categorias.find((c) => c.id === catId)!;
    if (novo) return mudar({ categoria_id: catId });
    const codigo = codigoAoMudarCategoria(eq!, nova, todos);
    mudar({ categoria_id: catId, codigo });
  }

  async function salvar(e: Event) {
    e.preventDefault();
    const final: Equipamento = {
      ...eq!,
      nome: eq!.nome.trim(),
      local: eq!.local.trim(),
      marca_modelo: eq!.marca_modelo.trim(),
      numero_serie: eq!.numero_serie.trim(),
      observacoes: eq!.observacoes.trim(),
      valor: lerReais(valorTexto),
    };
    const problemas = validarEquipamento(final, novo ? qtd : 1);
    setErros(problemas);
    if (problemas.length) return;
    if (novo) {
      const { codigos, desfazer } = await cadastrarEquipamentos(final, categoria!, qtd);
      fecharPainel();
      avisar({ texto: codigos.length > 1 ? `${codigos.length} equipamentos cadastrados (${descreverCodigos(codigos)})` : `${codigos[0]} cadastrado`, desfazer });
    } else {
      const desfazer = await salvarEquipamento(final);
      fecharPainel();
      avisar({ texto: `${final.codigo} salvo`, desfazer });
    }
  }

  async function baixa() {
    const motivo = await perguntar(
      `Dar baixa em ${eq!.codigo}?`,
      MOTIVOS_BAIXA.map((m) => ({ valor: m, rotulo: m })),
      'O equipamento sai da lista principal, mas continua registrado (dá para reativar depois).',
    );
    if (!motivo) return;
    const desfazer = await darBaixa(eq!, motivo);
    fecharPainel();
    avisar({ texto: `Baixa registrada: ${eq!.codigo}`, desfazer });
  }

  async function excluir() {
    const r = await perguntar(
      `Excluir ${eq!.codigo}?`,
      [{ valor: 'sim', rotulo: 'Excluir', estilo: 'perigo' }],
      'Use "Excluir" só para cadastros feitos por engano. Para equipamento que quebrou ou saiu, use "Dar baixa".',
    );
    if (!r) return;
    const desfazer = await excluirEquipamento(eq!);
    fecharPainel();
    avisar({ texto: `${eq!.codigo} excluído`, desfazer });
  }

  async function voltar() {
    const desfazer = await reativar(eq!);
    fecharPainel();
    avisar({ texto: `${eq!.codigo} reativado`, desfazer });
  }

  const recodificado = !novo && eq.codigo !== todos.find((t) => t.id === eq.id)?.codigo;

  return (
    <form class="formulario" onSubmit={salvar}>
      <div class="codigo-destaque">
        <span>{novo && qtd > 1 ? 'Códigos' : 'Código'}</span>
        <strong>{codigoPrevisto}</strong>
        {!novo && (eq.etiqueta_impressa ? <small>Etiqueta impressa</small> : <small class="pendente">Sem etiqueta</small>)}
      </div>
      {!novo && todos.some((t) => t.id !== eq.id && t.status !== 'excluido' && t.codigo === eq.codigo) && (
        <div class="alerta">
          Outro equipamento tem o mesmo código (cadastrados ao mesmo tempo em dois celulares sem internet).{' '}
          <button
            type="button"
            class="botao"
            onClick={() => {
              const prefixo = lerCodigo(eq.codigo)?.prefixo ?? categoria?.prefixo ?? 'OUT';
              mudar({ codigo: formatarCodigo(prefixo, proximoNumero(prefixo, todos, eq.id)), etiqueta_impressa: false });
            }}
          >
            Gerar código novo
          </button>
        </div>
      )}
      {eq.status === 'baixado' && <p class="alerta">Este equipamento recebeu baixa ({eq.motivo_baixa || 'sem motivo'}).</p>}

      <label class="rotulo">
        Nome do equipamento
        <input
          ref={nomeRef}
          class="campo campo-titulo"
          placeholder="Ex.: Cabo XLR 10 m"
          value={eq.nome}
          onInput={(e) => mudar({ nome: e.currentTarget.value })}
          enterKeyHint="next"
        />
      </label>

      <fieldset>
        <legend>Categoria</legend>
        <div class="chips">
          {ativas.map((c) => (
            <button key={c.id} type="button" class="chip" aria-pressed={eq.categoria_id === c.id} onClick={() => escolherCategoria(c.id)}>
              {c.nome}
            </button>
          ))}
        </div>
        {recodificado && <p class="dica">O código mudou porque a etiqueta ainda não foi impressa.</p>}
        {!novo && eq.etiqueta_impressa && <p class="dica">Etiqueta já impressa: o código não muda ao trocar a categoria.</p>}
      </fieldset>

      {novo && (
        <label class="rotulo">
          Quantos iguais?
          <span class="linha">
            <input
              class="campo campo-curto"
              inputMode="numeric"
              value={quantidade}
              onInput={(e) => setQuantidade(e.currentTarget.value.replace(/\D/g, '').slice(0, 2))}
            />
            <small class="dica">Cada um recebe um código e uma etiqueta.</small>
          </span>
        </label>
      )}

      <label class="rotulo">
        Local
        <input class="campo" list="locais" placeholder="Ex.: Altar, Sacristia, Armário do som" value={eq.local} onInput={(e) => mudar({ local: e.currentTarget.value })} />
        <datalist id="locais">
          {locaisUsados(todos).map((l) => <option key={l} value={l} />)}
        </datalist>
      </label>

      <label class="rotulo">
        Valor do bem {novo && qtd > 1 ? '(de cada um)' : ''}
        <span class="campo-reais">
          <span>R$</span>
          <input class="campo" inputMode="decimal" placeholder="0,00 (opcional)" value={valorTexto} onInput={(e) => setValorTexto(e.currentTarget.value)} />
        </span>
        <small class="dica">Só quem entra no app vê o valor; ele não aparece na lista do QR code.</small>
      </label>

      <fieldset>
        <legend>Estado de conservação</legend>
        <div class="chips">
          {ESTADOS.map((s) => (
            <button key={s} type="button" class={`chip estado-${s}`} aria-pressed={eq.estado === s} onClick={() => mudar({ estado: s })}>
              {ROTULO_ESTADO[s]}
            </button>
          ))}
        </div>
      </fieldset>

      {!mais ? (
        <button type="button" class="link" onClick={() => setMais(true)}>
          + Mais detalhes (marca, nº de série, origem…)
        </button>
      ) : (
        <>
          <div class="linha campos-duplos">
            <label class="rotulo">
              Marca / modelo
              <input class="campo" value={eq.marca_modelo} onInput={(e) => mudar({ marca_modelo: e.currentTarget.value })} />
            </label>
            <label class="rotulo">
              Nº de série
              <input class="campo" value={eq.numero_serie} onInput={(e) => mudar({ numero_serie: e.currentTarget.value })} />
            </label>
          </div>
          <fieldset>
            <legend>Origem</legend>
            <div class="chips">
              {ORIGENS.map((o) => (
                <button key={o} type="button" class="chip" aria-pressed={eq.origem === o} onClick={() => mudar({ origem: eq.origem === o ? '' : o })}>
                  {ROTULO_ORIGEM[o]}
                </button>
              ))}
            </div>
          </fieldset>
          <label class="rotulo">
            Data de aquisição
            <input type="date" class="campo" value={eq.data_aquisicao ?? ''} onInput={(e) => mudar({ data_aquisicao: e.currentTarget.value || null })} />
          </label>
          <label class="rotulo">
            Observações
            <textarea class="campo" rows={3} value={eq.observacoes} onInput={(e) => mudar({ observacoes: e.currentTarget.value })} />
          </label>
        </>
      )}

      {!novo && (
        <label class="interruptor">
          <span>
            Etiqueta impressa
            <small>Desmarque para imprimir de novo.</small>
          </span>
          <input type="checkbox" checked={eq.etiqueta_impressa} onChange={(e) => mudar({ etiqueta_impressa: e.currentTarget.checked })} />
        </label>
      )}

      {!novo && (
        <p class="dica pequena">
          Cadastrado por {eq.cadastrado_por || '—'} em {new Date(eq.criado_em).toLocaleDateString('pt-BR')}.
        </p>
      )}

      {erros.length > 0 && (
        <ul class="erros" role="alert">
          {erros.map((x) => <li key={x}>{x}</li>)}
        </ul>
      )}

      <div class="acoes-form">
        <button type="submit" class="botao primario">{novo ? (qtd > 1 ? `Cadastrar ${qtd}` : 'Cadastrar') : 'Salvar'}</button>
        {!novo && eq.status === 'ativo' && (
          <button type="button" class="botao" onClick={baixa}>Dar baixa</button>
        )}
        {!novo && eq.status === 'ativo' && (
          <button
            type="button"
            class="botao"
            onClick={() => {
              fecharPainel();
              irPara('etiquetas', { ids: eq.id });
            }}
          >
            Etiqueta
          </button>
        )}
        {!novo && eq.status === 'baixado' && (
          <button type="button" class="botao" onClick={voltar}>Reativar</button>
        )}
        {!novo && (
          <button type="button" class="botao perigo" onClick={excluir}>Excluir</button>
        )}
      </div>
    </form>
  );
}
