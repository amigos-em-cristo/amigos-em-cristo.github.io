// Início: saudação, números gerais e totais por categoria.
import { formatarReais, resolverCodigosRepetidos, resumir } from '../../dominio/equipamentos';
import { ordenarCategorias } from '../../dominio/categorias';
import { useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { irPara } from '../rotas';
import { useUsuario } from '../sessao';
import { IGREJA } from './TelaEntrar';
import { IconeCaixa, IconeEtiqueta, IconeLista } from '../icones';

export function TelaInicio() {
  const { abrirPainel } = useEstado();
  const usuario = useUsuario();
  const todos = useEntidade('equipamentos');
  const categorias = ordenarCategorias(useEntidade('categorias'));
  const r = resumir(todos);
  const { conflitos } = resolverCodigosRepetidos(todos);

  return (
    <>
      <header class="cabecalho cabecalho-inicio">
        <img src="logo.png" alt="Ministério Amigos em Cristo" class="logo-cabecalho" />
        <div>
          <h1>Olá, {usuario.nome}!</h1>
          <span class="sub">{IGREJA}</span>
        </div>
      </header>
      <div class="conteudo">
        {conflitos.map((grupo) => (
          <p key={grupo[0].codigo} class="alerta">
            <strong>Código repetido: {grupo[0].codigo}.</strong> {grupo.length} equipamentos já têm etiqueta com esse código (
            {grupo.map((e) => e.nome).join('; ')}). Abra um deles em Equipamentos, toque em <strong>Gerar código novo</strong> e
            imprima a etiqueta dele de novo.
          </p>
        ))}
        <div class="numeros">
          <button class="numero" onClick={() => irPara('equipamentos')}>
            <strong>{r.ativos}</strong>
            <span>equipamentos</span>
          </button>
          <div class={`numero${r.semEtiqueta ? ' destaque' : ''}`}>
            <strong>{r.semEtiqueta}</strong>
            <span>sem etiqueta</span>
          </div>
          <div class={`numero${r.precisamAtencao ? ' alerta-num' : ''}`}>
            <strong>{r.precisamAtencao}</strong>
            <span>ruins ou sem funcionar</span>
          </div>
        </div>

        <div class="colunas">
          <section class="cartao">
            <h2>
              <IconeLista /> Por categoria
            </h2>
            <ul class="lista-categorias">
              {categorias
                .filter((c) => c.status === 'ativa' || r.porCategoria[c.id])
                .map((c) => (
                  <li key={c.id}>
                    <button onClick={() => irPara('equipamentos', { categoria: c.id })}>
                      <span class="prefixo">{c.prefixo}</span>
                      <span class="nome">{c.nome}</span>
                      <strong>{r.porCategoria[c.id] ?? 0}</strong>
                    </button>
                  </li>
                ))}
            </ul>
            {r.comValor > 0 && (
              <p class="valor-total">
                Valor dos bens: <strong>{formatarReais(r.valorTotal)}</strong>
                {r.comValor < r.ativos && <small> ({r.comValor} de {r.ativos} com valor informado)</small>}
              </p>
            )}
          </section>
          <section class="cartao">
            <h2>
              <IconeCaixa /> Cadastrar
            </h2>
            <p class="dica">
              Toque no <strong>+</strong> para cadastrar. Itens iguais (ex.: 10 cabos XLR) podem ser cadastrados de uma vez: cada
              um ganha seu código.
            </p>
            <button class="botao primario" onClick={() => abrirPainel({ tipo: 'equipamento' })}>
              Cadastrar equipamento
            </button>
          </section>
          <section class="cartao">
            <h2>
              <IconeEtiqueta /> Etiquetas
            </h2>
            <p class="dica">
              {r.semEtiqueta
                ? `${r.semEtiqueta} equipamento${r.semEtiqueta > 1 ? 's' : ''} ainda sem etiqueta.`
                : 'Todos os equipamentos já têm etiqueta.'}{' '}
            </p>
            <button class="botao primario" onClick={() => irPara('etiquetas')}>
              Imprimir etiquetas
            </button>
          </section>
        </div>
      </div>
    </>
  );
}
