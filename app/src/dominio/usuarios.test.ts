import { describe, expect, it } from 'vitest';
import { conferirPin, embaralharPin, novoUsuario, seriaUltimoAdmin, usuariosAtivos, validarUsuario } from './usuarios';
import { normalizarPrefixo, novaCategoria, ordenarCategorias, validarCategoria } from './categorias';

describe('usuários', () => {
  it('PIN é embaralhado e conferido', async () => {
    const u = novoUsuario({ id: 'u1', nome: 'Ana' });
    u.pin_hash = await embaralharPin(u.id, '1234');
    expect(u.pin_hash).not.toContain('1234');
    expect(u.pin_hash).toHaveLength(64);
    expect(await conferirPin(u, '1234')).toBe(true);
    expect(await conferirPin(u, '4321')).toBe(false);
    expect(await conferirPin({ ...u, status: 'inativo' }, '1234')).toBe(false);
    // Mesmo PIN de outro usuário dá outro embaralhamento
    expect(await embaralharPin('u2', '1234')).not.toBe(u.pin_hash);
  });

  it('validação: nome único (sem diferenciar maiúsculas) e PIN de 4 números', () => {
    const todos = [novoUsuario({ id: 'u1', nome: 'Ana' })];
    expect(validarUsuario({ id: 'u2', nome: 'ana ' }, todos, '1234')).toHaveLength(1);
    expect(validarUsuario({ id: 'u2', nome: 'Bia' }, todos, '12a4')).toHaveLength(1);
    expect(validarUsuario({ id: 'u2', nome: 'Bia' }, todos, '123')).toHaveLength(1);
    expect(validarUsuario({ id: 'u1', nome: 'Ana' }, todos, null)).toHaveLength(0);
  });

  it('ativos em ordem alfabética; protege o último administrador', () => {
    const adm = novoUsuario({ id: 'a', nome: 'Zeca', administrador: true });
    const bia = novoUsuario({ id: 'b', nome: 'Bia' });
    const inativo = novoUsuario({ id: 'c', nome: 'Caio', status: 'inativo' });
    expect(usuariosAtivos([adm, bia, inativo]).map((u) => u.nome)).toEqual(['Bia', 'Zeca']);
    expect(seriaUltimoAdmin(adm, [adm, bia])).toBe(true);
    expect(seriaUltimoAdmin(adm, [adm, { ...bia, administrador: true }])).toBe(false);
    expect(seriaUltimoAdmin(bia, [adm, bia])).toBe(false);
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
