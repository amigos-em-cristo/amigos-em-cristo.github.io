// Login direto (regra de 17/12/2026): cada pessoa entra com nome + PIN, conferidos pelo SERVIDOR.
// Ninguém cola código de conexão. O aparelho guarda só o código de sessão e o nome/perfil de quem entrou;
// o login vale até tocar em "Sair" (ou até o administrador desativar a pessoa).
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';
import type { Usuario } from '../dominio/tipos';
import { contarPendentes, lerInterno, salvarInterno } from '../dados/repositorio';
import { aoAtualizarUsuario, aoTerminarSessao, chamarServidor, desligarSessao, ligarSessao, sincronizar } from '../sync/motor';

interface RespostaEntrar {
  token: string;
  usuario: Usuario;
}

interface Sessao {
  /** undefined = ainda carregando; null = ninguém entrou. */
  usuario: Usuario | null | undefined;
  ultimoNome: string;
  entrar: (nome: string, pin: string) => Promise<void>;
  primeiroAcesso: (nome: string, pin: string) => Promise<void>;
  /** trocar = outra pessoa vai entrar: esquece o nome lembrado. */
  sair: (trocar?: boolean) => Promise<void>;
  /** Código de sessão (para chamadas como "listar pessoas"). */
  token: () => Promise<string>;
}

const Contexto = createContext<Sessao | null>(null);

async function lerToken(): Promise<string> {
  return (await lerInterno<{ token: string }>('_conexao'))?.token ?? '';
}

export function ProvedorSessao({ children }: { children: ComponentChildren }) {
  const [usuario, setUsuario] = useState<Usuario | null | undefined>(undefined);
  const [ultimoNome, setUltimoNome] = useState('');

  useEffect(() => {
    (async () => {
      setUltimoNome((await lerInterno<string>('_ultimo_nome')) ?? '');
      const token = await lerToken();
      setUsuario(token ? ((await lerInterno<Usuario>('_usuario')) ?? null) : null);
    })();
    const parar1 = aoTerminarSessao(async () => {
      await salvarInterno('_usuario', undefined);
      setUsuario(null);
    });
    const parar2 = aoAtualizarUsuario(async (u) => {
      await salvarInterno('_usuario', u);
      setUsuario(u);
    });
    return () => {
      parar1();
      parar2();
    };
  }, []);

  const valor = useMemo<Sessao>(() => {
    async function comecar(r: RespostaEntrar) {
      await salvarInterno('_usuario', r.usuario);
      await salvarInterno('_ultimo_nome', r.usuario.nome);
      setUltimoNome(r.usuario.nome);
      await ligarSessao(r.token);
      setUsuario(r.usuario);
    }
    return {
      usuario,
      ultimoNome,
      token: lerToken,
      async entrar(nome, pin) {
        await comecar(await chamarServidor<RespostaEntrar>({ acao: 'entrar', nome, pin }));
      },
      async primeiroAcesso(nome, pin) {
        await comecar(await chamarServidor<RespostaEntrar>({ acao: 'primeiro_acesso', nome, pin }));
      },
      async sair(trocar = false) {
        // Envia o que falta antes de sair (se houver internet); a sessão é encerrada no servidor
        if (await contarPendentes()) await sincronizar();
        const token = await lerToken();
        chamarServidor({ acao: 'sair' }, token).catch(() => undefined);
        await desligarSessao();
        await salvarInterno('_usuario', undefined);
        if (trocar) {
          await salvarInterno('_ultimo_nome', undefined);
          setUltimoNome('');
        }
        setUsuario(null);
      },
    };
  }, [usuario, ultimoNome]);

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
