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

/* ---------------- Validação ---------------- */

export function validarEquipamento(e: Pick<Equipamento, 'nome' | 'categoria_id'>, quantidade = 1): string[] {
  const erros: string[] = [];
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
  ativos: number;
  semEtiqueta: number;
  precisamAtencao: number;
  baixados: number;
  porCategoria: Record<Id, number>;
}

export function resumir(lista: Equipamento[]): Resumo {
  const r: Resumo = { ativos: 0, semEtiqueta: 0, precisamAtencao: 0, baixados: 0, porCategoria: {} };
  for (const e of lista) {
    if (e.status === 'baixado') r.baixados++;
    if (e.status !== 'ativo') continue;
    r.ativos++;
    if (!e.etiqueta_impressa) r.semEtiqueta++;
    if (e.estado === 'ruim' || e.estado === 'sem_funcionar') r.precisamAtencao++;
    r.porCategoria[e.categoria_id] = (r.porCategoria[e.categoria_id] ?? 0) + 1;
  }
  return r;
}
