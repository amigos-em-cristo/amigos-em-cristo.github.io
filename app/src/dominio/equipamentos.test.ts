import { describe, expect, it } from 'vitest';
import {
  codigoAoMudarCategoria,
  descreverCodigos,
  filtrarEquipamentos,
  formatarReais,
  lerReais,
  resolverCodigosRepetidos,
  gerarCodigos,
  locaisUsados,
  novoEquipamento,
  proximoNumero,
  resumir,
  validarEquipamento,
} from './equipamentos';
import { novaCategoria } from './categorias';

let seq = 0;
const eq = (campos = {}) => novoEquipamento({ id: `e${++seq}`, nome: 'x', categoria_id: 'cat-cab', ...campos });
const cat = (id: string, prefixo: string) => novaCategoria({ id, prefixo, nome: prefixo });

describe('códigos', () => {
  it('próximo número: maior usado + 1, contando baixados e excluídos (nunca reaproveita)', () => {
    const lista = [
      eq({ codigo: 'CAB-001' }),
      eq({ codigo: 'CAB-007', status: 'excluido' }),
      eq({ codigo: 'CAB-003', status: 'baixado' }),
      eq({ codigo: 'SOM-020' }),
    ];
    expect(proximoNumero('CAB', lista)).toBe(8);
    expect(proximoNumero('MIC', lista)).toBe(1);
  });

  it('lote gera códigos em sequência', () => {
    const codigos = gerarCodigos('CAB', 3, [eq({ codigo: 'CAB-009' })]);
    expect(codigos).toEqual(['CAB-010', 'CAB-011', 'CAB-012']);
    expect(descreverCodigos(codigos)).toBe('CAB-010 a CAB-012');
    expect(descreverCodigos(['SOM-001'])).toBe('SOM-001');
  });

  it('passa de 999 sem quebrar', () => {
    expect(gerarCodigos('CAB', 2, [eq({ codigo: 'CAB-999' })])).toEqual(['CAB-1000', 'CAB-1001']);
  });

  it('trocar categoria: recodifica só se a etiqueta não foi impressa', () => {
    const todos = [eq({ codigo: 'SOM-004' })];
    const semEtiqueta = eq({ codigo: 'CAB-001' });
    expect(codigoAoMudarCategoria(semEtiqueta, cat('cat-som', 'SOM'), [...todos, semEtiqueta])).toBe('SOM-005');
    const impressa = eq({ codigo: 'CAB-002', etiqueta_impressa: true });
    expect(codigoAoMudarCategoria(impressa, cat('cat-som', 'SOM'), todos)).toBe('CAB-002');
    // Voltar para a mesma categoria não muda o código
    expect(codigoAoMudarCategoria(semEtiqueta, cat('cat-cab', 'CAB'), [semEtiqueta])).toBe('CAB-001');
  });
});

describe('validação', () => {
  it('exige nome, categoria e quantidade de 1 a 50', () => {
    expect(validarEquipamento({ nome: ' ', categoria_id: '' })).toHaveLength(2);
    expect(validarEquipamento({ nome: 'Cabo', categoria_id: 'c' }, 0)).toHaveLength(1);
    expect(validarEquipamento({ nome: 'Cabo', categoria_id: 'c' }, 51)).toHaveLength(1);
    expect(validarEquipamento({ nome: 'Cabo', categoria_id: 'c' }, 10)).toHaveLength(0);
  });
});

describe('lista', () => {
  const lista = [
    eq({ codigo: 'SOM-002', nome: 'Caixa ativa', local: 'Altar', categoria_id: 'cat-som' }),
    eq({ codigo: 'CAB-010', nome: 'Cabo XLR', local: 'Armário do som' }),
    eq({ codigo: 'CAB-002', nome: 'Extensão elétrica', local: 'altar' }),
    eq({ codigo: 'CAB-003', nome: 'Cabo P10', status: 'baixado' }),
    eq({ codigo: 'CAB-004', nome: 'Cabo apagado', status: 'excluido' }),
  ];

  it('ordena por código, sem excluídos e (por padrão) sem baixados', () => {
    expect(filtrarEquipamentos(lista, {}).map((e) => e.codigo)).toEqual(['CAB-002', 'CAB-010', 'SOM-002']);
    expect(filtrarEquipamentos(lista, { incluirBaixados: true }).map((e) => e.codigo)).toEqual(['CAB-002', 'CAB-003', 'CAB-010', 'SOM-002']);
  });

  it('busca sem acento e por várias palavras; filtra por categoria', () => {
    expect(filtrarEquipamentos(lista, { busca: 'eletrica' }).map((e) => e.codigo)).toEqual(['CAB-002']);
    expect(filtrarEquipamentos(lista, { busca: 'cab-01' }).map((e) => e.codigo)).toEqual(['CAB-010']);
    expect(filtrarEquipamentos(lista, { busca: 'altar' }).map((e) => e.codigo)).toEqual(['CAB-002', 'SOM-002']);
    expect(filtrarEquipamentos(lista, { busca: 'cabo armario' }).map((e) => e.codigo)).toEqual(['CAB-010']);
    expect(filtrarEquipamentos(lista, { categoria_id: 'cat-som' }).map((e) => e.codigo)).toEqual(['SOM-002']);
  });

  it('locais usados: junta maiúsculas/minúsculas e ordena pelos mais usados', () => {
    expect(locaisUsados(lista)).toEqual(['Altar', 'Armário do som']);
  });

  it('resumo conta só ativos (e os baixados à parte)', () => {
    const r = resumir([...lista, eq({ codigo: 'CAB-020', estado: 'ruim', etiqueta_impressa: true })]);
    expect(r).toMatchObject({ ativos: 4, semEtiqueta: 3, precisamAtencao: 1, baixados: 1 });
    expect(r.porCategoria).toEqual({ 'cat-som': 1, 'cat-cab': 3 });
  });
});

describe('códigos repetidos (dois celulares sem internet)', () => {
  it('renumera quem não tem etiqueta; mantém quem tem', () => {
    const a = eq({ codigo: 'CAB-005', criado_em: '2026-01-02T00:00:00Z' });
    const b = eq({ codigo: 'CAB-005', criado_em: '2026-01-01T00:00:00Z', etiqueta_impressa: true });
    const c = eq({ codigo: 'CAB-006', criado_em: '2026-01-03T00:00:00Z' });
    const r = resolverCodigosRepetidos([a, b, c]);
    expect(r.renumerar.map((e) => [e.id, e.codigo])).toEqual([[a.id, 'CAB-007']]);
    expect(r.conflitos).toEqual([]);
  });
  it('sem etiqueta: fica o mais antigo; dois impressos viram conflito', () => {
    const a = eq({ codigo: 'SOM-001', criado_em: '2026-01-02T00:00:00Z' });
    const b = eq({ codigo: 'SOM-001', criado_em: '2026-01-01T00:00:00Z' });
    expect(resolverCodigosRepetidos([a, b]).renumerar.map((e) => [e.id, e.codigo])).toEqual([[a.id, 'SOM-002']]);
    const p1 = eq({ codigo: 'MIC-001', etiqueta_impressa: true });
    const p2 = eq({ codigo: 'MIC-001', etiqueta_impressa: true });
    const r = resolverCodigosRepetidos([p1, p2, eq({ codigo: 'MIC-001', status: 'excluido' })]);
    expect(r.renumerar).toEqual([]);
    expect(r.conflitos).toHaveLength(1);
  });
});

describe('valor do bem', () => {
  it('lê o valor digitado de vários jeitos', () => {
    expect(lerReais('')).toBeNull();
    expect(lerReais('1.250,50')).toBe(1250.5);
    expect(lerReais('R$ 80')).toBe(80);
    expect(lerReais('1250.5')).toBe(1250.5);
    expect(lerReais('1.250')).toBe(1250);
    expect(lerReais('12,345')).toBeNaN();
    expect(lerReais('abc')).toBeNaN();
    expect(formatarReais(1250.5)).toBe('R$ 1.250,50');
  });
  it('soma no resumo só os ativos com valor', () => {
    const r = resumir([eq({ codigo: 'A-1', valor: 100 }), eq({ codigo: 'A-2', valor: null }), eq({ codigo: 'A-3', valor: 50, status: 'baixado' })]);
    expect([r.valorTotal, r.comValor, r.ativos]).toEqual([100, 1, 2]);
  });
});
