// Configuração inicial — execute a função configurar() no editor do Apps Script
// (na primeira vez e sempre que acrescentar uma entidade nova no ESQUEMA).
// Cria a pasta "Patrimônio Amigos em Cristo" no Drive, a planilha dentro dela e as abas.
// Não há código de conexão: cada pessoa entra no app com nome + PIN.

const NOME_PASTA = 'Patrimônio Amigos em Cristo';
const NOME_PLANILHA = 'Patrimônio Amigos em Cristo - dados';

function configurar() {
  const props = PropertiesService.getScriptProperties();

  // 1. Pasta e planilha
  let planilha;
  const id = props.getProperty(PROP_PLANILHA);
  if (id) {
    planilha = SpreadsheetApp.openById(id);
  } else {
    const pastas = DriveApp.getFoldersByName(NOME_PASTA);
    const pasta = pastas.hasNext() ? pastas.next() : DriveApp.createFolder(NOME_PASTA);
    planilha = SpreadsheetApp.create(NOME_PLANILHA);
    DriveApp.getFileById(planilha.getId()).moveTo(pasta);
    props.setProperty(PROP_PLANILHA, planilha.getId());
  }

  // 2. Abas das entidades, de acesso (só do servidor) e registro
  Object.keys(ESQUEMA).forEach(function (entidade) {
    prepararAba(planilha, ESQUEMA[entidade].aba, cabecalho(entidade));
  });
  prepararAba(planilha, ABAS_ACESSO.usuarios.aba, ABAS_ACESSO.usuarios.campos);
  prepararAba(planilha, ABAS_ACESSO.sessoes.aba, ABAS_ACESSO.sessoes.campos);
  prepararAba(planilha, ABA_LOG, ['data_hora', 'entidade', 'registro_id', 'operacao', 'resultado', 'mensagem', 'usuario']);
  const padrao = planilha.getSheetByName('Página1') || planilha.getSheetByName('Sheet1');
  if (padrao && planilha.getSheets().length > 1) planilha.deleteSheet(padrao);

  // 3. Categorias iniciais
  garantirCategoriasPadrao(tabelasDaPlanilha(planilha), new Date().toISOString());

  Logger.log('Pronto! Planilha: ' + planilha.getUrl());
  Logger.log('Abra o app e entre com seu nome e PIN (o primeiro acesso cria o administrador).');
}

/**
 * Último recurso: se o administrador esquecer o PIN, troque o nome abaixo, execute esta função no editor e
 * use o PIN 0000 para entrar (depois troque em Ajustes → Trocar meu PIN).
 */
function recuperarAdministrador() {
  const NOME = 'Iristenio';
  const planilha = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty(PROP_PLANILHA));
  const ctx = contextoAcesso(planilha);
  const linhas = ctx.usuarios.linhas();
  for (let i = 0; i < linhas.length; i++) {
    const u = objetoDaLinha(CAMPOS_USUARIO, linhas[i]);
    if (simplificarNome(u.nome) !== simplificarNome(NOME)) continue;
    definirPin(ctx, u, '0000');
    u.status = 'ativo';
    u.administrador = 'SIM';
    gravarUsuario(ctx, { i: i, u: u });
    Logger.log('PIN de ' + u.nome + ' redefinido para 0000.');
    return;
  }
  Logger.log('Ninguém com o nome ' + NOME + ' na aba USUARIOS.');
}

function prepararAba(planilha, nome, colunas) {
  const aba = planilha.getSheetByName(nome) || planilha.insertSheet(nome);
  if (aba.getMaxColumns() < colunas.length) aba.insertColumnsAfter(aba.getMaxColumns(), colunas.length - aba.getMaxColumns());
  aba.getRange(1, 1, 1, colunas.length).setValues([colunas]).setFontWeight('bold').setBackground('#e3ecfd');
  aba.setFrozenRows(1);
  // Tudo como texto: impede a planilha de transformar "2026-09-24" em data ou "10:00" em hora
  aba.getRange(1, 1, aba.getMaxRows(), colunas.length).setNumberFormat('@');
}
