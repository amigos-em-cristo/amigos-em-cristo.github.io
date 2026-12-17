// Banco local (IndexedDB) — a FONTE DA VERDADE do app: tudo é gravado aqui primeiro.
//
// ► Nova entidade? Acrescente a loja em AppDB e crie-a num bloco `if (versaoAntiga < N)`,
//   aumentando VERSAO. Nunca altere blocos antigos (os aparelhos já instalados dependem deles).
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Categoria, Equipamento, ItemFila } from '../dominio/tipos';

export interface AppDB extends DBSchema {
  equipamentos: { key: string; value: Equipamento };
  categorias: { key: string; value: Categoria };
  /** Sem uso desde a Etapa 3 (usuários ficam só no servidor); mantida porque já existe nos aparelhos. */
  usuarios: { key: string; value: { id: string } };
  fila_sync: { key: string; value: ItemFila; indexes: { registro_id: string } };
  config: { key: string; value: { chave: string; valor: unknown } };
}

// Nome PRÓPRIO de cada app: no GitHub Pages todos os apps ficam em iristenio.github.io e dividem o
// mesmo IndexedDB — com nomes iguais, um app leria/apagaria os dados do outro.
// O criar-projeto.ps1 troca 'app' pelo nome da pasta do projeto. Nunca mude depois de publicado.
export const NOME_BANCO = 'inventario';
const VERSAO = 1;

let conexao: Promise<IDBPDatabase<AppDB>> | null = null;

export function abrirBanco(): Promise<IDBPDatabase<AppDB>> {
  conexao ??= openDB<AppDB>(NOME_BANCO, VERSAO, {
    upgrade(db, versaoAntiga) {
      if (versaoAntiga < 1) {
        db.createObjectStore('equipamentos', { keyPath: 'id' });
        db.createObjectStore('categorias', { keyPath: 'id' });
        db.createObjectStore('usuarios', { keyPath: 'id' });
        db.createObjectStore('fila_sync', { keyPath: 'id' }).createIndex('registro_id', 'registro_id');
        db.createObjectStore('config', { keyPath: 'chave' });
      }
      // if (versaoAntiga < 2) { db.createObjectStore('minha_entidade', { keyPath: 'id' }); }
    },
  });
  return conexao;
}

/** Só para testes: fecha e esquece a conexão atual. */
export async function fecharBanco() {
  if (conexao) (await conexao).close();
  conexao = null;
}
