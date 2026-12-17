// Tela Entrar: nome (o aparelho lembra o último) + PIN de 4 dígitos, conferidos pelo servidor.
// Sem código de conexão. Enquanto a planilha não tiver nenhum usuário, mostra "Primeiro acesso".
import { useEffect, useState } from 'preact/hooks';
import { pinValido } from '../../dominio/usuarios';
import { chamarServidor, ErroApi } from '../../sync/motor';
import { useSessao } from '../sessao';

export const IGREJA = 'Capela Sagrado Coração de Jesus';
export const PAROQUIA = 'Paróquia Nossa Senhora de Lourdes';

function Topo({ texto }: { texto: string }) {
  return (
    <div class="entrar-topo">
      <img src="logo.png" alt="Ministério Amigos em Cristo" class="entrar-logo" />
      <p class="entrar-sub">
        {IGREJA}
        <br />
        {PAROQUIA}
      </p>
      <h1>{texto}</h1>
    </div>
  );
}

const mensagem = (x: unknown) =>
  x instanceof ErroApi ? x.message.replace(/\. O app tentará de novo sozinho em instantes\.$/, '.') : 'Não foi possível falar com o servidor.';

/** Teclado numérico grande (sem abrir o teclado do celular). */
function TecladoPin({ pin, aoMudar, erro, desligado }: { pin: string; aoMudar: (f: (p: string) => string) => void; erro?: boolean; desligado?: boolean }) {
  // Atualização em função do valor anterior: toques rápidos não perdem dígitos
  const tecla = (d: string) => aoMudar((p) => (p.length < 4 ? p + d : p));
  const apagar = () => aoMudar((p) => p.slice(0, -1));
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return; // digitando o nome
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
          <button key={d} type="button" disabled={desligado} onClick={() => tecla(d)}>{d}</button>
        ))}
        <span />
        <button type="button" disabled={desligado} onClick={() => tecla('0')}>0</button>
        <button type="button" disabled={desligado} aria-label="Apagar" onClick={apagar}>⌫</button>
      </div>
    </div>
  );
}

export function TelaEntrar() {
  // null = consultando o servidor; 'sem-rede' = não conseguiu
  const [temUsuarios, setTemUsuarios] = useState<boolean | null | 'sem-rede'>(null);

  async function consultar() {
    setTemUsuarios(null);
    try {
      const r = await chamarServidor<{ temUsuarios: boolean }>({ acao: 'estado' });
      setTemUsuarios(r.temUsuarios);
    } catch {
      setTemUsuarios('sem-rede');
    }
  }
  useEffect(() => {
    consultar();
  }, []);

  return (
    <div class="tela-entrar">
      {temUsuarios === false ? (
        <PrimeiroAcesso />
      ) : temUsuarios === 'sem-rede' ? (
        <div class="entrar-caixa">
          <Topo texto="Sem conexão" />
          <p class="dica centro">Para entrar, o celular precisa de internet (só na entrada; depois o app funciona sem internet).</p>
          <button class="botao primario" onClick={consultar}>Tentar de novo</button>
        </div>
      ) : (
        <Entrar carregando={temUsuarios === null} />
      )}
    </div>
  );
}

function Entrar({ carregando }: { carregando: boolean }) {
  const { entrar, ultimoNome } = useSessao();
  const [nome, setNome] = useState(ultimoNome);
  const [editandoNome, setEditandoNome] = useState(!ultimoNome);
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (ultimoNome && !nome) {
      setNome(ultimoNome);
      setEditandoNome(false);
    }
  }, [ultimoNome]);

  useEffect(() => {
    if (pin.length !== 4) return;
    if (!nome.trim()) {
      setErro('Digite seu nome primeiro.');
      setPin('');
      return;
    }
    setOcupado(true);
    setErro('');
    entrar(nome.trim(), pin)
      .catch((x) => {
        setErro(mensagem(x));
        setTimeout(() => setPin(''), 600);
      })
      .finally(() => setOcupado(false));
  }, [pin]);

  return (
    <div class={`entrar-caixa${editandoNome ? ' com-nome' : ''}`}>
      <Topo texto={!editandoNome && nome ? `Olá, ${nome}!` : 'Entrar'} />
      {editandoNome ? (
        <label class="rotulo">
          Seu nome
          <input class="campo" value={nome} onInput={(e) => setNome(e.currentTarget.value)} autoComplete="username" autoCapitalize="words" />
        </label>
      ) : null}
      <p class={`dica centro${erro ? ' erro-texto' : ''}`} role={erro ? 'alert' : undefined}>
        {ocupado ? 'Conferindo…' : erro || (carregando ? 'Conectando…' : 'Digite seu PIN de 4 números.')}
      </p>
      <TecladoPin pin={pin} aoMudar={setPin} erro={!!erro} desligado={ocupado} />
      {!editandoNome && (
        <button
          class="link centro"
          onClick={() => {
            setEditandoNome(true);
            setNome('');
            setPin('');
            setErro('');
          }}
        >
          Não é {nome}? Trocar
        </button>
      )}
      <p class="dica centro pequena">Esqueceu o PIN? Peça ao administrador para trocar.</p>
    </div>
  );
}

function PrimeiroAcesso() {
  const { primeiroAcesso } = useSessao();
  const [nome, setNome] = useState('');
  const [pin, setPin] = useState('');
  const [conferir, setConferir] = useState('');
  const [erros, setErros] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);

  async function criar(e: Event) {
    e.preventDefault();
    const problemas: string[] = [];
    if (!nome.trim()) problemas.push('Informe o nome.');
    if (!pinValido(pin)) problemas.push('O PIN deve ter 4 números.');
    else if (pin !== conferir) problemas.push('Os dois PINs não são iguais.');
    setErros(problemas);
    if (problemas.length) return;
    setOcupado(true);
    try {
      await primeiroAcesso(nome.trim(), pin);
    } catch (x) {
      setErros([mensagem(x)]);
    } finally {
      setOcupado(false);
    }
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
      <button type="submit" class="botao primario" disabled={ocupado}>{ocupado ? 'Criando…' : 'Criar e entrar'}</button>
    </form>
  );
}
