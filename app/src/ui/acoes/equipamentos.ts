// Ações da interface: gravam localmente e devolvem a função "Desfazer".
import type { Categoria, Equipamento, Usuario } from '../../dominio/tipos';
import { gerarCodigos } from '../../dominio/equipamentos';
import { embaralharPin } from '../../dominio/usuarios';
import { gravar, listarTodos, novoId, salvar, type Alteracao } from '../../dados/repositorio';

export type Desfazer = () => Promise<void>;

/** Volta cada registro à versão anterior (ou "apaga" logicamente o que foi criado). */
function desfazerVarios<T extends Equipamento>(pares: { anterior: T | undefined; atual: T }[]): Desfazer {
  return async () => {
    await gravar(
      pares.map(({ anterior, atual }) => ({
        entidade: 'equipamentos' as const,
        registro: anterior ?? { ...atual, status: 'excluido' as const },
      })),
    );
  };
}

/**
 * Cadastra 1 ou mais equipamentos iguais (regra 2). Os códigos são calculados AQUI, na hora de gravar,
 * a partir de todos os equipamentos do aparelho. Devolve os códigos criados.
 */
export async function cadastrarEquipamentos(
  modelo: Equipamento,
  categoria: Categoria,
  quantidade: number,
): Promise<{ codigos: string[]; desfazer: Desfazer }> {
  const todos = await listarTodos('equipamentos');
  const codigos = gerarCodigos(categoria.prefixo, quantidade, todos);
  const novos = codigos.map((codigo, i) => ({ ...modelo, id: i === 0 ? modelo.id : novoId(), codigo }));
  await gravar(novos.map((registro) => ({ entidade: 'equipamentos', registro }) as Alteracao));
  return { codigos, desfazer: desfazerVarios(novos.map((atual) => ({ anterior: undefined, atual }))) };
}

export async function salvarEquipamento(e: Equipamento): Promise<Desfazer> {
  const anterior = await salvar('equipamentos', e);
  return desfazerVarios([{ anterior, atual: e }]);
}

export async function darBaixa(e: Equipamento, motivo: string): Promise<Desfazer> {
  return salvarEquipamento({ ...e, status: 'baixado', motivo_baixa: motivo });
}

export async function reativar(e: Equipamento): Promise<Desfazer> {
  return salvarEquipamento({ ...e, status: 'ativo', motivo_baixa: '' });
}

/** Exclusão lógica (o registro continua salvo com status "excluido"; o código não é reaproveitado). */
export async function excluirEquipamento(e: Equipamento): Promise<Desfazer> {
  const atual: Equipamento = { ...e, status: 'excluido' };
  const [anterior] = await gravar([{ entidade: 'equipamentos', registro: atual, operacao: 'excluir' }]);
  return desfazerVarios([{ anterior: anterior as Equipamento | undefined, atual }]);
}

/* ---------------- Cadastros (administrador) ---------------- */

export async function salvarCategoria(c: Categoria): Promise<Desfazer> {
  const anterior = await salvar('categorias', c);
  return async () => {
    await salvar('categorias', anterior ?? { ...c, status: 'inativa' });
  };
}

/** Grava o usuário; se `pin` vier preenchido, troca o PIN. */
export async function salvarUsuario(u: Usuario, pin?: string): Promise<Usuario> {
  const final = pin ? { ...u, pin_hash: await embaralharPin(u.id, pin) } : u;
  await salvar('usuarios', final);
  return final;
}
