// Regras dos usuários e do login simples (nome + PIN de 4 dígitos).
// Segurança propositalmente leve (pedido do ministério): o PIN só evita uso por engano/curiosos.
import type { Usuario } from './tipos';

export function novoUsuario(campos: Partial<Usuario> & { id: string }, agora = new Date()): Usuario {
  const carimbo = agora.toISOString();
  return { nome: '', pin_hash: '', administrador: false, status: 'ativo', criado_em: carimbo, atualizado_em: carimbo, ...campos };
}

export const pinValido = (pin: string) => /^\d{4}$/.test(pin);

/** Embaralha o PIN (SHA-256 com o id do usuário), para não ficar legível na planilha. */
export async function embaralharPin(usuarioId: string, pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(`aec|${usuarioId}|${pin}`);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function conferirPin(u: Usuario, pin: string): Promise<boolean> {
  return u.status === 'ativo' && u.pin_hash === (await embaralharPin(u.id, pin));
}

export function validarUsuario(u: Pick<Usuario, 'id' | 'nome'>, todos: Usuario[], pin: string | null): string[] {
  const erros: string[] = [];
  const nome = u.nome.trim();
  if (!nome) erros.push('Informe o nome.');
  else if (todos.some((o) => o.id !== u.id && o.nome.trim().toLowerCase() === nome.toLowerCase()))
    erros.push('Já existe um usuário com esse nome.');
  if (pin !== null && !pinValido(pin)) erros.push('O PIN deve ter 4 números.');
  return erros;
}

/** Ativos em ordem alfabética (para os botões da tela Entrar). */
export function usuariosAtivos(todos: Usuario[]): Usuario[] {
  return todos.filter((u) => u.status === 'ativo').sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Nunca deixar o app sem administrador ativo. */
export function seriaUltimoAdmin(u: Usuario, todos: Usuario[]): boolean {
  return u.administrador && u.status === 'ativo' && !todos.some((o) => o.id !== u.id && o.administrador && o.status === 'ativo');
}
