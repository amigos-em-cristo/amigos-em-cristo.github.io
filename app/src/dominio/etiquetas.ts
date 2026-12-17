// Regras da folha de etiquetas (funções puras, testadas em etiquetas.test.ts).
// Folha A4 adesiva INTEIRA, recortada à mão: grade de 5 × 14 etiquetas de 4 × 2 cm, centralizada,
// com margem mínima de 4 mm em cada lado (pedido do ministério).

export const FOLHA = { largura: 210, altura: 297 }; // mm (A4)
export const ETIQUETA = { largura: 40, altura: 20 }; // mm
export const MARGEM_MINIMA = 4; // mm
export const COLUNAS = Math.floor((FOLHA.largura - 2 * MARGEM_MINIMA) / ETIQUETA.largura); // 5
export const LINHAS = Math.floor((FOLHA.altura - 2 * MARGEM_MINIMA) / ETIQUETA.altura); // 14
export const POR_FOLHA = COLUNAS * LINHAS; // 70

/** Margens que centralizam a grade na folha: 5 mm nas laterais, 8,5 mm em cima e embaixo. */
export const MARGEM_X = (FOLHA.largura - COLUNAS * ETIQUETA.largura) / 2;
export const MARGEM_Y = (FOLHA.altura - LINHAS * ETIQUETA.altura) / 2;

/** Quanto a calibração pode deslocar a grade sem invadir a margem mínima de 4 mm. */
export const AJUSTE_MAX_X = MARGEM_X - MARGEM_MINIMA; // 1 mm
export const AJUSTE_MAX_Y = MARGEM_Y - MARGEM_MINIMA; // 4,5 mm

export interface Ajuste {
  x: number; // mm (positivo = para a direita)
  y: number; // mm (positivo = para baixo)
}

const limitar = (v: number, max: number) => Math.max(-max, Math.min(max, v));

export function limitarAjuste(a: Ajuste): Ajuste {
  return { x: limitar(a.x, AJUSTE_MAX_X), y: limitar(a.y, AJUSTE_MAX_Y) };
}

export interface Posicao {
  pagina: number; // 0 = primeira folha
  x: number; // canto superior esquerdo, em mm
  y: number;
}

/**
 * Posição da etiqueta número `indice` (0, 1, 2…) — da esquerda para a direita, de cima para baixo.
 * `pular` = quantas etiquetas já foram usadas na primeira folha (para reaproveitar folha recortada).
 */
export function posicaoEtiqueta(indice: number, pular = 0, ajuste: Ajuste = { x: 0, y: 0 }): Posicao {
  const a = limitarAjuste(ajuste);
  const n = indice + pular;
  const pagina = Math.floor(n / POR_FOLHA);
  const naFolha = n % POR_FOLHA;
  const linha = Math.floor(naFolha / COLUNAS);
  const coluna = naFolha % COLUNAS;
  return {
    pagina,
    x: MARGEM_X + a.x + coluna * ETIQUETA.largura,
    y: MARGEM_Y + a.y + linha * ETIQUETA.altura,
  };
}

export function contarFolhas(quantidade: number, pular = 0): number {
  return quantidade <= 0 ? 0 : Math.ceil((quantidade + pular) / POR_FOLHA);
}

/**
 * Endereço que vai no QR code: a página pública do inventário, já apontando o equipamento.
 * `base` = endereço do app publicado (ex.: "https://amigos-em-cristo.github.io/").
 */
export function urlDoQr(base: string, codigo: string): string {
  const raiz = base.endsWith('/') ? base : base + '/';
  return `${raiz}lista.html?c=${encodeURIComponent(codigo)}`;
}

/** Corta o nome em até `maxLinhas` linhas (com "…" se sobrar texto). `quebrar` mede o texto (jsPDF). */
export function linhasDoNome(nome: string, maxLinhas: number, quebrar: (t: string) => string[]): string[] {
  const linhas = quebrar(nome.trim());
  if (linhas.length <= maxLinhas) return linhas;
  const cortadas = linhas.slice(0, maxLinhas);
  let ultima = cortadas[maxLinhas - 1];
  // Encurta a última linha até caber o "…"
  while (ultima.length > 1 && quebrar(ultima + '…').length > 1) ultima = ultima.slice(0, -1);
  cortadas[maxLinhas - 1] = ultima.trimEnd() + '…';
  return cortadas;
}

/** Nome do arquivo: "etiquetas-2026-12-17.pdf". */
export function nomeArquivo(agora = new Date()): string {
  const d = agora.toLocaleDateString('sv-SE'); // AAAA-MM-DD no fuso do aparelho
  return `etiquetas-amigos-em-cristo-${d}.pdf`;
}
