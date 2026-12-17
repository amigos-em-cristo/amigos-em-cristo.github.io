// Regras das categorias (definem o prefixo do código do equipamento).
import type { Categoria } from './tipos';

/** Categorias iniciais, com ids FIXOS (não duplicam ao restaurar da planilha ou em vários aparelhos). */
export const CATEGORIAS_PADRAO: Pick<Categoria, 'id' | 'nome' | 'prefixo'>[] = [
  { id: 'cat-som', prefixo: 'SOM', nome: 'Som' },
  { id: 'cat-mic', prefixo: 'MIC', nome: 'Microfones' },
  { id: 'cat-cab', prefixo: 'CAB', nome: 'Cabos e extensões' },
  { id: 'cat-ins', prefixo: 'INS', nome: 'Instrumentos' },
  { id: 'cat-ilu', prefixo: 'ILU', nome: 'Iluminação e elétrica' },
  { id: 'cat-mob', prefixo: 'MOB', nome: 'Mobiliário' },
  { id: 'cat-lit', prefixo: 'LIT', nome: 'Liturgia e decoração' },
  { id: 'cat-out', prefixo: 'OUT', nome: 'Outros' },
];

export function novaCategoria(campos: Partial<Categoria> & { id: string }, agora = new Date()): Categoria {
  const carimbo = agora.toISOString();
  return { nome: '', prefixo: '', status: 'ativa', criado_em: carimbo, atualizado_em: carimbo, ...campos };
}

/** "cab" → "CAB"; tira acentos e o que não for letra; no máximo 3 letras. */
export function normalizarPrefixo(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 3);
}

export function validarCategoria(c: Pick<Categoria, 'id' | 'nome' | 'prefixo'>, todas: Categoria[]): string[] {
  const erros: string[] = [];
  if (!c.nome.trim()) erros.push('Informe o nome da categoria.');
  if (!/^[A-Z]{3}$/.test(c.prefixo)) erros.push('O prefixo deve ter exatamente 3 letras (ex.: CAB).');
  else if (todas.some((o) => o.id !== c.id && o.prefixo === c.prefixo)) erros.push(`O prefixo ${c.prefixo} já é usado por outra categoria.`);
  if (todas.some((o) => o.id !== c.id && o.nome.trim().toLowerCase() === c.nome.trim().toLowerCase()))
    erros.push('Já existe uma categoria com esse nome.');
  return erros;
}

/** Ativas primeiro, na ordem das padrão; as novas em ordem alfabética depois. */
export function ordenarCategorias(lista: Categoria[]): Categoria[] {
  const ordem = (c: Categoria) => {
    const i = CATEGORIAS_PADRAO.findIndex((p) => p.id === c.id);
    return i < 0 ? 100 : i;
  };
  return [...lista].sort(
    (a, b) =>
      Number(a.status === 'inativa') - Number(b.status === 'inativa') ||
      // "Outros" sempre por último entre as ativas
      Number(a.id === 'cat-out') - Number(b.id === 'cat-out') ||
      ordem(a) - ordem(b) ||
      a.nome.localeCompare(b.nome, 'pt-BR'),
  );
}
