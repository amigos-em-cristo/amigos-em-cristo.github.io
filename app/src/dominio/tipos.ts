// Entidades do app.
// Datas: "AAAA-MM-DD" (data) e ISO completo (carimbos de data-hora).
//
// ► Para criar uma entidade nova, siga o roteiro em ARQUITETURA.md ("Adicionar uma entidade").

export type Id = string;

/** Campos que TODA entidade sincronizada precisa ter. */
export interface Registro {
  id: Id;
  criado_em: string;
  atualizado_em: string;
}

/* ---------------- Equipamento ---------------- */

export type EstadoConservacao = 'bom' | 'regular' | 'ruim' | 'sem_funcionar';
export type Origem = '' | 'compra' | 'doacao' | 'emprestimo';
export type StatusEquipamento = 'ativo' | 'baixado' | 'excluido';

export interface Equipamento extends Registro {
  /** Ex.: "CAB-003". Gerado pelo app; não muda depois de a etiqueta ser impressa. */
  codigo: string;
  nome: string;
  categoria_id: Id;
  marca_modelo: string;
  numero_serie: string;
  /** Lugar dentro da capela (ex.: "Altar", "Sacristia"). */
  local: string;
  estado: EstadoConservacao;
  origem: Origem;
  data_aquisicao: string | null;
  /** Valor do bem em reais (null = não informado). Só aparece para quem entrou; nunca na lista pública. */
  valor: number | null;
  observacoes: string;
  etiqueta_impressa: boolean;
  cadastrado_por: string;
  status: StatusEquipamento;
  motivo_baixa: string;
}

/* ---------------- Categoria ---------------- */

export interface Categoria extends Registro {
  nome: string;
  /** 3 letras maiúsculas, único (início do código: "CAB"-003). */
  prefixo: string;
  status: 'ativa' | 'inativa';
}

/* ---------------- Usuário ---------------- */

/**
 * Quem entrou. Usuários e PINs ficam SÓ no servidor (planilha); o aparelho recebe apenas isto.
 * (A loja local "usuarios" da 1ª versão ficou sem uso.)
 */
export interface Usuario {
  id: Id;
  nome: string;
  administrador: boolean;
  ativo: boolean;
}

/** Nomes das entidades sincronizadas (cada uma vira uma loja local e uma aba na planilha). */
export const ENTIDADES = ['equipamentos', 'categorias'] as const;
export type Entidade = (typeof ENTIDADES)[number];

/* ---------------- Infraestrutura ---------------- */

export interface ItemFila {
  id: Id;
  entidade: Entidade;
  registro_id: Id;
  operacao: 'criar' | 'alterar' | 'excluir';
  payload: Registro;
  tentativas: number;
  ultimo_erro: string | null;
  criado_em: string;
}

/** Aparência: seguir o sistema do aparelho ou fixar claro/escuro. */
export type Tema = 'sistema' | 'claro' | 'escuro';

/** Preferências do usuário (valem por aparelho). */
export interface Config {
  tema: Tema;
  /** Calibração da impressora deste aparelho (mm): desloca a grade de etiquetas. */
  etiqueta_ajuste_x: number;
  etiqueta_ajuste_y: number;
}

export const CONFIG_PADRAO: Config = {
  tema: 'sistema',
  etiqueta_ajuste_x: 0,
  etiqueta_ajuste_y: 0,
};
