// Formulários de usuário (administrador), do próprio PIN e de categoria.
import { useEffect, useState } from 'preact/hooks';
import type { Categoria } from '../../dominio/tipos';
import { pinValido, validarUsuario } from '../../dominio/usuarios';
import { normalizarPrefixo, novaCategoria, validarCategoria } from '../../dominio/categorias';
import { buscar, novoId } from '../../dados/repositorio';
import { useEntidade } from '../../dados/ganchos';
import { salvarCategoria } from '../acoes/equipamentos';
import { salvarPessoa, trocarMeuPin, usePessoas, type DadosPessoa } from '../acoes/pessoas';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';

const soNumeros = (v: string) => v.replace(/\D/g, '').slice(0, 4);

function Erros({ erros }: { erros: string[] }) {
  if (!erros.length) return null;
  return (
    <ul class="erros" role="alert">
      {erros.map((x) => <li key={x}>{x}</li>)}
    </ul>
  );
}

/* ---------------- Pessoa (administrador) ---------------- */

const mensagem = (x: unknown) => (x instanceof Error ? x.message.replace(/\. O app tentará de novo sozinho em instantes\.$/, '.') : 'Erro');

export function FormUsuario({ id }: { id?: string }) {
  const { fecharPainel, avisar } = useEstado();
  const eu = useUsuario();
  const { pessoas } = usePessoas();
  const existente = id ? pessoas?.find((p) => p.id === id) : undefined;
  const [dados, setDados] = useState<DadosPessoa | null>(null);
  const [pin, setPin] = useState('');
  const [erros, setErros] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const novo = !id;

  useEffect(() => {
    if (dados) return;
    if (novo) setDados({ nome: '', administrador: false, ativo: true });
    else if (existente) setDados({ id: existente.id, nome: existente.nome, administrador: existente.administrador, ativo: existente.ativo });
  }, [existente]);
  if (!dados) return <p class="dica">Carregando…</p>;
  const mudar = (p: Partial<DadosPessoa>) => setDados({ ...dados, ...p });

  async function salvar(e: Event) {
    e.preventDefault();
    const final = { ...dados!, nome: dados!.nome.trim(), pin: pin || undefined };
    const problemas = validarUsuario({ id: final.id ?? '', nome: final.nome }, pessoas ?? [], novo || pin ? pin : null);
    setErros(problemas);
    if (problemas.length) return;
    setOcupado(true);
    try {
      await salvarPessoa(final);
      fecharPainel();
      avisar({ texto: novo ? `${final.nome} cadastrado(a). Informe o PIN à pessoa.` : `${final.nome}: alterações salvas` });
    } catch (x) {
      setErros([mensagem(x)]);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form class="formulario" onSubmit={salvar}>
      <label class="rotulo">
        Nome
        <input class="campo" value={dados.nome} onInput={(e) => mudar({ nome: e.currentTarget.value })} autoCapitalize="words" />
        <small class="dica">É o nome que a pessoa digita para entrar (maiúsculas e acentos não importam).</small>
      </label>
      <label class="rotulo">
        {novo ? 'PIN (4 números)' : 'Novo PIN (deixe em branco para manter)'}
        <input class="campo campo-pin" inputMode="numeric" value={pin} onInput={(e) => setPin(soNumeros(e.currentTarget.value))} />
      </label>
      {dados.id !== eu.id && (
        <label class="interruptor">
          <span>
            Administrador
            <small>Pode cadastrar pessoas e categorias.</small>
          </span>
          <input type="checkbox" checked={dados.administrador} onChange={(e) => mudar({ administrador: e.currentTarget.checked })} />
        </label>
      )}
      {!novo && dados.id !== eu.id && (
        <label class="interruptor">
          <span>
            Ativo
            <small>Desativar tira o acesso na hora, em todos os celulares (o histórico fica guardado).</small>
          </span>
          <input type="checkbox" checked={dados.ativo} onChange={(e) => mudar({ ativo: e.currentTarget.checked })} />
        </label>
      )}
      <Erros erros={erros} />
      <div class="acoes-form">
        <button type="submit" class="botao primario" disabled={ocupado}>{ocupado ? 'Salvando…' : novo ? 'Cadastrar' : 'Salvar'}</button>
      </div>
    </form>
  );
}

/** Qualquer pessoa troca o próprio PIN (precisa de internet). */
export function FormMeuPin() {
  const { fecharPainel, avisar } = useEstado();
  const [pin, setPin] = useState('');
  const [conferir, setConferir] = useState('');
  const [erros, setErros] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);

  async function salvar(e: Event) {
    e.preventDefault();
    const problemas = !pinValido(pin) ? ['O PIN deve ter 4 números.'] : pin !== conferir ? ['Os dois PINs não são iguais.'] : [];
    setErros(problemas);
    if (problemas.length) return;
    setOcupado(true);
    try {
      await trocarMeuPin(pin);
      fecharPainel();
      avisar({ texto: 'PIN trocado' });
    } catch (x) {
      setErros([mensagem(x)]);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form class="formulario" onSubmit={salvar}>
      <label class="rotulo">
        Novo PIN (4 números)
        <input class="campo campo-pin" inputMode="numeric" type="password" value={pin} onInput={(e) => setPin(soNumeros(e.currentTarget.value))} />
      </label>
      <label class="rotulo">
        Repita o novo PIN
        <input class="campo campo-pin" inputMode="numeric" type="password" value={conferir} onInput={(e) => setConferir(soNumeros(e.currentTarget.value))} />
      </label>
      <Erros erros={erros} />
      <div class="acoes-form">
        <button type="submit" class="botao primario" disabled={ocupado}>{ocupado ? 'Trocando…' : 'Trocar PIN'}</button>
      </div>
    </form>
  );
}

/* ---------------- Categoria ---------------- */

export function FormCategoria({ id }: { id?: string }) {
  const { fecharPainel, avisar } = useEstado();
  const todas = useEntidade('categorias');
  const equipamentos = useEntidade('equipamentos');
  const [c, setC] = useState<Categoria | null>(null);
  const [erros, setErros] = useState<string[]>([]);
  const novo = !id;

  useEffect(() => {
    (async () => setC((id ? await buscar('categorias', id) : undefined) ?? novaCategoria({ id: novoId() })))();
  }, [id]);
  if (!c) return null;
  const mudar = (p: Partial<Categoria>) => setC({ ...c, ...p });
  const emUso = equipamentos.filter((e) => e.categoria_id === c.id && e.status !== 'excluido').length;

  async function salvar(e: Event) {
    e.preventDefault();
    const final = { ...c!, nome: c!.nome.trim() };
    const problemas = validarCategoria(final, todas);
    setErros(problemas);
    if (problemas.length) return;
    const desfazer = await salvarCategoria(final);
    fecharPainel();
    avisar({ texto: novo ? `Categoria ${final.nome} criada` : `Categoria ${final.nome} salva`, desfazer });
  }

  return (
    <form class="formulario" onSubmit={salvar}>
      <label class="rotulo">
        Nome da categoria
        <input
          class="campo"
          placeholder="Ex.: Projeção e vídeo"
          value={c.nome}
          onInput={(e) => {
            const nome = e.currentTarget.value;
            // Sugere o prefixo enquanto for uma categoria nova sem prefixo digitado à mão
            mudar(novo && (!c.prefixo || c.prefixo === normalizarPrefixo(c.nome)) ? { nome, prefixo: normalizarPrefixo(nome) } : { nome });
          }}
        />
      </label>
      <label class="rotulo">
        Prefixo do código (3 letras)
        {novo || emUso === 0 ? (
          <input class="campo campo-curto" value={c.prefixo} onInput={(e) => mudar({ prefixo: normalizarPrefixo(e.currentTarget.value) })} autoCapitalize="characters" />
        ) : (
          <span class="codigo">{c.prefixo}</span>
        )}
        <small class="dica">
          {novo || emUso === 0 ? `Os códigos ficarão assim: ${c.prefixo || 'ABC'}-001, ${c.prefixo || 'ABC'}-002…` : 'O prefixo não muda porque já há equipamentos com ele.'}
        </small>
      </label>
      {!novo && (
        <label class="interruptor">
          <span>
            Ativa
            <small>{emUso ? `${emUso} equipamento(s) nesta categoria continuam registrados.` : 'Inativa não aparece no cadastro.'}</small>
          </span>
          <input type="checkbox" checked={c.status === 'ativa'} onChange={(e) => mudar({ status: e.currentTarget.checked ? 'ativa' : 'inativa' })} />
        </label>
      )}
      <Erros erros={erros} />
      <div class="acoes-form">
        <button type="submit" class="botao primario">{novo ? 'Criar categoria' : 'Salvar'}</button>
      </div>
    </form>
  );
}
