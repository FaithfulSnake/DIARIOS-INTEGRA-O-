/* =============================================================================
 * pdf.js — extração de texto de PDF no navegador (pdf.js da Mozilla)
 *
 * Modos:
 *   'colunas' (padrão): detecta as colunas de cada página e lê coluna por
 *                       coluna, de cima para baixo. É o equivalente, no
 *                       navegador, ao que as rotinas faziam com pdftotext —
 *                       sem embaralhar as duas colunas do DOE MA / DOM SLZ
 *                       nem as colunas do DOU.
 *   'bruto'           : ordem interna do arquivo (como pdftotext sem -layout).
 * ========================================================================== */

import * as pdfjsLib from '../../vendor/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdf.worker.min.mjs', import.meta.url).href;

/**
 * @param {ArrayBuffer|Uint8Array} data
 * @param {{modo?:'colunas'|'bruto', onProgress?:(n:number,total:number)=>void}} opt
 * @returns {Promise<string[]>} texto de cada página
 */
export async function extrairPaginasPdf(data, { modo = 'colunas', onProgress } = {}) {
  const tarefa = pdfjsLib.getDocument({
    data: data instanceof Uint8Array ? data : new Uint8Array(data),
    isEvalSupported: false,      // CSP das extensões (Manifest V3) não permite eval
    verbosity: 0,
    disableFontFace: true,
    useSystemFonts: false,
  });
  const pdf = await tarefa.promise;
  const paginas = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent({ includeMarkedContent: false });
    paginas.push(modo === 'bruto' ? textoBruto(tc.items) : textoColunas(tc.items, vp.width, vp.height));
    page.cleanup();
    onProgress?.(n, pdf.numPages);
  }
  await pdf.destroy();
  return paginas;
}

/** Lê um File/Blob (.pdf, .txt, .md) e devolve as páginas. */
export async function extrairPaginasArquivo(file, opt = {}) {
  const nome = (file.name || '').toLowerCase();
  if (nome.endsWith('.pdf') || file.type === 'application/pdf') {
    return extrairPaginasPdf(await file.arrayBuffer(), opt);
  }
  const texto = (await file.text()).replace(/\r\n?/g, '\n');
  return texto.includes('\f') ? texto.split('\f') : [texto];
}

/* ------------------------------------------------------------------ interno */

function itensDe(items) {
  const out = [];
  for (const it of items) {
    if (!it.str || !it.transform) continue;
    const [, b, , d, e, f] = it.transform;
    const h = Math.hypot(b, d) || it.height || 10;
    out.push({ s: it.str, x0: e, x1: e + (it.width || 0), y: f, h, eol: !!it.hasEOL });
  }
  return out;
}

export function textoBruto(items) {
  let out = '';
  let prev = null;
  for (const it of itensDe(items)) {
    if (prev && !prev.eol) {
      const mesmaLinha = Math.abs(it.y - prev.y) < 0.5 * Math.max(it.h, prev.h);
      if (!mesmaLinha) out += '\n';
      else if (it.x0 - prev.x1 > 0.12 * it.h && !out.endsWith(' ') && !it.s.startsWith(' ')) out += ' ';
    }
    out += it.s;
    if (it.eol) out += '\n';
    prev = it;
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
}

/** Separadores verticais (x) onde praticamente nenhum item de texto passa. */
export function detectarSeparadores(itens, largura) {
  const n = Math.ceil(largura) + 1;
  const bins = new Int32Array(n);
  let total = 0;
  for (const it of itens) {
    if (it.h > 18 || !it.s.trim()) continue; // títulos grandes e espaços não contam
    const a = Math.max(0, Math.floor(it.x0)), b = Math.min(n - 1, Math.ceil(it.x1));
    for (let x = a; x <= b; x++) bins[x]++;
    total++;
  }
  if (total < 25) return [];
  const limiar = Math.max(1, Math.round(total * 0.012));
  const seps = [];
  const ini = Math.floor(largura * 0.12), fim = Math.ceil(largura * 0.88);
  let x = ini;
  while (x < fim) {
    if (bins[x] <= limiar) {
      let y = x;
      while (y < fim && bins[y] <= limiar) y++;
      if (y - x >= 5) seps.push((x + y) / 2);
      x = y;
    } else x++;
  }
  const validos = seps.filter((sep) => {
    const esq = itens.filter((it) => it.s.trim() && it.x1 <= sep + 2).length;
    const dir = itens.filter((it) => it.s.trim() && it.x0 >= sep - 2).length;
    return esq >= total * 0.08 && dir >= total * 0.08;
  });
  // separadores muito próximos viram um só
  const unidos = [];
  for (const s of validos) {
    if (unidos.length && s - unidos[unidos.length - 1] < 24) unidos[unidos.length - 1] = (unidos[unidos.length - 1] + s) / 2;
    else unidos.push(s);
  }
  return unidos;
}

function agruparLinhas(itens) {
  const ordenados = [...itens].sort((a, b) => (b.y - a.y) || (a.x0 - b.x0));
  const linhas = [];
  for (const it of ordenados) {
    const l = linhas[linhas.length - 1];
    if (l && Math.abs(l.y - it.y) <= 0.45 * Math.max(l.h, it.h)) {
      l.itens.push(it);
      l.h = Math.max(l.h, it.h);
    } else {
      linhas.push({ y: it.y, h: it.h, itens: [it] });
    }
  }
  for (const l of linhas) {
    l.itens.sort((a, b) => a.x0 - b.x0);
    let s = '';
    let prev = null;
    for (const it of l.itens) {
      if (prev && it.x0 - prev.x1 > 0.12 * it.h && !s.endsWith(' ') && !it.s.startsWith(' ')) s += ' ';
      it.ini = s.length; // posição do item no texto da linha (para grifar)
      s += it.s;
      prev = it;
    }
    l.texto = s.replace(/\s+$/, '');
    l.x0 = l.itens[0].x0;
  }
  return linhas;
}

/**
 * Linhas da página na ordem de leitura (coluna por coluna), com a posição de
 * cada pedaço de texto — o mesmo texto que textoColunas devolve, linha a linha.
 * @returns {{linhas: object[], colunas: boolean}}
 */
export function linhasColunas(items, largura, altura) {
  const itens = itensDe(items).filter((it) => it.s.trim() !== '' || it.s === ' ');
  if (!itens.length) return { linhas: [], colunas: false };
  const seps = detectarSeparadores(itens, largura);
  if (!seps.length) return { linhas: agruparLinhas(itens), colunas: false };
  const colunaDe = (it) => {
    const cx = (it.x0 + it.x1) / 2;
    // item que atravessa um separador é de largura total (título, cabeçalho de página)
    if (it.s.trim().length > 2 && seps.some((s) => it.x0 < s - 4 && it.x1 > s + 4)) return -1;
    let c = 0;
    for (const s of seps) if (cx > s) c++;
    return c;
  };
  const porColuna = new Map();
  for (const it of itens) {
    const c = colunaDe(it);
    if (!porColuna.has(c)) porColuna.set(c, []);
    porColuna.get(c).push(it);
  }
  const largos = agruparLinhas(porColuna.get(-1) || []); // já em ordem de cima para baixo
  const colunas = [...porColuna.keys()].filter((c) => c >= 0).sort((a, b) => a - b).map((c) => agruparLinhas(porColuna.get(c)));
  // faixas: cada linha larga fecha uma faixa; dentro da faixa, lê coluna por coluna
  const saida = [];
  const limites = largos.map((l) => l.y);
  limites.push(-Infinity);
  let topo = Infinity;
  for (let k = 0; k < limites.length; k++) {
    const base = limites[k];
    for (const col of colunas) {
      for (const l of col) if (l.y < topo && l.y > base + 0.5 * l.h) saida.push(l);
      // linhas exatamente na altura do título largo ficam para a próxima faixa
    }
    if (k < largos.length) saida.push(largos[k]);
    topo = base + 0.5 * (largos[k]?.h ?? 0);
  }
  return { linhas: saida, colunas: true };
}

export function textoColunas(items, largura, altura) {
  const { linhas, colunas } = linhasColunas(items, largura, altura);
  const t = linhas.map((l) => l.texto).join('\n');
  return colunas ? t.replace(/\n{3,}/g, '\n\n').trim() : t.trim();
}

/* ----------------------------------------------------- caixas para grifar */

/** Caixa (em coordenadas do PDF) de cada linha da página, com os pedaços de texto. */
export function caixasDeLinhas(items, largura, altura) {
  return linhasColunas(items, largura, altura).linhas.filter((l) => l.texto.trim()).map((l) => {
    let yBot = Infinity, yTop = -Infinity, x0 = Infinity, x1 = -Infinity;
    for (const it of l.itens) {
      yBot = Math.min(yBot, it.y - 0.24 * it.h);
      yTop = Math.max(yTop, it.y + 0.86 * it.h);
      x0 = Math.min(x0, it.x0);
      x1 = Math.max(x1, it.x1);
    }
    return { texto: l.texto, x0, x1, yBot, yTop, itens: l.itens.map((it) => ({ ini: it.ini, n: it.s.length, s: it.s, x0: it.x0, x1: it.x1 })) };
  });
}

/** Abre o PDF para desenhar as páginas (tela de conferência). */
export async function abrirPdf(data) {
  return pdfjsLib.getDocument({
    data: data instanceof Uint8Array ? data : new Uint8Array(data),
    isEvalSupported: false,
    verbosity: 0,
    useSystemFonts: true,
  }).promise;
}

/** Caixas das linhas de uma página já aberta (pdf.js). */
export async function caixasDaPagina(page) {
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent({ includeMarkedContent: false });
  return caixasDeLinhas(tc.items, vp.width, vp.height);
}

/** Caixas das páginas de um PDF (para o PDF grifado). `paginas`: só estas (1, 2, …); as outras saem null. */
export async function caixasPdf(data, { paginas } = {}) {
  // cópia: o pdf.js pode "transferir" o buffer para o worker e deixá-lo vazio
  const fonte = data instanceof Uint8Array ? data : new Uint8Array(data);
  const bytes = new Uint8Array(fonte.length);
  bytes.set(fonte);
  const tarefa = pdfjsLib.getDocument({ data: bytes, isEvalSupported: false, verbosity: 0, disableFontFace: true, useSystemFonts: false });
  const pdf = await tarefa.promise;
  const out = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    if (paginas && !paginas.includes(n)) { out.push(null); continue; }
    const page = await pdf.getPage(n);
    out.push(await caixasDaPagina(page));
    page.cleanup();
  }
  await pdf.destroy();
  return out;
}
