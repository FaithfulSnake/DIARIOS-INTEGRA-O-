/* =============================================================================
 * docx-tcema.js — documentos .docx do TCE/MA (Adriana Matos Advocacia)
 *
 *   gerarRelatorioDiario(dados, imagens)        → RELATÓRIO DIÁRIO – TCE/MA
 *   gerarInformativoPauta(dados, imagens)       → INFORMATIVO DE PAUTA
 *   gerarInformativoIndividual(dados, imagens)  → informativo de 1 página ao gestor
 *
 * Formatação medida no modelo do escritório (references/formatacao.md):
 *   Garamond 12, A4, margem superior 3420 dxa (texto abaixo do timbrado),
 *   justificado, entrelinha 276, vermelho C00000, data em itálico vermelho 11pt,
 *   OBS. e (ex-gestor) em negrito+itálico+vermelho no fim da Situação,
 *   Jurisprudências com título negrito+itálico+vermelho e itens em itálico.
 *
 * Funciona no navegador (extensão / tela do Termux) e em Node (linha de comando).
 * `imagens` = { adriana, bfb, adrianaLogo, regua, footer } como Uint8Array.
 * ========================================================================== */

import {
  Document, Packer, Paragraph, TextRun, Header, Footer, ImageRun,
  AlignmentType, HorizontalPositionRelativeFrom, VerticalPositionRelativeFrom,
  LevelFormat, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle, VerticalAlign,
} from '../../vendor/docx.mjs';

export const F = 'Garamond';
export const SZ = 24;
export const RED = 'C00000';

export const ARQUIVOS_IMAGENS = {
  adriana: 'assets/timbrados/timbrado_adriana_pagina.png',
  bfb: 'assets/timbrados/bfb_logo.png',
  adrianaLogo: 'assets/timbrados/adriana_logo.png',
  regua: 'assets/timbrados/regua_dourada.png',
  footer: 'assets/timbrados/footer.png',
};

const t = (text, opt = {}) => new TextRun(Object.assign({ text, font: F, size: SZ }, opt));
const p = (children, opt = {}) => new Paragraph(Object.assign({ children, spacing: { after: 80, line: 276 } }, opt));
const bullet = (children) => new Paragraph({ children, numbering: { reference: 'dot', level: 0 }, spacing: { after: 40, line: 276 } });
const num = (children) => new Paragraph({ children, numbering: { reference: 'arabic', level: 0 }, spacing: { after: 140, line: 276 } });

/** "texto **negrito** texto" → TextRuns. */
export function runsMarcados(texto, base = {}) {
  const out = [];
  const partes = String(texto ?? '').split(/(\*\*[^*]+\*\*)/g);
  for (const parte of partes) {
    if (!parte) continue;
    if (parte.startsWith('**') && parte.endsWith('**')) out.push(t(parte.slice(2, -2), { ...base, bold: true }));
    else out.push(t(parte, base));
  }
  return out;
}

const VERMELHO = { italics: true, bold: true, color: RED };

/** Fecha o texto de OBS. no padrão "(OBS.: ...)". */
export function formatarObs(obs) {
  let o = String(obs ?? '').trim();
  if (!o) return '';
  o = o.replace(/^\(?\s*OBS\.?\s*:?\s*/i, '').replace(/\)\s*$/, '').trim();
  if (!/[.!?]$/.test(o)) o += '.';
  return `(OBS.: ${o})`;
}

function timbradoAdriana(imagens) {
  const header = new Header({
    children: [new Paragraph({
      children: imagens?.adriana ? [new ImageRun({
        type: 'png', data: imagens.adriana,
        transformation: { width: 794, height: 1123 },
        floating: {
          horizontalPosition: { relativeFrom: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
          verticalPosition: { relativeFrom: VerticalPositionRelativeFrom.PAGE, offset: 0 },
          behindDocument: true,
        },
      })] : [],
    })],
  });
  return { header, footer: new Footer({ children: [new Paragraph({ children: [] })] }) };
}

const NUMERACAO = {
  config: [
    { reference: 'dot', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 500, hanging: 260 } }, run: { font: F, size: SZ } } }] },
    { reference: 'arabic', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 500, hanging: 360 } }, run: { font: F, size: SZ } } }] },
  ],
};

function documentoAdriana(body, imagens) {
  const { header, footer } = timbradoAdriana(imagens);
  return new Document({
    creator: 'Diários Oficiais',
    numbering: NUMERACAO,
    styles: { default: { document: { run: { font: F, size: SZ }, paragraph: { alignment: AlignmentType.JUSTIFIED } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 3420, bottom: 2240, left: 1700, right: 1700, header: 0, footer: 0 } } },
      headers: { default: header }, footers: { default: footer }, children: body,
    }],
  });
}

function assinatura(escritorio) {
  return [
    p([t(escritorio?.nome || 'ADRIANA MATOS ADVOCACIA', { bold: true })], { alignment: AlignmentType.CENTER, spacing: { before: 320, after: 0 } }),
    p([t(escritorio?.subtitulo || 'Especializado em Direito Público e Defesa de Gestores', { bold: true })], { alignment: AlignmentType.CENTER }),
  ];
}

/** Entrada de município: só Processo nº / Natureza / Responsável / Situação. */
function entrada(n, e) {
  const cab = [t(`${n}. ${e.titulo || ''}`, { bold: true })];
  if (e.marcador) cab.push(t('  ' + e.marcador, VERMELHO));
  const situacao = runsMarcados(e.situacao || '');
  const obs = formatarObs(e.obs);
  if (obs) { situacao.push(t(' ')); situacao.push(t(obs, VERMELHO)); }
  if (e.exGestor) { situacao.push(t(' ')); situacao.push(t('(ex-gestor)', VERMELHO)); }
  return [
    p(cab, { spacing: { before: 160, after: 60 } }),
    bullet([t('Processo nº: ', { bold: true }), t(e.processo || '')]),
    bullet([t('Natureza: ', { bold: true }), ...runsMarcados(e.natureza || '')]),
    bullet([t('Responsável: ', { bold: true }), ...runsMarcados(e.responsavel || '')]),
    bullet([t('Situação: ', { bold: true }), ...situacao]),
  ];
}

/**
 * dados = { data:'DD/MM/AAAA', retificacao?:string, entradas:[{titulo,marcador,processo,natureza,responsavel,situacao,obs,exGestor}],
 *           jurisprudencias:[{processo, tese, decisorio}], escritorio }
 */
export function documentoRelatorioDiario(dados, imagens) {
  const body = [];
  body.push(p([t('RELATÓRIO DIÁRIO – TCE/MA', { bold: true })], { alignment: AlignmentType.LEFT, spacing: { after: 20 } }));
  body.push(p([t(`Data da edição: ${dados.data || ''}`, { italics: true, size: 22, color: RED })], { alignment: AlignmentType.LEFT, spacing: { after: 160 } }));
  if (dados.retificacao && dados.retificacao.trim()) body.push(p([t(formatarObs(dados.retificacao), VERMELHO)], { spacing: { after: 160 } }));
  (dados.entradas || []).forEach((e, i) => body.push(...entrada(i + 1, e)));
  const jur = (dados.jurisprudencias || []).filter((j) => (j.tese || '').trim());
  if (jur.length) {
    body.push(p([t('Jurisprudências', { bold: true, italics: true, color: RED })], { spacing: { before: 280, after: 80 } }));
    for (const j of jur) {
      let tese = j.tese.trim().replace(/^[-–\s]+/, '');
      if (j.decisorio && !tese.includes(j.decisorio)) tese = tese.replace(/\.?\s*$/, '') + ` (${j.decisorio}).`;
      body.push(num([t(`Proc. ${j.processo} - TCE/MA`, { bold: true, italics: true }), t(' - ' + tese, { italics: true })]));
    }
  }
  body.push(...assinatura(dados.escritorio));
  return documentoAdriana(body, imagens);
}

/**
 * dados = { numero, tipo:'ORDINÁRIA', orgao:'PLENO', data:'DD/MM/AAAA', comObjeto:true,
 *           processos:[{titulo, processo, natureza, exercicio, responsavel, relator, objeto, obs, marcador}], escritorio }
 */
export function documentoInformativoPauta(dados, imagens) {
  const body = [];
  const tipo = (dados.tipo || 'ORDINÁRIA').toUpperCase();
  const orgao = (dados.orgao || 'PLENO').toUpperCase();
  const artigo = /C[ÂA]MARA/.test(orgao) ? 'DA' : 'DO';
  body.push(p([t(`INFORMATIVO TCE/MA - PAUTA DA ${dados.numero || 'N'}ª SESSÃO ${tipo} ${artigo} ${orgao}`, { bold: true })], { alignment: AlignmentType.LEFT, spacing: { after: 20 } }));
  body.push(p([t('Tribunal de Contas do Estado do Maranhão.', { italics: true })], { alignment: AlignmentType.LEFT, spacing: { after: 20 } }));
  body.push(p([t(`Data: ${dados.data || ''}.`, { italics: true, size: 22, color: RED })], { alignment: AlignmentType.LEFT, spacing: { after: 160 } }));
  (dados.processos || []).forEach((e, i) => {
    const cab = [t(`${i + 1}. ${e.titulo || ''}`, { bold: true })];
    if (e.marcador) cab.push(t('  ' + e.marcador, VERMELHO));
    body.push(p(cab, { spacing: { before: 160, after: 60 } }));
    body.push(bullet([t('Processo nº: ', { bold: true }), t(e.processo || '')]));
    body.push(bullet([t('Natureza: ', { bold: true }), ...runsMarcados(e.natureza || '')]));
    body.push(bullet([t('Exercício: ', { bold: true }), t(e.exercicio || '')]));
    body.push(bullet([t('Responsável: ', { bold: true }), ...runsMarcados(e.responsavel || '')]));
    body.push(bullet([t('Relator: ', { bold: true }), t(e.relator || '')]));
    if (dados.comObjeto !== false) {
      const obj = runsMarcados(e.objeto || '');
      const obs = formatarObs(e.obs);
      if (obs) { obj.push(t(' ')); obj.push(t(obs, VERMELHO)); }
      body.push(bullet([t('Objeto: ', { bold: true }), ...obj]));
    } else if (formatarObs(e.obs)) {
      body.push(p([t(formatarObs(e.obs), VERMELHO)], { indent: { left: 500 } }));
    }
  });
  body.push(...assinatura(dados.escritorio));
  return documentoAdriana(body, imagens);
}

/* ----------------------------------------------- informativo individual */

const NAVY = '1F3864', GOLD = 'B8860B', AZUL = 'E8EDF5', BRANCO = 'FFFFFF', CREME = 'F2E4C4';

/** Porte fiel do informativos/build_informativo.js da skill (mesmo JSON de entrada). */
export function documentoInformativoIndividual(D, imagens) {
  const DUPLO = D.timbrado === 'duplo';
  const MT = DUPLO ? 1660 : 2450, MB = DUPLO ? 1420 : 2150, ML = 1021, MR = 1021;
  const LARG = 11906 - ML - MR;
  const tt = (text, o = {}) => new TextRun(Object.assign({ text, font: F }, o));
  const par = (c, o = {}) => new Paragraph(Object.assign({ children: c, spacing: { after: 30, line: 238 } }, o));
  const vazio = (n) => new Paragraph({ children: [], spacing: { after: n, line: 120 } });
  const NB = { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE },
    right: { style: BorderStyle.NONE }, insideHorizontal: { style: BorderStyle.NONE }, insideVertical: { style: BorderStyle.NONE } };
  const cel = (ch, { fill = BRANCO, w, pad = 110, va = VerticalAlign.TOP } = {}) => new TableCell({
    width: { size: w, type: WidthType.DXA }, verticalAlign: va, shading: { type: ShadingType.CLEAR, fill },
    margins: { top: pad, bottom: pad, left: pad, right: pad }, children: ch });
  const tab = (rows, cols) => new Table({ columnWidths: cols, width: { size: LARG, type: WidthType.DXA }, borders: NB, rows });
  const H = (txt) => par([tt(txt, { bold: true, size: 25, color: NAVY })], { spacing: { before: 58, after: 36 } });

  const body = [];
  body.push(tab([new TableRow({ children: [cel([
    par([tt(D.titulo || '', { bold: true, size: 34, color: BRANCO })], { alignment: AlignmentType.LEFT, spacing: { after: 40 } }),
    par([tt(D.municipio || '', { bold: true, size: 22, color: BRANCO }), tt('   •   ', { size: 22, color: CREME }), tt(D.gestor || '', { size: 22, color: BRANCO })], { alignment: AlignmentType.LEFT, spacing: { after: 30 } }),
    par([tt(D.fonte || '', { bold: true, size: 20, color: CREME })], { alignment: AlignmentType.LEFT, spacing: { after: 0 } }),
  ], { fill: NAVY, w: LARG, pad: 88 })] })], [LARG]));

  body.push(vazio(20));
  const trata = (D.trata || []).map((pp) => par((pp || []).map((s) => tt(s[0], { size: 23, bold: !!s[1] })), { spacing: { after: 0 } }));
  body.push(tab([new TableRow({ children: [cel(
    [par([tt(D.perg1 || 'DO QUE SE TRATA?', { bold: true, size: 24, color: NAVY })], { spacing: { after: 60 } })].concat(trata),
    { fill: AZUL, w: LARG, pad: 92 })] })], [LARG]));

  if (D.num) {
    body.push(vazio(26));
    body.push(H(D.perg2 || ''));
    body.push(tab([new TableRow({ children: [
      cel([par([tt(D.num, { bold: true, size: 48, color: BRANCO })], { alignment: AlignmentType.CENTER, spacing: { after: 0 } })], { fill: NAVY, w: 2600, pad: 85, va: VerticalAlign.CENTER }),
      cel([par([tt(D.numL2 || '', { bold: true, size: 23, color: BRANCO })], { alignment: AlignmentType.LEFT, spacing: { after: 30 } }),
        par([tt(D.numL3 || '', { italics: true, size: 22, color: CREME })], { alignment: AlignmentType.LEFT, spacing: { after: 0 } })], { fill: NAVY, w: LARG - 2600, pad: 85, va: VerticalAlign.CENTER }),
    ] })], [2600, LARG - 2600]));
  }

  if ((D.patamares || []).length) {
    body.push(vazio(20));
    const n = D.patamares.length;
    const base = Math.floor(LARG / n);
    const cols = D.patamares.map((_, i) => (i === n - 1 ? LARG - base * (n - 1) : base));
    body.push(tab([new TableRow({ children: D.patamares.map((pt, i) => cel([
      par([tt(pt.pct || '', { bold: true, size: 32, color: pt.aqui ? BRANCO : NAVY })], { alignment: AlignmentType.CENTER, spacing: { after: 20 } }),
      par([tt(pt.nome || '', { bold: true, size: 22, color: pt.aqui ? BRANCO : NAVY })], { alignment: AlignmentType.CENTER, spacing: { after: 40 } }),
      par([tt(pt.txt || '', { size: 22, color: pt.aqui ? 'FBF3E0' : '1A1A1A' })], { alignment: AlignmentType.CENTER, spacing: { after: 0 } }),
    ], { fill: pt.aqui ? GOLD : AZUL, w: cols[i], pad: 72 })) })], cols));
  }

  if ((D.acoes || []).length) {
    body.push(vazio(26));
    body.push(H(D.perg4 || 'O QUE PRECISA SER FEITO?'));
    body.push(tab([new TableRow({ children: [cel(
      D.acoes.map((a, i) => par([
        tt(String(i + 1) + '.  ', { bold: true, size: 24, color: GOLD }),
        tt((a.tit || '') + ' — ', { bold: true, size: 23, color: NAVY }),
        tt(a.txt || '', { size: 23 }),
      ], { alignment: AlignmentType.LEFT, spacing: { after: i === D.acoes.length - 1 ? 0 : 55 } })),
      { fill: AZUL, w: LARG, pad: 108 })] })], [LARG]));
  }

  if ((D.consequencias || []).length) {
    body.push(vazio(26));
    body.push(H(D.perg5 || 'O QUE ACONTECE SE NADA FOR FEITO?'));
    const cc = [620, LARG - 620];
    body.push(tab(D.consequencias.map((c) => new TableRow({ children: [
      cel([par([tt('!', { bold: true, size: 26, color: BRANCO })], { alignment: AlignmentType.CENTER, spacing: { after: 0 } })], { fill: GOLD, w: cc[0], pad: 42, va: VerticalAlign.CENTER }),
      cel([par([tt(c.tit || '', { bold: true, size: 22, color: NAVY })], { spacing: { after: 20 } }), par([tt(c.txt || '', { size: 22 })], { spacing: { after: 0 } })], { fill: BRANCO, w: cc[1], pad: 52, va: VerticalAlign.CENTER }),
    ] })), cc));
  }

  if (D.rodape) body.push(par([tt(D.rodape, { italics: true, size: 20, color: '4A4A4A' })], { alignment: AlignmentType.CENTER, spacing: { before: 60, after: 0 } }));

  const flut = (data, w, h, x, y) => new ImageRun({ type: 'png', data, transformation: { width: w, height: h },
    floating: { horizontalPosition: { relativeFrom: HorizontalPositionRelativeFrom.PAGE, offset: x },
      verticalPosition: { relativeFrom: VerticalPositionRelativeFrom.PAGE, offset: y }, behindDocument: true } });
  const EMU = (mm) => Math.round(mm * 36000);
  let cab, rod;
  if (DUPLO) {
    cab = new Header({ children: [new Paragraph({ children: [
      imagens?.bfb && flut(imagens.bfb, 120, 72, EMU(14), EMU(6)),
      imagens?.adrianaLogo && flut(imagens.adrianaLogo, 108, 54, EMU(157), EMU(11)),
      imagens?.regua && flut(imagens.regua, 740, 3, EMU(11), EMU(27)),
    ].filter(Boolean) })] });
    rod = new Footer({ children: [new Paragraph({ children: imagens?.footer ? [flut(imagens.footer, 794, 99, 0, EMU(272))] : [] })] });
  } else {
    ({ header: cab, footer: rod } = timbradoAdriana(imagens));
  }
  return new Document({
    creator: 'Diários Oficiais',
    styles: { default: { document: { run: { font: F, size: 21 }, paragraph: { alignment: AlignmentType.JUSTIFIED } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: MT, bottom: MB, left: ML, right: MR, header: 0, footer: 0 } } },
      headers: { default: cab }, footers: { default: rod }, children: body }],
  });
}

/* ---------------------------------------------------------- empacotamento */

/** Blob no navegador, Uint8Array em Node. */
export async function empacotar(doc) {
  if (typeof window !== 'undefined' && typeof Blob !== 'undefined' && Packer.toBlob) return Packer.toBlob(doc);
  return new Uint8Array(await Packer.toBuffer(doc));
}

export async function gerarRelatorioDiario(dados, imagens) { return empacotar(documentoRelatorioDiario(dados, imagens)); }
export async function gerarInformativoPauta(dados, imagens) { return empacotar(documentoInformativoPauta(dados, imagens)); }
export async function gerarInformativoIndividual(dados, imagens) { return empacotar(documentoInformativoIndividual(dados, imagens)); }

/** Carrega as imagens do timbrado (navegador: fetch relativo à raiz do app). */
export async function carregarImagensNavegador(base = '') {
  const out = {};
  await Promise.all(Object.entries(ARQUIVOS_IMAGENS).map(async ([k, cam]) => {
    try { const r = await fetch(base + cam); if (r.ok) out[k] = new Uint8Array(await r.arrayBuffer()); } catch { /* sem timbrado */ }
  }));
  return out;
}
