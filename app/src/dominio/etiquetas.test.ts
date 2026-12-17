import { describe, expect, it } from 'vitest';
import {
  AJUSTE_MAX_X,
  AJUSTE_MAX_Y,
  COLUNAS,
  contarFolhas,
  ETIQUETA,
  FOLHA,
  LINHAS,
  linhasDoNome,
  MARGEM_MINIMA,
  MARGEM_X,
  MARGEM_Y,
  POR_FOLHA,
  posicaoEtiqueta,
  urlDoQr,
} from './etiquetas';

describe('folha de etiquetas', () => {
  it('A4 com 5 × 14 = 70 etiquetas de 4 × 2 cm, centralizadas', () => {
    expect([COLUNAS, LINHAS, POR_FOLHA]).toEqual([5, 14, 70]);
    expect(MARGEM_X).toBe(5);
    expect(MARGEM_Y).toBe(8.5);
  });

  it('posições: esquerda→direita, cima→baixo, nova folha a cada 70', () => {
    expect(posicaoEtiqueta(0)).toEqual({ pagina: 0, x: 5, y: 8.5 });
    expect(posicaoEtiqueta(4)).toEqual({ pagina: 0, x: 165, y: 8.5 });
    expect(posicaoEtiqueta(5)).toEqual({ pagina: 0, x: 5, y: 28.5 });
    expect(posicaoEtiqueta(69)).toEqual({ pagina: 0, x: 165, y: 268.5 });
    expect(posicaoEtiqueta(70)).toEqual({ pagina: 1, x: 5, y: 8.5 });
  });

  it('pular as primeiras etiquetas (folha já usada)', () => {
    expect(posicaoEtiqueta(0, 7)).toEqual({ pagina: 0, x: 85, y: 28.5 });
    expect(contarFolhas(70)).toBe(1);
    expect(contarFolhas(64, 7)).toBe(2);
    expect(contarFolhas(0)).toBe(0);
  });

  it('nenhuma etiqueta invade a margem mínima de 4 mm, mesmo com a calibração no máximo', () => {
    for (const ajuste of [
      { x: 99, y: 99 },
      { x: -99, y: -99 },
    ]) {
      const primeira = posicaoEtiqueta(0, 0, ajuste);
      const ultima = posicaoEtiqueta(69, 0, ajuste);
      expect(Math.min(primeira.x, primeira.y)).toBeGreaterThanOrEqual(MARGEM_MINIMA);
      expect(FOLHA.largura - (ultima.x + ETIQUETA.largura)).toBeGreaterThanOrEqual(MARGEM_MINIMA - 1e-9);
      expect(FOLHA.altura - (ultima.y + ETIQUETA.altura)).toBeGreaterThanOrEqual(MARGEM_MINIMA - 1e-9);
    }
    expect([AJUSTE_MAX_X, AJUSTE_MAX_Y]).toEqual([1, 4.5]);
  });

  it('endereço do QR code', () => {
    expect(urlDoQr('https://exemplo.github.io', 'CAB-003')).toBe('https://exemplo.github.io/lista.html?c=CAB-003');
    expect(urlDoQr('https://exemplo.github.io/', 'SOM-010')).toBe('https://exemplo.github.io/lista.html?c=SOM-010');
  });

  it('nome em até 2 linhas, com reticências', () => {
    // "Medidor" de teste: cabem 10 letras por linha
    const quebrar = (t: string) => t.match(/.{1,10}(\s|$)|.{1,10}/g)!.map((s) => s.trim());
    expect(linhasDoNome('Cabo XLR', 2, quebrar)).toEqual(['Cabo XLR']);
    const r = linhasDoNome('Caixa de som ativa com bluetooth', 2, quebrar);
    expect(r).toHaveLength(2);
    expect(r[1].endsWith('…')).toBe(true);
    expect(r[1].length).toBeLessThanOrEqual(10);
  });
});
