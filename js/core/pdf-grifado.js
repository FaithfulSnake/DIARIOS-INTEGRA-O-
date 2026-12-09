/* =============================================================================
 * pdf-grifado.js — o PDF "GRIFADO" que vai anexo ao e-mail
 *
 * Copia do diário só as páginas das publicações usadas e desenha por cima:
 *   amarelo  → o que foi encontrado (nome, município, processo) e as linhas-chave
 *              (título, decisório, cabeçalho da pauta) — como o escritório grifa
 *   vermelho → colchete na margem marcando onde a publicação começa e termina
 * O texto original do PDF continua selecionável (nada é rasterizado).
 * ========================================================================== */

import { PDFDocument, rgb, BlendMode } from '../../vendor/pdf-lib.min.mjs';
import { caixasPdf } from './pdf.js';
import { casarCaixas, marcasDaProva, geometriaNaPagina, paginasDaProva } from './grifos.js';

const AMARELO = rgb(1, 0.9, 0.05);
const VERMELHO = rgb(0.82, 0.1, 0.12);

const bytesDe = async (a) => (a instanceof Uint8Array ? a : a instanceof ArrayBuffer ? new Uint8Array(a) : new Uint8Array(await a.arrayBuffer()));

/**
 * @param {{arquivos: Array<Uint8Array|Blob|File>, doc: object, provas: object[], colchete?: boolean}} op
 *   arquivos: os PDFs da edição, na ordem em que viraram o documento (doc)
 * @returns {Promise<Uint8Array>} o PDF grifado
 */
export async function gerarPdfGrifado({ arquivos, doc, provas, colchete = true }) {
  if (!provas?.length) throw new Error('Nada marcado para grifar.');
  const fontes = [];
  let inicio = 0;
  for (const a of arquivos) {
    const bytes = await bytesDe(a);
    const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    fontes.push({ bytes, pdf, inicio, total: pdf.getPageCount() });
    inicio += pdf.getPageCount();
  }
  if (inicio !== doc.paginas.length) throw new Error('As páginas do PDF não batem com o texto lido — não dá para grifar este arquivo.');
  const fonteDa = (p) => fontes.find((f) => p > f.inicio && p <= f.inicio + f.total);

  const marcas = new Map(provas.map((pv) => [pv, marcasDaProva(doc, pv)]));
  const paginas = [...new Set(provas.flatMap((pv) => paginasDaProva(doc, pv)))].sort((a, b) => a - b);

  // caixas só das páginas necessárias, arquivo por arquivo
  const caixas = new Map();
  for (const f of fontes) {
    const locais = paginas.filter((p) => fonteDa(p) === f).map((p) => p - f.inicio);
    if (!locais.length) continue;
    const cx = await caixasPdf(f.bytes, { paginas: locais });
    for (const n of locais) caixas.set(f.inicio + n, cx[n - 1]);
  }

  const saida = await PDFDocument.create();
  saida.setTitle(`${doc.nome || 'Diário'} — grifado`);
  saida.setProducer('Grifo');
  for (const p of paginas) {
    const f = fonteDa(p);
    const [pg] = await saida.copyPages(f.pdf, [p - f.inicio - 1]);
    saida.addPage(pg);
    const mapa = casarCaixas(doc, p, caixas.get(p));
    const caixaDe = (i) => mapa.get(i);
    for (const pv of provas) {
      const g = geometriaNaPagina(doc, pv, marcas.get(pv), p, caixaDe);
      for (const r of g.realces) {
        pg.drawRectangle({ x: r.x0 - 0.8, y: r.y0, width: r.x1 - r.x0 + 1.6, height: r.y1 - r.y0, color: AMARELO, opacity: 0.45, blendMode: BlendMode.Multiply });
      }
      if (!colchete) continue;
      for (const b of g.blocos) {
        const x = Math.max(3, b.x0 - 6);
        const op = { thickness: 1.6, color: VERMELHO, opacity: 0.9 };
        pg.drawLine({ start: { x, y: b.y0 }, end: { x, y: b.y1 }, ...op });
        pg.drawLine({ start: { x, y: b.y1 }, end: { x: x + 4, y: b.y1 }, ...op });
        pg.drawLine({ start: { x, y: b.y0 }, end: { x: x + 4, y: b.y0 }, ...op });
      }
    }
  }
  return saida.save();
}
