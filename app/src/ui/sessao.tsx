// Login simples: quem está usando o app neste aparelho.
// O aparelho lembra o último usuário (para já vir selecionado) e mantém a sessão até tocar em "Sair".
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';
import type { Usuario } from '../dominio/tipos';
import { conferirPin } from '../dominio/usuarios';
import { buscar, lerInterno, salvarInterno } from '../dados/repositorio';
import { useEntidade } from '../dados/ganchos';

interface Sessao {
  /** undefined = ainda carregando; null = ninguém entrou. */
  usuario: Usuario | null | undefined;
  ultimoUsuarioId: string | null;
  entrar: (u: Usuario, pin: string) => Promise<boolean>;
  /** Entra sem conferir o PIN (logo após criar o primeiro administrador). */
  entrarDireto: (u: Usuario) => Promise<void>;
  sair: () => Promise<void>;
}

const Contexto = createContext<Sessao | null>(null);

export function ProvedorSessao({ children }: { children: ComponentChildren }) {
  const [usuarioId, setUsuarioId] = useState<string | null | undefined>(undefined);
  const [ultimo, setUltimo] = useState<string | null>(null);
  const usuarios = useEntidade('usuarios');

  useEffect(() => {
    (async () => {
      setUltimo((await lerInterno<string>('_ultimo_usuario')) ?? null);
      const id = (await lerInterno<string>('_sessao')) ?? null;
      // Confere direto no banco (a lista do gancho ainda pode estar vazia neste momento)
      const u = id ? await buscar('usuarios', id) : undefined;
      setUsuarioId(u && u.status === 'ativo' ? id : null);
    })();
  }, []);

  // Sempre a versão mais recente do usuário (ex.: virou administrador em outro aparelho)
  const usuario = usuarioId === undefined ? undefined : (usuarios.find((u) => u.id === usuarioId) ?? null);
  // Desativado por um administrador (em outro aparelho) → sai
  const desativado = usuario?.status === 'inativo';
  useEffect(() => {
    if (desativado) salvarInterno('_sessao', undefined).then(() => setUsuarioId(null));
  }, [desativado]);

  const valor = useMemo<Sessao>(() => {
    async function entrarDireto(u: Usuario) {
      await salvarInterno('_sessao', u.id);
      await salvarInterno('_ultimo_usuario', u.id);
      setUltimo(u.id);
      setUsuarioId(u.id);
    }
    return {
      usuario: usuarioId && !usuario && usuarios.length === 0 ? undefined : desativado ? null : usuario,
      ultimoUsuarioId: ultimo,
      entrarDireto,
      async entrar(u, pin) {
        if (!(await conferirPin(u, pin))) return false;
        await entrarDireto(u);
        return true;
      },
      async sair() {
        await salvarInterno('_sessao', undefined);
        setUsuarioId(null);
      },
    };
  }, [usuarioId, usuario, usuarios.length, ultimo, desativado]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSessao(): Sessao {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error('useSessao fora do ProvedorSessao');
  return ctx;
}

/** Usuário logado (use dentro da área que só aparece depois de entrar). */
export function useUsuario(): Usuario {
  const u = useSessao().usuario;
  if (!u) throw new Error('Nenhum usuário logado');
  return u;
}
