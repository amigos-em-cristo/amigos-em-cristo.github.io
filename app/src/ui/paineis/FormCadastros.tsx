// Formulários de usuário (administrador), do próprio PIN e de categoria.
import { useEffect, useState } from 'preact/hooks';
import type { Categoria, Usuario } from '../../dominio/tipos';
import { novoUsuario, pinValido, seriaUltimoAdmin, validarUsuario } from '../../dominio/usuarios';
import { normalizarPrefixo, novaCategoria, validarCategoria } from '../../dominio/categorias';
import { buscar, novoId } from '../../dados/repositorio';
import { useEntidade } from '../../dados/ganchos';
import { salvarCategoria, salvarUsuario } from '../acoes/equipamentos';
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

/* ---------------- Usuário ---------------- */

export function FormUsuario({ id }: { id?: string }) {
  const { fecharPainel, avisar } = useEstado();
  const eu = useUsuario();
  const todos = useEntidade('usuarios');
  const [u, setU] = useState<Usuario | null>(null);
  const [pin, setPin] = useState('');
  const [erros, setErros] = useState<string[]>([]);
  const novo = !id;

  useEffect(() => {
    (async () => setU((id ? await buscar('usuarios', id) : undefined) ?? novoUsuario({ id: novoId() })))();
  }, [id]);
  if (!u) return null;
  const mudar = (p: Partial<Usuario>) => setU({ ...u, ...p });
  const original = todos.find((t) => t.id === u.id);

  async function salvar(e: Event) {
    e.preventDefault();
    const final = { ...u!, nome: u!.nome.trim() };
    const problemas = validarUsuario(final, todos, novo || pin ? pin : null);
    if (original && seriaUltimoAdmin(original, todos) && (!final.administrador || final.status === 'inativo'))
      problemas.push('O app precisa de pelo menos um administrador ativo.');
    setErros(problemas);
    if (problemas.length) return;
    await salvarUsuario(final, pin || undefined);
    fecharPainel();
    avisar({ texto: novo ? `${final.nome} cadastrado(a). Informe o PIN à pessoa.` : `${final.nome}: alterações salvas` });
  }

  return (
    <form class="formulario" onSubmit={salvar}>
      <label class="rotulo">
        Nome
        <input class="campo" value={u.nome} onInput={(e) => mudar({ nome: e.currentTarget.value })} />
      </label>
      <label class="rotulo">
        {novo ? 'PIN (4 números)' : 'Novo PIN (deixe em branco para manter)'}
        <input class="campo campo-pin" inputMode="numeric" value={pin} onInput={(e) => setPin(soNumeros(e.currentTarget.value))} />
      </label>
      <label class="interruptor">
        <span>
          Administrador
          <small>Pode cadastrar pessoas e categorias.</small>
        </span>
        <input type="checkbox" checked={u.administrador} onChange={(e) => mudar({ administrador: e.currentTarget.checked })} />
      </label>
      {!novo && u.id !== eu.id && (
        <label class="interruptor">
          <span>
            Ativo
            <small>Desative quem não usa mais o app (o histórico fica guardado).</small>
          </span>
          <input type="checkbox" checked={u.status === 'ativo'} onChange={(e) => mudar({ status: e.currentTarget.checked ? 'ativo' : 'inativo' })} />
        </label>
      )}
      <Erros erros={erros} />
      <div class="acoes-form">
        <button type="submit" class="botao primario">{novo ? 'Cadastrar' : 'Salvar'}</button>
      </div>
    </form>
  );
}

/** Qualquer usuário troca o próprio PIN. */
export function FormMeuPin() {
  const { fecharPainel, avisar } = useEstado();
  const eu = useUsuario();
  const [pin, setPin] = useState('');
  const [conferir, setConferir] = useState('');
  const [erros, setErros] = useState<string[]>([]);

  async function salvar(e: Event) {
    e.preventDefault();
    const problemas = !pinValido(pin) ? ['O PIN deve ter 4 números.'] : pin !== conferir ? ['Os dois PINs não são iguais.'] : [];
    setErros(problemas);
    if (problemas.length) return;
    await salvarUsuario(eu, pin);
    fecharPainel();
    avisar({ texto: 'PIN trocado' });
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
        <button type="submit" class="botao primario">Trocar PIN</button>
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
