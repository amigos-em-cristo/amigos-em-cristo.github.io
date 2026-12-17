// Lista de equipamentos: busca, filtro por categoria e "mostrar baixados". Toque abre o formulário.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { filtrarEquipamentos, ROTULO_ESTADO } from '../../dominio/equipamentos';
import { ordenarCategorias } from '../../dominio/categorias';
import { useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { irPara, parametroDaRota } from '../rotas';
import { IconeCaixa, IconeEtiqueta } from '../icones';

export function TelaEquipamentos() {
  const { abrirPainel } = useEstado();
  const todos = useEntidade('equipamentos');
  const categorias = ordenarCategorias(useEntidade('categorias'));
  const [busca, setBusca] = useState('');
  const [categoriaId, setCategoriaId] = useState<string | null>(() => parametroDaRota('categoria'));
  // O filtro fica no endereço (#/equipamentos?categoria=…): o "+" já abre com a categoria escolhida
  const filtrar = (id: string | null) => irPara('equipamentos', id ? { categoria: id } : undefined);
  const [baixados, setBaixados] = useState(false);

  // Vindo do Início ("ver categoria"): aplica o filtro da rota
  useEffect(() => {
    const aoMudar = () => setCategoriaId(parametroDaRota('categoria'));
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, []);

  const lista = useMemo(
    () => filtrarEquipamentos(todos, { busca, categoria_id: categoriaId, incluirBaixados: baixados }),
    [todos, busca, categoriaId, baixados],
  );
  const nomeCategoria = (id: string) => categorias.find((c) => c.id === id)?.nome ?? '—';
  const contagem = (id: string) => todos.filter((e) => e.categoria_id === id && (e.status === 'ativo' || (baixados && e.status === 'baixado'))).length;
  const visiveis = categorias.filter((c) => c.status === 'ativa' || contagem(c.id) > 0);
  const temBaixados = todos.some((e) => e.status === 'baixado');

  return (
    <>
      <header class="cabecalho">
        <h1>Equipamentos</h1>
        <span class="sub">{lista.length} {lista.length === 1 ? 'item' : 'itens'}</span>
      </header>
      <div class="conteudo">
        <div class="filtros">
          <input
            class="campo busca"
            type="search"
            placeholder="Buscar por nome, código ou local"
            value={busca}
            onInput={(e) => setBusca(e.currentTarget.value)}
            enterKeyHint="search"
          />
          <div class="chips rolagem-lateral">
            <button class="chip" aria-pressed={!categoriaId} onClick={() => filtrar(null)}>
              Todas
            </button>
            {visiveis.map((c) => (
              <button key={c.id} class="chip" aria-pressed={categoriaId === c.id} onClick={() => filtrar(categoriaId === c.id ? null : c.id)}>
                {c.nome} <small>{contagem(c.id)}</small>
              </button>
            ))}
          </div>
          {temBaixados && (
            <label class="interruptor compacto">
              <span>Mostrar os que receberam baixa</span>
              <input type="checkbox" checked={baixados} onChange={(e) => setBaixados(e.currentTarget.checked)} />
            </label>
          )}
        </div>

        {lista.length === 0 ? (
          <div class="vazio">
            <IconeCaixa />
            {todos.some((e) => e.status !== 'excluido') ? (
              <strong>Nada encontrado</strong>
            ) : (
              <>
                <strong>Nenhum equipamento ainda</strong>
                Toque no + para cadastrar o primeiro.
              </>
            )}
          </div>
        ) : (
          <ul class="lista-itens">
            {lista.map((e) => (
              <li key={e.id}>
                <button class={`linha-item linha-equip${e.status === 'baixado' ? ' baixado' : ''}`} onClick={() => abrirPainel({ tipo: 'equipamento', id: e.id })}>
                  <span class="codigo">{e.codigo}</span>
                  <span class="linha-item-texto">
                    <strong>{e.nome}</strong>
                    <small>
                      {nomeCategoria(e.categoria_id)}
                      {e.local && ` · ${e.local}`}
                      {e.status === 'baixado' && ` · baixa: ${e.motivo_baixa || '—'}`}
                    </small>
                  </span>
                  {e.estado !== 'bom' && <span class={`selo estado-${e.estado}`}>{ROTULO_ESTADO[e.estado]}</span>}
                  {!e.etiqueta_impressa && e.status === 'ativo' && (
                    <span class="sem-etiqueta" title="Etiqueta ainda não impressa">
                      <IconeEtiqueta />
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
