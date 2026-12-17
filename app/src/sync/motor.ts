// Motor de sincronização (RS01–RS11).
//
// Um ciclo = uma ou mais chamadas "sincronizar" ao backend. Cada chamada:
//   1) envia um lote da fila local (até 50 alterações);
//   2) recebe tudo o que o servidor recebeu depois do último cursor (de qualquer aparelho).
import type { Entidade, ItemFila, Registro, Usuario } from '../dominio/tipos';
import { APP } from '../app.config';
import { ENTIDADES } from '../dominio/tipos';
import {
  aoGravarLocal,
  aplicarRemotos,
  confirmarEnvio,
  lerInterno,
  listarFila,
  registrarFalhas,
  salvarInterno,
} from '../dados/repositorio';

export interface Conexao {
  url: string;
  token: string;
  planilha?: string;
}

export type StatusSync = 'desconectado' | 'offline' | 'sincronizando' | 'sincronizado' | 'pendente' | 'erro';

export interface EstadoSync {
  status: StatusSync;
  pendentes: number;
  ultimaSync: string | null;
  erro: string | null;
  planilha: string | null;
}

const TAMANHO_LOTE = 50;
const INTERVALO_MS = 5 * 60_000;
const ESPERA_ENVIO_MS = 2_500;
const FALHAS_PARA_ERRO = 5;

/* ---------------- Sessão ---------------- */
// Não há código de conexão (regra de 17/12/2026): o endereço do servidor é fixo (app.config.ts) e o "token"
// é o código de sessão que o servidor devolve quando a pessoa entra com nome + PIN (ui/sessao.tsx).

/** Avisos de que a sessão terminou no servidor (ex.: pessoa desativada) — a tela volta para "Entrar". */
const ouvintesSessao = new Set<() => void>();
export function aoTerminarSessao(fn: () => void): () => void {
  ouvintesSessao.add(fn);
  return () => ouvintesSessao.delete(fn);
}

/** Avisos de dados novos do usuário logado (ex.: virou administrador em outro aparelho). */
const ouvintesUsuario = new Set<(u: Usuario) => void>();
export function aoAtualizarUsuario(fn: (u: Usuario) => void): () => void {
  ouvintesUsuario.add(fn);
  return () => ouvintesUsuario.delete(fn);
}

/* ---------------- Estado observável ---------------- */

let estado: EstadoSync = { status: 'desconectado', pendentes: 0, ultimaSync: null, erro: null, planilha: null };
const ouvintes = new Set<(e: EstadoSync) => void>();

export const lerEstadoSync = () => estado;

export function aoMudarSync(fn: (e: EstadoSync) => void): () => void {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

function definir(parcial: Partial<EstadoSync>) {
  estado = { ...estado, ...parcial };
  ouvintes.forEach((fn) => fn(estado));
}

/* ---------------- Chamada ao backend ---------------- */

export class ErroApi extends Error {
  constructor(
    mensagem: string,
    readonly codigo?: number,
  ) {
    super(mensagem);
  }
}

interface RespostaSync {
  ok: boolean;
  erro?: string;
  codigo?: number;
  resultados?: { id: string; ok: boolean; erro?: string; ignorado?: boolean }[];
  dados?: Partial<Record<Entidade, Registro[]>>;
  cursor?: string;
  planilha?: string;
  versao?: number;
  usuario?: Usuario;
}

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const TENTATIVAS = 4;

/** Uma tentativa; devolve a resposta do backend ou lança um erro com a causa. */
async function tentar(conexao: Conexao, corpo: object): Promise<RespostaSync> {
  let resposta: Response;
  try {
    // text/plain evita a verificação prévia (CORS) que o Apps Script não suporta
    resposta = await fetch(conexao.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...corpo, token: conexao.token }),
      redirect: 'follow',
      credentials: 'omit',
    });
  } catch {
    throw new Error(semInternet() ? 'Sem internet' : 'O servidor do Google não respondeu');
  }
  if (!resposta.ok) throw new Error(`O servidor do Google respondeu com erro ${resposta.status}`);
  try {
    return await resposta.json();
  } catch {
    throw new Error('O Google devolveu uma página de erro em vez da resposta');
  }
}

/**
 * Chama o backend. O Google às vezes falha de forma passageira (página de erro, lentidão),
 * então tenta algumas vezes com espera crescente. Reenviar é seguro: o servidor ignora
 * versões repetidas ou mais antigas.
 */
async function chamar(conexao: Conexao, corpo: object): Promise<RespostaSync> {
  let ultimoErro = '';
  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
    try {
      const json = await tentar(conexao, corpo);
      // Resposta válida do backend: erros dele (ex.: token inválido) não adianta repetir
      if (!json.ok) throw new ErroApi(json.erro ?? 'Erro no servidor', json.codigo);
      return json;
    } catch (e) {
      if (e instanceof ErroApi) throw e;
      ultimoErro = e instanceof Error ? e.message : String(e);
      if (semInternet()) break;
      if (tentativa < TENTATIVAS) await esperar(1500 * tentativa);
    }
  }
  throw new ErroApi(`${ultimoErro}. O app tentará de novo sozinho em instantes.`);
}

/** Tarefas que rodam após cada sincronização bem-sucedida (ex.: resolver códigos repetidos). */
const depois = new Set<() => Promise<void>>();
export function depoisDeSincronizar(fn: () => Promise<void>): () => void {
  depois.add(fn);
  return () => depois.delete(fn);
}

/* ---------------- Chamadas diretas (login, usuários) ---------------- */

/** Chama o servidor fixo do app. Erros do servidor (PIN errado…) chegam como ErroApi com a mensagem dele. */
export async function chamarServidor<T = Record<string, unknown>>(corpo: object, token = ''): Promise<T & { usuario?: Usuario }> {
  if (!APP.enderecoServidor) throw new ErroApi('O servidor ainda não foi instalado.');
  return (await chamar({ url: APP.enderecoServidor, token }, corpo)) as unknown as T & { usuario?: Usuario };
}

/** Depois de entrar: guarda a conexão (servidor + código de sessão) e sincroniza tudo. */
export async function ligarSessao(token: string, url = APP.enderecoServidor) {
  await salvarInterno('_conexao', { url, token });
  await salvarInterno('_cursor', undefined);
  definir({ erro: null });
  void sincronizar();
}

/** Ao sair: esquece a conexão (os dados continuam no aparelho para o próximo login). */
export async function desligarSessao() {
  await salvarInterno('_conexao', undefined);
  definir({ planilha: null, erro: null });
  await atualizarStatus(null);
}

/**
 * Uma versão nova do app pode trazer um tipo de dado novo (entidade nova). Se o aparelho sincronizou
 * antes de se atualizar, recebeu esses registros, descartou-os (não os conhecia) e avançou o cursor —
 * e nunca mais os pediria. Por isso guardamos quais entidades este aparelho conhecia na última
 * sincronização: se agora conhece alguma a mais, baixa tudo de novo uma vez (mescla, sem apagar nada).
 * (Descoberto no EstudoSystem: o tablet ficou sem os "cursos" novos.)
 */
export async function precisaBaixarTudo(): Promise<boolean> {
  const conhecidas = (await lerInterno<string[]>('_entidades')) ?? [];
  return ENTIDADES.some((e) => !conhecidas.includes(e));
}

/** Baixa novamente tudo da planilha (mescla com o que há no aparelho). */
export async function baixarTudo() {
  await salvarInterno('_cursor', undefined);
  await sincronizar();
}

/* ---------------- Ciclo de sincronização ---------------- */

let rodando: Promise<void> | null = null;
let repetir = false;
let falhasSeguidas = 0;
let timerRetentativa: ReturnType<typeof setTimeout> | undefined;

const semInternet = () => typeof navigator !== 'undefined' && navigator.onLine === false;

async function atualizarStatus(erro: string | null = estado.erro) {
  const conexao = await lerInterno<Conexao>('_conexao');
  const fila = await listarFila();
  const travados = fila.some((i) => i.tentativas >= FALHAS_PARA_ERRO);
  const status: StatusSync = !conexao
    ? 'desconectado'
    : semInternet()
      ? 'offline'
      : erro || travados
        ? 'erro'
        : fila.length
          ? 'pendente'
          : 'sincronizado';
  definir({ status, pendentes: fila.length, erro, planilha: conexao?.planilha ?? null });
}

/** Executa um ciclo completo. Chamadas simultâneas são agrupadas. */
export function sincronizar(): Promise<void> {
  if (rodando) {
    repetir = true;
    return rodando;
  }
  rodando = (async () => {
    try {
      do {
        repetir = false;
        await ciclo();
      } while (repetir);
    } finally {
      rodando = null;
    }
  })();
  return rodando;
}

async function ciclo() {
  clearTimeout(timerRetentativa);
  const conexao = await lerInterno<Conexao>('_conexao');
  if (!conexao || semInternet()) return atualizarStatus(null);

  definir({ status: 'sincronizando' });
  try {
    let fila = await listarFila();
    let voltas = 0;
    do {
      const lote = fila.slice(0, TAMANHO_LOTE);
      const cursor = (await precisaBaixarTudo()) ? null : ((await lerInterno<string>('_cursor')) ?? null);
      const r = await chamar(conexao, {
        acao: 'sincronizar',
        cursor,
        operacoes: lote.map((i) => ({ id: i.id, entidade: i.entidade, registro_id: i.registro_id, operacao: i.operacao, payload: i.payload })),
      });

      const porId = new Map(lote.map((i) => [i.id, i]));
      const sucessos: ItemFila[] = [];
      const falhas: { item: ItemFila; erro: string }[] = [];
      for (const res of r.resultados ?? []) {
        const item = porId.get(res.id);
        if (!item) continue;
        if (res.ok) sucessos.push(item);
        else falhas.push({ item, erro: res.erro ?? 'erro' });
      }
      await confirmarEnvio(sucessos);
      if (falhas.length) await registrarFalhas(falhas);
      await aplicarRemotos(r.dados ?? {});
      if (r.usuario) ouvintesUsuario.forEach((fn) => fn(r.usuario!));
      if (r.planilha) await salvarInterno('_conexao', { ...conexao, planilha: r.planilha });
      if (r.cursor) await salvarInterno('_cursor', r.cursor);
      await salvarInterno('_entidades', [...ENTIDADES]);

      fila = await listarFila();
      voltas++;
      // Continua enquanto houver mais itens do que cabem num lote e houve progresso
      if (!(lote.length === TAMANHO_LOTE && sucessos.length > 0)) break;
    } while (fila.length && voltas < 50);

    falhasSeguidas = 0;
    for (const fn of depois) await fn().catch((e) => console.error(e));
    const agora = new Date().toISOString();
    await salvarInterno('_ultima_sync', agora);
    definir({ ultimaSync: agora });
    await atualizarStatus(null);
  } catch (e) {
    if (e instanceof ErroApi && e.codigo === 401) {
      // Sessão encerrada no servidor (pessoa desativada ou saiu): volta para a tela Entrar
      await desligarSessao();
      ouvintesSessao.forEach((fn) => fn());
      return;
    }
    falhasSeguidas++;
    const msg = e instanceof Error ? e.message : String(e);
    await atualizarStatus(semInternet() ? null : msg);
    // RS06 — nova tentativa com intervalo crescente (5 s, 15 s, 45 s… até 5 min)
    const espera = Math.min(INTERVALO_MS, 5_000 * 3 ** (falhasSeguidas - 1));
    timerRetentativa = setTimeout(() => sincronizar(), espera);
  }
}

/* ---------------- Início automático ---------------- */

let iniciado = false;

/** Liga os gatilhos: ao abrir, ao voltar a internet, ao voltar ao app, após gravações e a cada 5 min. */
export async function iniciarSincronizacao() {
  if (iniciado) return;
  iniciado = true;
  definir({ ultimaSync: (await lerInterno<string>('_ultima_sync')) ?? null });

  let timerEnvio: ReturnType<typeof setTimeout> | undefined;
  aoGravarLocal(() => {
    clearTimeout(timerEnvio);
    timerEnvio = setTimeout(() => sincronizar(), ESPERA_ENVIO_MS);
    void atualizarStatus();
  });
  window.addEventListener('online', () => sincronizar());
  window.addEventListener('offline', () => atualizarStatus(null));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && sincronizar());
  setInterval(() => sincronizar(), INTERVALO_MS);
  await sincronizar();
}
