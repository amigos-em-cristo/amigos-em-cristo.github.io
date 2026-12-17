// Regras de negócio dos equipamentos — funções PURAS, testadas em equipamentos.test.ts.
import type { Categoria, Equipamento, EstadoConservacao, Id, Origem } from './tipos';

export const ROTULO_ESTADO: Record<EstadoConservacao, string> = {
  bom: 'Bom',
  regular: 'Regular',
  ruim: 'Ruim',
  sem_funcionar: 'Sem funcionar',
};

export const ROTULO_ORIGEM: Record<Exclude<Origem, ''>, string> = {
  compra: 'Compra',
  doacao: 'Doação',
  emprestimo: 'Empréstimo',
};

export const MOTIVOS_BAIXA = ['Quebrou', 'Doado', 'Perdido ou furtado', 'Outro motivo'] as const;

export const QTD_MAXIMA_LOTE = 50;

export function novoEquipamento(campos: Partial<Equipamento> & { id: Id }, agora = new Date()): Equipamento {
  const carimbo = agora.toISOString();
  return {
    codigo: '',
    nome: '',
    categoria_id: '',
    marca_modelo: '',
    numero_serie: '',
    local: '',
    estado: 'bom',
    origem: '',
    data_aquisicao: null,
    valor: null,
    observacoes: '',
    etiqueta_impressa: false,
    cadastrado_por: '',
    status: 'ativo',
    motivo_baixa: '',
    criado_em: carimbo,
    atualizado_em: carimbo,
    ...campos,
  };
}

/* ---------------- Códigos ---------------- */

export function formatarCodigo(prefixo: string, numero: number): string {
  return `${prefixo}-${String(numero).padStart(3, '0')}`;
}

/** "CAB-012" → { prefixo: "CAB", numero: 12 } (null se fora do padrão). */
export function lerCodigo(codigo: string): { prefixo: string; numero: number } | null {
  const m = /^([A-Z]{3})-(\d+)$/.exec(codigo);
  return m ? { prefixo: m[1], numero: Number(m[2]) } : null;
}

/**
 * Regra 1 — próximo número livre do prefixo: o maior já usado + 1, contando TODOS os equipamentos
 * (baixados e excluídos também: um código nunca é reaproveitado). `ignorarId` = o próprio equipamento.
 */
export function proximoNumero(prefixo: string, todos: Equipamento[], ignorarId?: Id): number {
  let maior = 0;
  for (const e of todos) {
    if (e.id === ignorarId) continue;
    const c = lerCodigo(e.codigo);
    if (c && c.prefixo === prefixo && c.numero > maior) maior = c.numero;
  }
  return maior + 1;
}

/** Regra 2 — códigos para um lote de `quantidade` equipamentos iguais. */
export function gerarCodigos(prefixo: string, quantidade: number, todos: Equipamento[]): string[] {
  const inicio = proximoNumero(prefixo, todos);
  return Array.from({ length: quantidade }, (_, i) => formatarCodigo(prefixo, inicio + i));
}

/** Texto para mostrar no formulário: "CAB-004" ou "CAB-004 a CAB-013". */
export function descreverCodigos(codigos: string[]): string {
  if (codigos.length <= 1) return codigos[0] ?? '';
  return `${codigos[0]} a ${codigos[codigos.length - 1]}`;
}

/**
 * Regra 3 — ao trocar a categoria: se a etiqueta ainda não foi impressa, ganha código da nova categoria;
 * se já foi impressa, mantém o código (a etiqueta colada continua valendo).
 */
export function codigoAoMudarCategoria(e: Equipamento, nova: Categoria, todos: Equipamento[]): string {
  if (e.etiqueta_impressa && e.codigo) return e.codigo;
  const atual = lerCodigo(e.codigo);
  if (atual && atual.prefixo === nova.prefixo) return e.codigo;
  return formatarCodigo(nova.prefixo, proximoNumero(nova.prefixo, todos, e.id));
}

/* ---------------- Valor do bem ---------------- */

const fmtReais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatarReais(valor: number): string {
  return fmtReais.format(valor).replace(/\u00a0/g, ' ');
}

/**
 * Texto digitado → número em reais. Aceita "1.250,50", "1250,5", "1250.50", "R$ 80".
 * Vazio → null. Texto inválido → NaN.
 */
export function lerReais(texto: string): number | null {
  let t = texto.replace(/R\$|\s/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); // "1.250" = mil duzentos e cinquenta
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN;
  return Math.round(Number(t) * 100) / 100;
}

/* ---------------- Validação ---------------- */

export function validarEquipamento(e: Pick<Equipamento, 'nome' | 'categoria_id'> & { valor?: number | null }, quantidade = 1): string[] {
  const erros: string[] = [];
  if (e.valor !== undefined && e.valor !== null && (Number.isNaN(e.valor) || e.valor < 0 || e.valor > 10_000_000))
    erros.push('Valor inválido. Escreva só o número, ex.: 1.250,00');
  if (!e.nome.trim()) erros.push('Informe o nome do equipamento.');
  if (!e.categoria_id) erros.push('Escolha a categoria.');
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > QTD_MAXIMA_LOTE)
    erros.push(`A quantidade deve ser de 1 a ${QTD_MAXIMA_LOTE}.`);
  return erros;
}

/* ---------------- Listas e buscas ---------------- */

/** Ordem: por código (prefixo e número). */
export function ordenarEquipamentos(lista: Equipamento[]): Equipamento[] {
  return [...lista].sort((a, b) => {
    const ca = lerCodigo(a.codigo);
    const cb = lerCodigo(b.codigo);
    if (ca && cb) return ca.prefixo.localeCompare(cb.prefixo) || ca.numero - cb.numero;
    return a.codigo.localeCompare(b.codigo) || a.nome.localeCompare(b.nome, 'pt-BR');
  });
}

/** Tira acentos e caixa, para a busca achar "eletrica" em "Elétrica". */
export function simplificar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export interface Filtro {
  busca?: string;
  categoria_id?: Id | null;
  /** Mostrar também os que receberam baixa. */
  incluirBaixados?: boolean;
}

/** Excluídos nunca aparecem. A busca procura em código, nome, local, marca/modelo e nº de série. */
export function filtrarEquipamentos(lista: Equipamento[], f: Filtro): Equipamento[] {
  const termos = simplificar(f.busca ?? '').split(/\s+/).filter(Boolean);
  return ordenarEquipamentos(
    lista.filter((e) => {
      if (e.status === 'excluido') return false;
      if (e.status === 'baixado' && !f.incluirBaixados) return false;
      if (f.categoria_id && e.categoria_id !== f.categoria_id) return false;
      if (!termos.length) return true;
      const texto = simplificar([e.codigo, e.nome, e.local, e.marca_modelo, e.numero_serie].join(' '));
      return termos.every((t) => texto.includes(t));
    }),
  );
}

/** Locais já usados (para sugerir no formulário), do mais usado para o menos usado. */
export function locaisUsados(lista: Equipamento[]): string[] {
  const contagem = new Map<string, { nome: string; n: number }>();
  for (const e of lista) {
    if (e.status === 'excluido' || !e.local.trim()) continue;
    const chave = simplificar(e.local);
    const atual = contagem.get(chave);
    if (atual) atual.n++;
    else contagem.set(chave, { nome: e.local.trim(), n: 1 });
  }
  return [...contagem.values()].sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome, 'pt-BR')).map((x) => x.nome);
}

export interface Resumo {
  /** Soma dos valores informados (só ativos) e quantos têm valor. */
  valorTotal: number;
  comValor: number;
  ativos: number;
  semEtiqueta: number;
  precisamAtencao: number;
  baixados: number;
  porCategoria: Record<Id, number>;
}

export function resumir(lista: Equipamento[]): Resumo {
  const r: Resumo = { valorTotal: 0, comValor: 0, ativos: 0, semEtiqueta: 0, precisamAtencao: 0, baixados: 0, porCategoria: {} };
  for (const e of lista) {
    if (e.status === 'baixado') r.baixados++;
    if (e.status !== 'ativo') continue;
    r.ativos++;
    if (e.valor !== null && e.valor !== undefined && !Number.isNaN(e.valor)) {
      r.valorTotal += e.valor;
      r.comValor++;
    }
    if (!e.etiqueta_impressa) r.semEtiqueta++;
    if (e.estado === 'ruim' || e.estado === 'sem_funcionar') r.precisamAtencao++;
    r.porCategoria[e.categoria_id] = (r.porCategoria[e.categoria_id] ?? 0) + 1;
  }
  return r;
}

/* ---------------- Códigos repetidos (regra 4) ---------------- */

/**
 * Dois celulares sem internet podem gerar o mesmo código. Depois de sincronizar:
 * - fica com o código quem já tem etiqueta impressa (ou, se nenhum tem, o cadastrado primeiro);
 * - os outros SEM etiqueta ganham o próximo número livre;
 * - se mais de um já tem etiqueta impressa, não dá para resolver sozinho → `conflitos` (aviso no Início).
 * Determinístico: todos os aparelhos chegam ao mesmo resultado com os mesmos dados.
 */
export function resolverCodigosRepetidos(todos: Equipamento[]): { renumerar: Equipamento[]; conflitos: Equipamento[][] } {
  const vivos = todos.filter((e) => e.status !== 'excluido');
  const grupos = new Map<string, Equipamento[]>();
  for (const e of vivos) grupos.set(e.codigo, [...(grupos.get(e.codigo) ?? []), e]);
  const renumerar: Equipamento[] = [];
  const conflitos: Equipamento[][] = [];
  const base = [...todos];
  const ordem = (a: Equipamento, b: Equipamento) =>
    Number(b.etiqueta_impressa) - Number(a.etiqueta_impressa) || a.criado_em.localeCompare(b.criado_em) || a.id.localeCompare(b.id);
  for (const [codigo, grupo] of [...grupos].sort(([a], [b]) => a.localeCompare(b))) {
    if (grupo.length < 2) continue;
    const [, ...outros] = [...grupo].sort(ordem);
    const impressos = grupo.filter((e) => e.etiqueta_impressa);
    if (impressos.length > 1) conflitos.push(impressos);
    const prefixo = lerCodigo(codigo)?.prefixo;
    if (!prefixo) continue;
    for (const e of outros) {
      if (e.etiqueta_impressa) continue;
      const novo = { ...e, codigo: formatarCodigo(prefixo, proximoNumero(prefixo, base)) };
      base.push(novo);
      renumerar.push(novo);
    }
  }
  return { renumerar, conflitos };
}
