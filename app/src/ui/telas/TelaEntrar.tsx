// Tela Entrar: escolher o nome (o aparelho lembra o último) e digitar o PIN de 4 dígitos.
// No primeiro uso (nenhum usuário), cria o administrador.
import { useEffect, useState } from 'preact/hooks';
import type { Usuario } from '../../dominio/tipos';
import { novoUsuario, pinValido, usuariosAtivos, validarUsuario } from '../../dominio/usuarios';
import { useEntidade } from '../../dados/ganchos';
import { novoId } from '../../dados/repositorio';
import { salvarUsuario } from '../acoes/equipamentos';
import { useSessao } from '../sessao';

export const IGREJA = 'Capela Sagrado Coração de Jesus';

function Topo({ texto }: { texto: string }) {
  return (
    <div class="entrar-topo">
      <img src="logo.png" alt="Ministério Amigos em Cristo" class="entrar-logo" />
      <p class="entrar-sub">
        <strong>Patrimônio</strong> · {IGREJA}
      </p>
      <h1>{texto}</h1>
    </div>
  );
}

/** Teclado numérico grande (sem abrir o teclado do celular). */
function TecladoPin({ pin, aoMudar, erro }: { pin: string; aoMudar: (f: (p: string) => string) => void; erro?: boolean }) {
  // Atualização em função do valor anterior: toques rápidos não perdem dígitos
  const tecla = (d: string) => aoMudar((p) => (p.length < 4 ? p + d : p));
  const apagar = () => aoMudar((p) => p.slice(0, -1));
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) tecla(e.key);
      else if (e.key === 'Backspace') apagar();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, []);

  return (
    <div class="pin">
      <div class={`pin-pontos${erro ? ' erro' : ''}`} aria-label={`${pin.length} de 4 dígitos`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} class={i < pin.length ? 'cheio' : ''} />
        ))}
      </div>
      <div class="pin-teclas">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" onClick={() => tecla(d)}>{d}</button>
        ))}
        <span />
        <button type="button" onClick={() => tecla('0')}>0</button>
        <button type="button" aria-label="Apagar" onClick={apagar}>⌫</button>
      </div>
    </div>
  );
}

export function TelaEntrar() {
  const usuarios = useEntidade('usuarios');
  const [carregou, setCarregou] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setCarregou(true), 400);
    return () => clearTimeout(t);
  }, []);
  if (!carregou && usuarios.length === 0) return <div class="tela-entrar" />;
  return <div class="tela-entrar">{usuarios.length === 0 ? <PrimeiroAcesso /> : <Entrar usuarios={usuarios} />}</div>;
}

function Entrar({ usuarios }: { usuarios: Usuario[] }) {
  const { entrar, ultimoUsuarioId } = useSessao();
  const ativos = usuariosAtivos(usuarios);
  const lembrado = () => ativos.find((u) => u.id === ultimoUsuarioId) ?? (ativos.length === 1 ? ativos[0] : null);
  const [escolhido, setEscolhido] = useState<Usuario | null>(lembrado);
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState(false);
  // O último usuário é lido do aparelho logo ao abrir; se chegar depois, já seleciona
  useEffect(() => {
    if (!escolhido) setEscolhido(lembrado());
  }, [ultimoUsuarioId]);

  useEffect(() => {
    if (pin.length !== 4 || !escolhido) return;
    entrar(escolhido, pin).then((ok) => {
      if (!ok) {
        setErro(true);
        setTimeout(() => {
          setPin('');
          setErro(false);
        }, 700);
      }
    });
  }, [pin]);

  if (!escolhido)
    return (
      <div class="entrar-caixa">
        <Topo texto="Quem está usando?" />
        <div class="entrar-nomes">
          {ativos.map((u) => (
            <button key={u.id} class="botao" onClick={() => setEscolhido(u)}>
              {u.nome}
            </button>
          ))}
        </div>
      </div>
    );

  return (
    <div class="entrar-caixa">
      <Topo texto={`Olá, ${escolhido.nome}!`} />
      <p class="dica centro">{erro ? 'PIN incorreto. Tente de novo.' : 'Digite seu PIN de 4 números.'}</p>
      <TecladoPin pin={pin} aoMudar={setPin} erro={erro} />
      {ativos.length > 1 && (
        <button
          class="link centro"
          onClick={() => {
            setEscolhido(null);
            setPin('');
          }}
        >
          Não é {escolhido.nome}? Trocar
        </button>
      )}
      <p class="dica centro pequena">Esqueceu o PIN? Peça ao administrador para trocar.</p>
    </div>
  );
}

function PrimeiroAcesso() {
  const { entrarDireto } = useSessao();
  const [nome, setNome] = useState('');
  const [pin, setPin] = useState('');
  const [conferir, setConferir] = useState('');
  const [erros, setErros] = useState<string[]>([]);

  async function criar(e: Event) {
    e.preventDefault();
    const u = novoUsuario({ id: novoId(), nome: nome.trim(), administrador: true });
    const problemas = validarUsuario(u, [], pin);
    if (pinValido(pin) && pin !== conferir) problemas.push('Os dois PINs não são iguais.');
    setErros(problemas);
    if (problemas.length) return;
    await entrarDireto(await salvarUsuario(u, pin));
  }

  const soNumeros = (v: string) => v.replace(/\D/g, '').slice(0, 4);

  return (
    <form class="entrar-caixa formulario" onSubmit={criar}>
      <Topo texto="Primeiro acesso" />
      <p class="dica">
        Crie o <strong>administrador</strong> do app. Depois, em Ajustes, ele cadastra as outras pessoas.
      </p>
      <label class="rotulo">
        Seu nome
        <input class="campo" value={nome} onInput={(e) => setNome(e.currentTarget.value)} autoComplete="name" />
      </label>
      <div class="linha">
        <label class="rotulo">
          PIN (4 números)
          <input class="campo campo-pin" inputMode="numeric" type="password" value={pin} onInput={(e) => setPin(soNumeros(e.currentTarget.value))} />
        </label>
        <label class="rotulo">
          Repita o PIN
          <input class="campo campo-pin" inputMode="numeric" type="password" value={conferir} onInput={(e) => setConferir(soNumeros(e.currentTarget.value))} />
        </label>
      </div>
      {erros.length > 0 && (
        <ul class="erros" role="alert">
          {erros.map((x) => <li key={x}>{x}</li>)}
        </ul>
      )}
      <button type="submit" class="botao primario">Criar e entrar</button>
    </form>
  );
}
