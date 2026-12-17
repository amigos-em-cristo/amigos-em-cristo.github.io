// Pessoas que usam o app: ficam só no servidor (o administrador lista e altera pela internet).
import { useEffect, useState } from 'preact/hooks';
import type { Usuario } from '../../dominio/tipos';
import { chamarServidor } from '../../sync/motor';
import { lerInterno } from '../../dados/repositorio';

const token = async () => (await lerInterno<{ token: string }>('_conexao'))?.token ?? '';

let cache: Usuario[] | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((fn) => fn());

export async function carregarPessoas(): Promise<Usuario[]> {
  const r = await chamarServidor<{ usuarios: Usuario[] }>({ acao: 'usuarios' }, await token());
  cache = r.usuarios;
  avisar();
  return cache;
}

export interface DadosPessoa {
  id?: string;
  nome: string;
  pin?: string;
  administrador: boolean;
  ativo: boolean;
}

export async function salvarPessoa(dados: DadosPessoa): Promise<void> {
  await chamarServidor({ acao: 'salvar_usuario', usuario: dados }, await token());
  await carregarPessoas();
}

export async function trocarMeuPin(pin: string): Promise<void> {
  await chamarServidor({ acao: 'meu_pin', pin }, await token());
}

/** Lista de pessoas (carrega do servidor ao abrir). erro = sem internet. */
export function usePessoas(): { pessoas: Usuario[] | null; erro: string } {
  const [, forcar] = useState(0);
  const [erro, setErro] = useState('');
  useEffect(() => {
    const ouvir = () => forcar((n) => n + 1);
    ouvintes.add(ouvir);
    carregarPessoas()
      .then(() => setErro(''))
      .catch((e) => setErro(e instanceof Error ? e.message : 'Sem conexão'));
    return () => {
      ouvintes.delete(ouvir);
    };
  }, []);
  return { pessoas: cache, erro };
}
