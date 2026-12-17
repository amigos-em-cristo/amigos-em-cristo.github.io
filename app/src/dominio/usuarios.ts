// Regras dos usuários (login simples: nome + PIN de 4 dígitos).
// Quem confere o PIN é o SERVIDOR (backend/acesso_nucleo.js); aqui ficam só as conferências da tela.
import type { Usuario } from './tipos';

export const pinValido = (pin: string) => /^\d{4}$/.test(pin);

/** Conferência antes de enviar ao servidor (ele confere de novo). */
export function validarUsuario(u: Pick<Usuario, 'id' | 'nome'>, todos: Pick<Usuario, 'id' | 'nome'>[], pin: string | null): string[] {
  const erros: string[] = [];
  const nome = u.nome.trim();
  if (!nome) erros.push('Informe o nome.');
  else if (todos.some((o) => o.id !== u.id && o.nome.trim().toLowerCase() === nome.toLowerCase()))
    erros.push('Já existe uma pessoa com esse nome.');
  if (pin !== null && !pinValido(pin)) erros.push('O PIN deve ter 4 números.');
  return erros;
}

/** Ativos em ordem alfabética; inativos no fim. */
export function ordenarUsuarios(todos: Usuario[]): Usuario[] {
  return [...todos].sort((a, b) => Number(!a.ativo) - Number(!b.ativo) || a.nome.localeCompare(b.nome, 'pt-BR'));
}
