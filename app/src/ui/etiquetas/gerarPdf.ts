// Gera o PDF das etiquetas (4 × 2 cm, 70 por folha A4) no próprio aparelho — funciona sem internet.
// As bibliotecas (jsPDF e QR code) só são carregadas quando o usuário gera o PDF, para o app abrir rápido.
import type { Equipamento } from '../../dominio/tipos';
import { ETIQUETA, FOLHA, linhasDoNome, posicaoEtiqueta, urlDoQr, type Ajuste } from '../../dominio/etiquetas';
import { APP } from '../../app.config';

/** Endereço do app publicado (vai no QR code). Fora do ar (ex.: no PC de testes) usa o endereço atual. */
export function enderecoDoApp(): string {
  return APP.enderecoPublico || new URL(import.meta.env.BASE_URL, location.origin).href;
}

export const enderecoProvisorio = () => !APP.enderecoPublico && /localhost|127\.0\.0\.1/.test(location.hostname);

async function carregarLogo(): Promise<string> {
  const resp = await fetch(`${import.meta.env.BASE_URL}logo.png`);
  const blob = await resp.blob();
  return new Promise((ok, erro) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result));
    leitor.onerror = erro;
    leitor.readAsDataURL(blob);
  });
}

const LOGO_PROPORCAO = 358 / 600; // altura / largura do logo.png

export async function gerarPdfEtiquetas(lista: Equipamento[], opcoes: { pular: number; ajuste: Ajuste }): Promise<Blob> {
  const [{ jsPDF }, QR, logo] = await Promise.all([import('jspdf'), import('qrcode'), carregarLogo()]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  doc.setProperties({ title: 'Etiquetas — Ministério Amigos em Cristo', creator: APP.nome });
  const base = enderecoDoApp();

  let paginaAtual = 0;
  lista.forEach((eq, i) => {
    const p = posicaoEtiqueta(i, opcoes.pular, opcoes.ajuste);
    while (p.pagina > paginaAtual) {
      doc.addPage('a4', 'portrait');
      paginaAtual++;
    }
    desenharEtiqueta(doc, QR, logo, eq, p.x, p.y, base);
  });

  return doc.output('blob');
}

type Doc = InstanceType<typeof import('jspdf').jsPDF>;
type ModQR = typeof import('qrcode');

function desenharEtiqueta(doc: Doc, QR: ModQR, logo: string, eq: Equipamento, x: number, y: number, base: string) {
  const { largura: L, altura: A } = ETIQUETA;

  // Linha de corte (cinza bem claro)
  doc.setDrawColor(190, 190, 190);
  doc.setLineWidth(0.1);
  doc.rect(x, y, L, A, 'S');

  // QR code (desenhado em vetor: nítido em qualquer impressora)
  const lado = 17;
  desenharQr(doc, QR, urlDoQr(base, eq.codigo), x + 1.5, y + (A - lado) / 2, lado);

  // Bloco da direita: logo, código e nome
  const esq = x + 20;
  const larg = L - 20 - 1.2;
  const logoAlt = 5.6;
  doc.addImage(logo, 'PNG', esq, y + 1.3, logoAlt / LOGO_PROPORCAO, logoAlt, 'logo', 'FAST');

  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');
  let tam = 12.5;
  doc.setFontSize(tam);
  while (doc.getTextWidth(eq.codigo) > larg && tam > 7) doc.setFontSize((tam -= 0.5));
  doc.text(eq.codigo, esq, y + 11.6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  const linhas = linhasDoNome(eq.nome, 2, (t) => doc.splitTextToSize(t, larg) as string[]);
  linhas.forEach((linha, n) => doc.text(linha, esq, y + 14.6 + n * 2.4));
}

/** Desenha o QR como retângulos (junta quadradinhos vizinhos da mesma linha para o PDF ficar leve). */
function desenharQr(doc: Doc, QR: ModQR, texto: string, x: number, y: number, lado: number) {
  const qr = QR.create(texto, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  const m = lado / n;
  doc.setFillColor(0, 0, 0);
  for (let linha = 0; linha < n; linha++) {
    let inicio = -1;
    for (let col = 0; col <= n; col++) {
      const escuro = col < n && qr.modules.get(linha, col);
      if (escuro && inicio < 0) inicio = col;
      if (!escuro && inicio >= 0) {
        // +0,02 mm evita "fios" brancos entre linhas em alguns leitores de PDF
        doc.rect(x + inicio * m, y + linha * m, (col - inicio) * m, m + 0.02, 'F');
        inicio = -1;
      }
    }
  }
}

/* ---------------- Enviar / baixar ---------------- */

export function podeCompartilhar(arquivo: File): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [arquivo] });
}

/** Abre o menu do aparelho (WhatsApp, e-mail, Drive…). Devolve false se o usuário cancelou. */
export async function compartilhar(arquivo: File): Promise<boolean> {
  try {
    await navigator.share({ files: [arquivo], title: 'Etiquetas — Amigos em Cristo', text: 'Etiquetas do patrimônio (imprimir em A4 adesivo, tamanho real / 100%).' });
    return true;
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return false;
    throw e;
  }
}

export function baixar(arquivo: File) {
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = arquivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export { FOLHA };
