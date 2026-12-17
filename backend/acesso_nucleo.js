// Login pelo servidor (modelo do Sistema CCA, simplificado para nome + PIN de 4 números).
// JavaScript puro, sem APIs do Google: roda no Apps Script e nos testes do app (Node).
//
// Regra (17/12/2026): quem tem login entra SÓ com nome + PIN, em qualquer aparelho — sem código de conexão.
// - Usuários e PINs ficam só na planilha (abas USUARIOS e SESSOES), nunca vão para os aparelhos.
// - O PIN é guardado embaralhado (SHA-256 repetido, com sal); a sessão, só pelo hash do código.
// - 5 PINs errados seguidos bloqueiam a conta por 15 minutos.
// - A sessão vale até "Sair". Desativar a pessoa encerra todas as sessões dela.
//
// ctx = { usuarios: tabela, sessoes: tabela, agora: ISO, cripto: { sha256(texto) → hex, aleatorioHex(n) → hex } }

const CAMPOS_USUARIO = ['id', 'nome', 'pin_hash', 'pin_sal', 'administrador', 'status', 'erros', 'bloqueado_ate', 'criado_em', 'atualizado_em'];
const CAMPOS_SESSAO = ['token_hash', 'usuario_id', 'criada_em', 'ultimo_uso', 'encerrada_em'];
const ABAS_ACESSO = {
  usuarios: { aba: 'USUARIOS', campos: CAMPOS_USUARIO },
  sessoes: { aba: 'SESSOES', campos: CAMPOS_SESSAO },
};
const LIMITE_ERROS_PIN = 5;
const BLOQUEIO_MIN = 15;
const VOLTAS_HASH = 1000;
const ERRO_LOGIN = 'Nome ou PIN incorreto.';

/* ---------------- Linhas ↔ objetos ---------------- */

function objetoDaLinha(campos, linha) {
  const o = {};
  campos.forEach(function (c, i) { o[c] = linha[i] === null || linha[i] === undefined ? '' : String(linha[i]); });
  return o;
}

function linhaDoObjeto(campos, o) {
  return campos.map(function (c) { return textoSeguroAcesso(o[c] === null || o[c] === undefined ? '' : String(o[c])); });
}

/** Texto que começa com = + - @ viraria fórmula na planilha: o apóstrofo o mantém como texto. */
function textoSeguroAcesso(v) {
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function lerUsuarios(ctx) {
  return ctx.usuarios.linhas()
    .map(function (l, i) { return { i: i, u: objetoDaLinha(CAMPOS_USUARIO, l) }; })
    .filter(function (x) { return x.u.id; });
}

function gravarUsuario(ctx, achado) {
  achado.u.atualizado_em = ctx.agora;
  const linha = linhaDoObjeto(CAMPOS_USUARIO, achado.u);
  if (achado.i === -1) {
    ctx.usuarios.anexar(linha);
    achado.i = ctx.usuarios.linhas().length - 1;
  } else {
    ctx.usuarios.atualizar(achado.i, linha);
  }
}

/** Nome sem acentos, maiúsculas e espaços extras ("  José " = "jose"). */
function simplificarNome(t) {
  return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function acharPorNome(ctx, nome) {
  const alvo = simplificarNome(nome);
  const lista = lerUsuarios(ctx);
  for (let k = 0; k < lista.length; k++) if (simplificarNome(lista[k].u.nome) === alvo) return lista[k];
  return null;
}

function acharPorId(ctx, id) {
  const lista = lerUsuarios(ctx);
  for (let k = 0; k < lista.length; k++) if (lista[k].u.id === id) return lista[k];
  return null;
}

const ehAdmin = function (u) { return u.administrador === 'SIM'; };
const ativo = function (u) { return u.status === 'ativo'; };

/** O que o aparelho pode saber do usuário (nunca o hash). */
function usuarioPublico(u) {
  return { id: u.id, nome: u.nome, administrador: ehAdmin(u), ativo: ativo(u) };
}

/* ---------------- PIN ---------------- */

function pinValido(pin) { return /^\d{4}$/.test(String(pin || '')); }

function embaralhar(cripto, pin, sal) {
  let h = sal + '|' + pin;
  for (let n = 0; n < VOLTAS_HASH; n++) h = cripto.sha256(h);
  return h;
}

/** Compara sem parar no primeiro caractere diferente. */
function iguais(a, b) {
  a = String(a); b = String(b);
  let dif = a.length ^ b.length;
  for (let k = 0; k < Math.min(a.length, b.length); k++) dif |= a.charCodeAt(k) ^ b.charCodeAt(k);
  return dif === 0;
}

function definirPin(ctx, u, pin) {
  u.pin_sal = ctx.cripto.aleatorioHex(16);
  u.pin_hash = embaralhar(ctx.cripto, pin, u.pin_sal);
  u.erros = '0';
  u.bloqueado_ate = '';
}

function somarMinutos(iso, min) {
  return new Date(new Date(iso).getTime() + min * 60000).toISOString();
}

/* ---------------- Sessões ---------------- */

function abrirSessao(ctx, u) {
  const token = ctx.cripto.aleatorioHex(48);
  const s = { token_hash: ctx.cripto.sha256(token), usuario_id: u.id, criada_em: ctx.agora, ultimo_uso: ctx.agora, encerrada_em: '' };
  // Reaproveita a linha de uma sessão encerrada (a aba não cresce sem fim)
  const linhas = ctx.sessoes.linhas();
  for (let i = 0; i < linhas.length; i++) {
    const antiga = objetoDaLinha(CAMPOS_SESSAO, linhas[i]);
    if (!antiga.token_hash || antiga.encerrada_em) {
      ctx.sessoes.atualizar(i, linhaDoObjeto(CAMPOS_SESSAO, s));
      return token;
    }
  }
  ctx.sessoes.anexar(linhaDoObjeto(CAMPOS_SESSAO, s));
  return token;
}

function encerrarSessoesDe(ctx, usuarioId) {
  ctx.sessoes.linhas().forEach(function (l, i) {
    const s = objetoDaLinha(CAMPOS_SESSAO, l);
    if (s.usuario_id === usuarioId && !s.encerrada_em) {
      s.encerrada_em = ctx.agora;
      ctx.sessoes.atualizar(i, linhaDoObjeto(CAMPOS_SESSAO, s));
    }
  });
}

/** Confere o código de sessão. Devolve { ok, usuario (achado), i } ou o erro 401. */
function validarSessao(ctx, token) {
  const negado = { ok: false, erro: 'Sua sessão terminou. Entre de novo com seu nome e PIN.', codigo: 401 };
  if (!token || typeof token !== 'string') return negado;
  const hash = ctx.cripto.sha256(token);
  const linhas = ctx.sessoes.linhas();
  for (let i = 0; i < linhas.length; i++) {
    const s = objetoDaLinha(CAMPOS_SESSAO, linhas[i]);
    if (!s.token_hash || !iguais(s.token_hash, hash)) continue;
    if (s.encerrada_em) return negado;
    const achado = acharPorId(ctx, s.usuario_id);
    if (!achado || !ativo(achado.u)) return negado;
    // Último uso: grava no máximo uma vez por hora (evita escrever na planilha a cada sincronização)
    if (!s.ultimo_uso || somarMinutos(s.ultimo_uso, 60) < ctx.agora) {
      s.ultimo_uso = ctx.agora;
      ctx.sessoes.atualizar(i, linhaDoObjeto(CAMPOS_SESSAO, s));
    }
    return { ok: true, usuario: achado, linhaSessao: i };
  }
  return negado;
}

/* ---------------- Ações sem sessão ---------------- */

function estadoDoAcesso(ctx) {
  return { ok: true, temUsuarios: lerUsuarios(ctx).length > 0 };
}

/** Só funciona enquanto não houver nenhum usuário: cria o administrador e já entra. */
function primeiroAcesso(ctx, nome, pin) {
  if (lerUsuarios(ctx).length) return { ok: false, erro: 'O administrador já foi criado. Entre com seu nome e PIN.', codigo: 409 };
  const problema = problemaDoCadastro(ctx, { id: '', nome: nome }, pin, true);
  if (problema) return { ok: false, erro: problema };
  const achado = { i: -1, u: { id: ctx.cripto.aleatorioHex(16), nome: String(nome).trim(), administrador: 'SIM', status: 'ativo', criado_em: ctx.agora } };
  definirPin(ctx, achado.u, pin);
  gravarUsuario(ctx, achado);
  return { ok: true, token: abrirSessao(ctx, achado.u), usuario: usuarioPublico(achado.u) };
}

function entrar(ctx, nome, pin) {
  const achado = acharPorNome(ctx, nome);
  if (!achado || !ativo(achado.u)) return { ok: false, erro: ERRO_LOGIN, codigo: 401 };
  const u = achado.u;
  if (u.bloqueado_ate && u.bloqueado_ate > ctx.agora) {
    const min = Math.ceil((new Date(u.bloqueado_ate).getTime() - new Date(ctx.agora).getTime()) / 60000);
    return { ok: false, erro: 'Muitas tentativas erradas. Tente de novo em ' + min + ' min.', codigo: 423 };
  }
  if (!pinValido(pin) || !iguais(embaralhar(ctx.cripto, String(pin), u.pin_sal), u.pin_hash)) {
    const erros = (Number(u.erros) || 0) + 1;
    if (erros >= LIMITE_ERROS_PIN) {
      u.erros = '0';
      u.bloqueado_ate = somarMinutos(ctx.agora, BLOQUEIO_MIN);
      gravarUsuario(ctx, achado);
      return { ok: false, erro: 'PIN errado ' + LIMITE_ERROS_PIN + ' vezes: conta bloqueada por ' + BLOQUEIO_MIN + ' minutos.', codigo: 423 };
    }
    u.erros = String(erros);
    gravarUsuario(ctx, achado);
    return { ok: false, erro: ERRO_LOGIN, codigo: 401 };
  }
  if (u.erros !== '0' || u.bloqueado_ate) {
    u.erros = '0';
    u.bloqueado_ate = '';
    gravarUsuario(ctx, achado);
  }
  return { ok: true, token: abrirSessao(ctx, u), usuario: usuarioPublico(u) };
}

/* ---------------- Ações com sessão ---------------- */

function sair(ctx, sessao) {
  const linha = objetoDaLinha(CAMPOS_SESSAO, ctx.sessoes.linhas()[sessao.linhaSessao]);
  linha.encerrada_em = ctx.agora;
  ctx.sessoes.atualizar(sessao.linhaSessao, linhaDoObjeto(CAMPOS_SESSAO, linha));
  return { ok: true };
}

function trocarMeuPin(ctx, sessao, pin) {
  if (!pinValido(pin)) return { ok: false, erro: 'O PIN deve ter 4 números.' };
  definirPin(ctx, sessao.usuario.u, String(pin));
  gravarUsuario(ctx, sessao.usuario);
  return { ok: true };
}

const SO_ADMIN = { ok: false, erro: 'Só o administrador pode fazer isso.', codigo: 403 };

function listarUsuarios(ctx, sessao) {
  if (!ehAdmin(sessao.usuario.u)) return SO_ADMIN;
  return {
    ok: true,
    usuarios: lerUsuarios(ctx).map(function (x) { return usuarioPublico(x.u); }).sort(function (a, b) { return a.nome.localeCompare(b.nome); }),
  };
}

function problemaDoCadastro(ctx, dados, pin, pinObrigatorio) {
  const nome = String(dados.nome || '').trim();
  if (!nome) return 'Informe o nome.';
  if (nome.length > 60) return 'Nome muito longo (até 60 letras).';
  const mesmo = acharPorNome(ctx, nome);
  if (mesmo && mesmo.u.id !== dados.id) return 'Já existe uma pessoa com esse nome.';
  if ((pinObrigatorio || pin) && !pinValido(pin)) return 'O PIN deve ter 4 números.';
  return '';
}

/** Administrador cadastra ou altera uma pessoa: nome, PIN (opcional na alteração), administrador, ativo. */
function salvarUsuario(ctx, sessao, dados) {
  if (!ehAdmin(sessao.usuario.u)) return SO_ADMIN;
  dados = dados || {};
  const achado = dados.id ? acharPorId(ctx, dados.id) : null;
  if (dados.id && !achado) return { ok: false, erro: 'Pessoa não encontrada.' };
  const novo = !achado;
  const problema = problemaDoCadastro(ctx, { id: dados.id, nome: dados.nome }, dados.pin, novo);
  if (problema) return { ok: false, erro: problema };

  const u = achado ? achado.u : { id: ctx.cripto.aleatorioHex(16), criado_em: ctx.agora, status: 'ativo', erros: '0', bloqueado_ate: '' };
  const eraAtivo = ativo(u);
  const admin = dados.administrador === true;
  const status = dados.ativo === false ? 'inativo' : 'ativo';
  if (u.id === sessao.usuario.u.id && (!admin || status === 'inativo'))
    return { ok: false, erro: 'Você não pode tirar o seu próprio acesso de administrador nem se desativar.' };

  u.nome = String(dados.nome).trim();
  u.administrador = admin ? 'SIM' : 'NÃO';
  u.status = status;
  if (dados.pin) definirPin(ctx, u, String(dados.pin));
  const alvo = achado || { i: -1, u: u };
  gravarUsuario(ctx, alvo);
  if (eraAtivo && status === 'inativo') encerrarSessoesDe(ctx, u.id);
  return { ok: true, usuario: usuarioPublico(u) };
}

/** Pedidos de acesso. Devolve null se a ação não for de acesso (a API trata as outras). */
function processarAcesso(ctx, req) {
  switch (req.acao) {
    case 'estado': return estadoDoAcesso(ctx);
    case 'primeiro_acesso': return primeiroAcesso(ctx, req.nome, req.pin);
    case 'entrar': return entrar(ctx, req.nome, req.pin);
  }
  return null;
}

/** Pedidos com sessão já conferida. Devolve null se não for de acesso. */
function processarAcessoComSessao(ctx, sessao, req) {
  switch (req.acao) {
    case 'sair': return sair(ctx, sessao);
    case 'meu_pin': return trocarMeuPin(ctx, sessao, req.pin);
    case 'usuarios': return listarUsuarios(ctx, sessao);
    case 'salvar_usuario': return salvarUsuario(ctx, sessao, req.usuario);
  }
  return null;
}

if (typeof module !== 'undefined') {
  module.exports = {
    ABAS_ACESSO: ABAS_ACESSO,
    LIMITE_ERROS_PIN: LIMITE_ERROS_PIN,
    processarAcesso: processarAcesso,
    processarAcessoComSessao: processarAcessoComSessao,
    validarSessao: validarSessao,
    usuarioPublico: usuarioPublico,
    ehAdmin: ehAdmin,
  };
}
