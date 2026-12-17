// Núcleo do backend (JavaScript puro, sem APIs do Google).
// Roda no Google Apps Script e também nos testes automáticos do app (Node).
//
// Cada entidade é uma aba da planilha: cabeçalho na linha 1, um registro por linha.
// A última coluna (_recebido_em) marca quando o servidor recebeu a versão — é o que
// permite a cada aparelho baixar "só o que mudou desde a última vez".

const VERSAO_API = 1;

// Tipos: s = texto, s? = texto ou vazio (null), n = número, n? = número ou vazio (null), b = sim/não, j = lista/objeto (JSON)
// Campos novos entram SEMPRE no fim da lista (antes de _recebido_em), com migração em garantirEstrutura().
const ESQUEMA = {
  // ► Nova entidade: acrescente aqui (mesmos campos do tipo em app/src/dominio/tipos.ts).
  equipamentos: {
    aba: 'EQUIPAMENTOS',
    campos: [
      ['id', 's'], ['codigo', 's'], ['categoria_id', 's'], ['nome', 's'], ['marca_modelo', 's'], ['numero_serie', 's'],
      ['local', 's'], ['estado', 's'], ['origem', 's'], ['data_aquisicao', 's?'], ['valor', 'n?'], ['observacoes', 's'],
      ['etiqueta_impressa', 'b'], ['cadastrado_por', 's'], ['status', 's'], ['motivo_baixa', 's'],
      ['criado_em', 's'], ['atualizado_em', 's'],
    ],
  },
  categorias: {
    aba: 'CATEGORIAS',
    campos: [['id', 's'], ['nome', 's'], ['prefixo', 's'], ['status', 's'], ['criado_em', 's'], ['atualizado_em', 's']],
  },
};

const COLUNA_RECEBIDO = '_recebido_em';

// Categorias iniciais (ids fixos), criadas pelo configurar(). Iguais às de app/src/dominio/categorias.ts (há teste).
const CATEGORIAS_PADRAO = [
  ['cat-som', 'SOM', 'Som'],
  ['cat-mic', 'MIC', 'Microfones'],
  ['cat-cab', 'CAB', 'Cabos e extensões'],
  ['cat-ins', 'INS', 'Instrumentos'],
  ['cat-ilu', 'ILU', 'Iluminação e elétrica'],
  ['cat-mob', 'MOB', 'Mobiliário'],
  ['cat-lit', 'LIT', 'Liturgia e decoração'],
  ['cat-out', 'OUT', 'Outros'],
];

/** Cria na aba as categorias padrão que ainda não existem (não mexe nas existentes). */
function garantirCategoriasPadrao(tabelas, agora) {
  const existentes = {};
  tabelas.categorias.linhas().forEach(function (l) { existentes[String(l[0])] = true; });
  const carimbo = '2026-01-01T00:00:00.000Z';
  CATEGORIAS_PADRAO.forEach(function (c) {
    if (existentes[c[0]]) return;
    tabelas.categorias.anexar(registroParaLinha('categorias', { id: c[0], prefixo: c[1], nome: c[2], status: 'ativa', criado_em: carimbo, atualizado_em: carimbo }, agora));
  });
}

/** Texto que começa com = + - @ viraria fórmula na planilha: o apóstrofo o mantém como texto. */
function textoSeguro(v) {
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

/** Posição (0 = primeira) de um campo na aba da entidade. */
function colunaDe(entidade, campo) {
  const campos = ESQUEMA[entidade].campos;
  for (let i = 0; i < campos.length; i++) if (campos[i][0] === campo) return i;
  return -1;
}

function cabecalho(entidade) {
  return ESQUEMA[entidade].campos.map(function (c) { return c[0]; }).concat([COLUNA_RECEBIDO]);
}

/** Registro do app → linha da planilha (tudo como texto, para a planilha não "converter" datas). */
function registroParaLinha(entidade, registro, recebidoEm) {
  const linha = ESQUEMA[entidade].campos.map(function (c) {
    const valor = registro[c[0]];
    if (valor === null || valor === undefined) return '';
    if (c[1] === 'j') return JSON.stringify(valor);
    if (c[1] === 'b') return valor ? 'SIM' : 'NÃO';
    return textoSeguro(String(valor));
  });
  linha.push(recebidoEm);
  return linha;
}

/** Linha da planilha → registro do app. */
function linhaParaRegistro(entidade, linha) {
  const registro = {};
  ESQUEMA[entidade].campos.forEach(function (c, i) {
    const bruto = linha[i];
    let texto = bruto === null || bruto === undefined ? '' : String(bruto);
    // A planilha mostra o texto sem o apóstrofo de proteção; na simulação em memória ele continua lá
    if (/^'[=+\-@]/.test(texto)) texto = texto.slice(1);
    switch (c[1]) {
      case 's?': registro[c[0]] = texto === '' ? null : texto; break;
      case 'n': registro[c[0]] = texto === '' ? 0 : Number(texto); break;
      case 'n?': registro[c[0]] = texto === '' ? null : Number(texto.replace(',', '.')); break;
      case 'b': registro[c[0]] = texto === 'SIM' || texto === 'TRUE' || texto === 'true' || bruto === true; break;
      case 'j':
        try { registro[c[0]] = texto ? JSON.parse(texto) : []; } catch { registro[c[0]] = []; }
        break;
      default: registro[c[0]] = texto;
    }
  });
  return registro;
}

/**
 * Aplica as operações enviadas por um aparelho.
 * tabelas[entidade] = { linhas(): valores[][] (sem cabeçalho), atualizar(i, valores), anexar(valores) }
 * Regra: uma versão mais antiga (atualizado_em menor) nunca sobrescreve uma mais nova.
 */
function aplicarOperacoes(tabelas, operacoes, agora, permissao) {
  permissao = permissao || {};
  const indices = {};
  const resultados = [];
  const log = [];

  operacoes.forEach(function (op) {
    const r = { id: op.id, ok: true };
    try {
      if (!ESQUEMA[op.entidade]) throw new Error('Entidade desconhecida: ' + op.entidade);
      const reg = op.payload;
      if (!reg || reg.id !== op.registro_id) throw new Error('Registro inválido');
      if (op.entidade === 'categorias' && !permissao.categorias) throw new Error('Só o administrador altera categorias');
      const tabela = tabelas[op.entidade];

      if (!indices[op.entidade]) {
        indices[op.entidade] = {};
        tabela.linhas().forEach(function (l, i) { indices[op.entidade][String(l[0])] = i; });
      }
      const idx = indices[op.entidade][reg.id];
      const colAtualizado = colunaDe(op.entidade, 'atualizado_em');

      if (idx !== undefined) {
        const existente = tabela.linhas()[idx];
        if (String(existente[colAtualizado]) > String(reg.atualizado_em)) {
          r.ignorado = true; // o servidor já tem uma versão mais nova
        } else {
          tabela.atualizar(idx, registroParaLinha(op.entidade, reg, agora));
        }
      } else {
        tabela.anexar(registroParaLinha(op.entidade, reg, agora));
        indices[op.entidade][reg.id] = tabela.linhas().length - 1;
      }
    } catch (e) {
      r.ok = false;
      r.erro = String(e && e.message ? e.message : e);
    }
    resultados.push(r);
    log.push([agora, op.entidade, op.registro_id, op.operacao, r.ok ? (r.ignorado ? 'ignorado' : 'ok') : 'erro', r.erro || '']);
  });

  return { resultados: resultados, log: log };
}

/** Registros recebidos pelo servidor depois do cursor (todos, se cursor vazio). */
function alteracoesDesde(tabelas, cursor) {
  const dados = {};
  Object.keys(ESQUEMA).forEach(function (entidade) {
    const col = ESQUEMA[entidade].campos.length; // coluna _recebido_em
    dados[entidade] = tabelas[entidade]
      .linhas()
      .filter(function (l) { return l[0] !== '' && (!cursor || String(l[col]) > cursor); })
      .map(function (l) { return linhaParaRegistro(entidade, l); });
  });
  return dados;
}

/** Processa uma requisição já autenticada. */
function processar(tabelas, req, agora, permissao) {
  if (req.acao === 'ping') return { ok: true, versao: VERSAO_API, agora: agora };
  if (req.acao === 'sincronizar') {
    const aplicado = aplicarOperacoes(tabelas, (req.operacoes || []).slice(0, 200), agora, permissao);
    return {
      ok: true,
      versao: VERSAO_API,
      resultados: aplicado.resultados,
      log: aplicado.log,
      dados: alteracoesDesde(tabelas, req.cursor || null),
      cursor: agora,
    };
  }
  return { ok: false, erro: 'Ação desconhecida: ' + req.acao };
}

/** Tabela em memória (para testes e simulação). */
function tabelaEmMemoria() {
  const linhas = [];
  return {
    linhas: function () { return linhas; },
    atualizar: function (i, valores) { linhas[i] = valores; },
    anexar: function (valores) { linhas.push(valores); },
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    VERSAO_API: VERSAO_API,
    ESQUEMA: ESQUEMA,
    cabecalho: cabecalho,
    registroParaLinha: registroParaLinha,
    linhaParaRegistro: linhaParaRegistro,
    aplicarOperacoes: aplicarOperacoes,
    alteracoesDesde: alteracoesDesde,
    processar: processar,
    tabelaEmMemoria: tabelaEmMemoria,
    CATEGORIAS_PADRAO: CATEGORIAS_PADRAO,
    garantirCategoriasPadrao: garantirCategoriasPadrao,
  };
}
