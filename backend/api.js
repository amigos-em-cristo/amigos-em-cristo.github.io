// API do app (Google Apps Script, publicada como "App da Web").
// Sem código de conexão: cada pessoa entra com nome + PIN (acesso_nucleo.js) e recebe um código de sessão,
// que acompanha todos os pedidos seguintes.

const PROP_PLANILHA = 'PLANILHA_ID';
const ABA_LOG = 'LOG_SYNC';
const MAX_LINHAS_LOG = 3000;

function doGet() {
  return ContentService.createTextOutput('API ativa (versão ' + VERSAO_API + ').');
}

function doPost(e) {
  let resposta;
  try {
    const req = JSON.parse(e.postData.contents);
    const trava = LockService.getScriptLock();
    trava.waitLock(30000);
    try {
      resposta = atender(req);
      SpreadsheetApp.flush();
    } finally {
      trava.releaseLock();
    }
  } catch (erro) {
    // Nunca devolve (nem registra) o corpo do pedido: pode conter o PIN
    resposta = { ok: false, erro: String(erro && erro.message ? erro.message : erro) };
  }
  return ContentService.createTextOutput(JSON.stringify(resposta)).setMimeType(ContentService.MimeType.JSON);
}

function atender(req) {
  const planilha = abrirPlanilha();
  const ctx = contextoAcesso(planilha);

  const semSessao = processarAcesso(ctx, req);
  if (semSessao) return semSessao;

  const sessao = validarSessao(ctx, req.token);
  if (!sessao.ok) return sessao;
  const usuario = usuarioPublico(sessao.usuario.u);

  const acesso = processarAcessoComSessao(ctx, sessao, req);
  if (acesso) {
    acesso.usuario = acesso.usuario || usuario;
    return acesso;
  }

  const tabelas = tabelasDaPlanilha(planilha);
  const resposta = processar(tabelas, req, ctx.agora, { categorias: usuario.administrador });
  if (resposta.log && resposta.log.length) {
    registrarLog(planilha, resposta.log.map(function (l) { return l.concat([usuario.nome]); }));
  }
  delete resposta.log;
  resposta.usuario = usuario;
  if (usuario.administrador) resposta.planilha = planilha.getUrl();
  return resposta;
}

function abrirPlanilha() {
  const id = PropertiesService.getScriptProperties().getProperty(PROP_PLANILHA);
  if (!id) throw new Error('Execute configurar() no editor do Apps Script primeiro.');
  return SpreadsheetApp.openById(id);
}

const criptoGoogle = {
  sha256: function (texto) {
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto, Utilities.Charset.UTF_8);
    return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
  },
  aleatorioHex: function (n) {
    let s = '';
    while (s.length < n) s += Utilities.getUuid().replace(/-/g, '');
    return s.slice(0, n);
  },
};

function contextoAcesso(planilha) {
  return {
    usuarios: tabelaDaAba(planilha, ABAS_ACESSO.usuarios.aba, ABAS_ACESSO.usuarios.campos.length),
    sessoes: tabelaDaAba(planilha, ABAS_ACESSO.sessoes.aba, ABAS_ACESSO.sessoes.campos.length),
    agora: new Date().toISOString(),
    cripto: criptoGoogle,
  };
}

/** Adapta uma aba ao formato do núcleo (lê uma vez, grava linha a linha). */
function tabelaDaAba(planilha, nome, colunas) {
  const aba = planilha.getSheetByName(nome);
  if (!aba) throw new Error('Aba ' + nome + ' não existe — execute configurar() de novo.');
  let cache = null;
  const ler = function () {
    if (cache === null) {
      const n = aba.getLastRow() - 1;
      cache = n > 0 ? aba.getRange(2, 1, n, colunas).getDisplayValues() : [];
    }
    return cache;
  };
  return {
    linhas: ler,
    atualizar: function (i, valores) {
      ler()[i] = valores;
      aba.getRange(i + 2, 1, 1, colunas).setValues([valores]);
    },
    anexar: function (valores) {
      ler().push(valores);
      aba.getRange(cache.length + 1, 1, 1, colunas).setValues([valores]);
    },
  };
}

function tabelasDaPlanilha(planilha) {
  const tabelas = {};
  Object.keys(ESQUEMA).forEach(function (entidade) {
    tabelas[entidade] = tabelaDaAba(planilha, ESQUEMA[entidade].aba, cabecalho(entidade).length);
  });
  return tabelas;
}

function registrarLog(planilha, linhas) {
  const aba = planilha.getSheetByName(ABA_LOG);
  aba.getRange(aba.getLastRow() + 1, 1, linhas.length, linhas[0].length).setValues(linhas);
  const excesso = aba.getLastRow() - 1 - MAX_LINHAS_LOG;
  if (excesso > 500) aba.deleteRows(2, excesso);
}
