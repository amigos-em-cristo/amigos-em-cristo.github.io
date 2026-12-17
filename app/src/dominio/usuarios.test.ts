import { describe, expect, it } from 'vitest';
import { ordenarUsuarios, validarUsuario } from './usuarios';
import { normalizarPrefixo, novaCategoria, ordenarCategorias, validarCategoria } from './categorias';
import { CATEGORIAS_PADRAO } from './categorias';
import { createRequire } from 'node:module';

const nucleo = createRequire(import.meta.url)('../../../backend/nucleo.js');

describe('usuários (conferência da tela; o PIN é conferido no servidor)', () => {
  const u = (id: string, nome: string, extra = {}) => ({ id, nome, administrador: false, ativo: true, ...extra });
  it('nome único (sem diferenciar maiúsculas) e PIN de 4 números', () => {
    const todos = [u('u1', 'Ana')];
    expect(validarUsuario({ id: 'u2', nome: 'ana ' }, todos, '1234')).toHaveLength(1);
    expect(validarUsuario({ id: 'u2', nome: 'Bia' }, todos, '12a4')).toHaveLength(1);
    expect(validarUsuario({ id: 'u1', nome: 'Ana' }, todos, null)).toHaveLength(0);
  });
  it('ativos em ordem alfabética, inativos no fim', () => {
    expect(ordenarUsuarios([u('a', 'Zeca'), u('c', 'Caio', { ativo: false }), u('b', 'Bia')]).map((x) => x.nome)).toEqual(['Bia', 'Zeca', 'Caio']);
  });
  it('categorias padrão do app e do servidor são as mesmas', () => {
    expect(nucleo.CATEGORIAS_PADRAO.map((c: string[]) => ({ id: c[0], prefixo: c[1], nome: c[2] }))).toEqual(CATEGORIAS_PADRAO);
  });
});

describe('categorias', () => {
  it('prefixo: 3 letras maiúsculas, sem acento, único', () => {
    expect(normalizarPrefixo('ção1x')).toBe('CAO');
    const todas = [novaCategoria({ id: 'cat-cab', nome: 'Cabos', prefixo: 'CAB' })];
    expect(validarCategoria({ id: 'n', nome: 'Cabeamento', prefixo: 'CAB' }, todas)).toHaveLength(1);
    expect(validarCategoria({ id: 'n', nome: 'cabos', prefixo: 'CBO' }, todas)).toHaveLength(1);
    expect(validarCategoria({ id: 'n', nome: 'Projeção', prefixo: 'PR' }, todas)).toHaveLength(1);
    expect(validarCategoria({ id: 'n', nome: 'Projeção', prefixo: 'PRJ' }, todas)).toHaveLength(0);
  });

  it('ordem: padrão primeiro, novas depois, "Outros" por último e inativas no fim', () => {
    const lista = [
      novaCategoria({ id: 'cat-out', nome: 'Outros', prefixo: 'OUT' }),
      novaCategoria({ id: 'x2', nome: 'Projeção', prefixo: 'PRJ' }),
      novaCategoria({ id: 'x1', nome: 'Antigos', prefixo: 'ANT', status: 'inativa' }),
      novaCategoria({ id: 'cat-cab', nome: 'Cabos', prefixo: 'CAB' }),
      novaCategoria({ id: 'cat-som', nome: 'Som', prefixo: 'SOM' }),
    ];
    expect(ordenarCategorias(lista).map((c) => c.prefixo)).toEqual(['SOM', 'CAB', 'PRJ', 'OUT', 'ANT']);
  });
});
