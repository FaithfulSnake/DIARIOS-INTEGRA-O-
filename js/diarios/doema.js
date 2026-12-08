/* =============================================================================
 * doema.js — Diário Oficial do Estado do Maranhão → e-mail diário do Fanjas
 *
 * Alvos: pauta de julgamento do TARF (transcrição integral), clientes como
 * recorrentes (urgência), termos fiscais e atos do Executivo com repercussão
 * tributária (título + ementa), inclusive fora do caderno da SEFAZ.
 * ========================================================================== */

import { norm, buscarLinhas, buscarAchatado, executarBusca, colapsar } from '../core/texto.js';
import { detectarData, formatar, lerDataExtenso } from '../core/datas.js';
import { preencher, varsData, tirarLixo, juntarBloco } from './comum.js';

const LIXO_DOE = [
  /^D\.?\s*O\.?\s*(PODER EXECUTIVO|EXECUTIVO)/i,
  /^(SEGUNDA|TER[ÇC]A|QUARTA|QUINTA|SEXTA|S[ÁA]BADO|DOMINGO)\s*-?\s*FEIRA.*\d{4}\s*$/i,
  /^DI[ÁA]RIO OFICIAL\b/i,
  /^ANO\s+[CLXVI]+\s+N[º°.]/i,
];
const RE_PAUTA_TARF = /PAUTA\s+DE\s+JULGAMENTO\s+N[º°.]*\s*(\d+\s*\/\s*\d{4})\s*[-–]?\s*TARF/iu;
const RE_FIM_PAUTA = /^(S[ÃA]O LU[ÍI]S\s*[,(]|PRESIDENTE\b|SECRET[ÁA]RI[OA]\b|PORTARIA\b|DECRETO\b|LEI\b|EDITAL\b|RESOLU[ÇC][ÃA]O\b|EXTRATO\b|ATO\b|TERMO\b|AVISO\b|CONVOCA[ÇC][ÃA]O\b|INSTRU[ÇC][ÃA]O\b|GOVERNADORIA\b|CASA CIVIL\b|SECRETARIA DE ESTADO\b)/i;

/** Extrai as pautas do TARF: cabeçalho, itens e texto integral para transcrição. */
export function extrairPautasTarf(doc) {
  const pautas = [];
  const linhas = doc.linhas;
  for (let i = 0; i < linhas.length; i++) {
    const m = RE_PAUTA_TARF.exec(linhas[i].texto);
    if (!m) continue;
    // fim: primeira linha, depois de ao menos um item, que abre outro ato
    let fim = Math.min(linhas.length, i + 400);
    let viuItem = false;
    for (let j = i + 1; j < fim; j++) {
      const t = linhas[j].texto.trim();
      if (/^(Recorrente|Procedência|Procedencia)\s*:/i.test(t)) viuItem = true;
      if (viuItem && RE_FIM_PAUTA.test(t) && !/^(Recorrente|Recorrida|Processo|Auto|Inscri|Proced|RELATOR|Recurso)/i.test(t)) { fim = j; break; }
      if (RE_PAUTA_TARF.test(t) && j > i) { fim = j; break; }
    }
    const brutas = linhas.slice(i, fim).map((l) => l.texto);
    const limpas = tirarLixo(brutas, LIXO_DOE);
    const texto = juntarBloco(limpas);
    const cab = colapsar(limpas.slice(0, 12).join(' '));
    const camara = /(PRIMEIRA|SEGUNDA|TERCEIRA|1[ªA]|2[ªA])\s+C[ÂA]MARA JULGADORA/iu.exec(cab);
    const dataSessao = /realizar-se\s+(?:no|em|no dia)?\s*(\d{1,2}\s+de\s+\p{L}+)/iu.exec(cab);
    const hora = /[àa]s\s*(\d{1,2}[:h]\d{0,2}\s*h?)/iu.exec(cab);
    const itens = [];
    const partes = texto.split(/(?=^\s*RELATOR\s*:)/im).slice(1);
    for (const parte of partes) {
      const g = (re) => { const x = re.exec(parte); return x ? colapsar(x[1]) : ''; };
      const recorrentes = [...parte.matchAll(/Recorrente\s*:\s*(.+)/gi)].map((x) => colapsar(x[1]));
      itens.push({
        relator: g(/RELATOR\s*:\s*(.+)/i),
        recurso: g(/(Recurso\s+(?:de\s+Of[íi]cio\s+e\s+Volunt[áa]rio|Volunt[áa]rio|de\s+Of[íi]cio))/iu),
        processos: [...parte.matchAll(/Processo\s+n[º°.]*\s*([\d.\-/]+)/gi)].map((x) => x[1]),
        autos: [...parte.matchAll(/Auto\s+de\s+Infra[çc][ãa]o\s+n[º°.]*\s*([\d.\-/]+)/giu)].map((x) => x[1]),
        recorrente: recorrentes.join(' / '),
        recorrida: g(/Recorrida\s*:\s*(.+)/i),
        inscricao: g(/Inscri[çc][ãa]o\s+Estadual\s*:\s*(.+)/iu),
        procedencia: g(/Proced[êe]ncia\s*:\s*(.+)/iu),
      });
    }
    pautas.push({ numero: m[1].replace(/\s+/g, ''), p: linhas[i].p, linha: i, camara: camara ? colapsar(camara[0]).toUpperCase() : '', dataSessao: dataSessao ? dataSessao[1] : '', hora: hora ? hora[1] : '', itens, texto });
    i = fim - 1;
  }
  return pautas;
}

/** Atos normativos do Executivo: título + ementa (parágrafo seguinte). */
export function extrairAtos(doc, cfg) {
  const atos = [];
  const res = (cfg.atos || []).map((a) => ({ rotulo: a.rotulo, re: new RegExp(a.regex, 'iu') }));
  const vistos = new Set();
  for (let i = 0; i < doc.linhas.length; i++) {
    const t = doc.linhas[i].texto.trim();
    const a = res.find((x) => x.re.test(t));
    if (!a) continue;
    const titulo = colapsar(t);
    if (vistos.has(norm(titulo))) continue;
    vistos.add(norm(titulo));
    // ementa: linhas seguintes até linha em branco, "O GOVERNADOR", "Art. 1" ou outro título
    const ementa = [];
    for (let j = i + 1; j < Math.min(doc.linhas.length, i + 14); j++) {
      const s = doc.linhas[j].texto.trim();
      if (!s && ementa.length) break;
      if (!s) continue;
      if (/^(O GOVERNADOR|A GOVERNADORA|O SECRET[ÁA]RIO|Art\.?\s*1|CAP[ÍI]TULO|T[ÍI]TULO)/iu.test(s)) break;
      if (res.some((x) => x.re.test(s))) break;
      ementa.push(s);
    }
    atos.push({ rotulo: a.rotulo, titulo, ementa: colapsar(ementa.join(' ')), p: doc.linhas[i].p, i, incluir: false, citado: /em conformidade com|nos termos d[ao]|de acordo com/i.test(doc.linhas[i - 1]?.texto || '') });
  }
  return atos;
}

export function analisarDoema(doc, cfg, opt = {}) {
  const cabeca = doc.paginas.slice(0, 2).join('\n');
  const data = opt.data || lerDataExtenso(cabeca) || detectarData(cabeca) || null;
  const mEd = /ANO\s+[CLXVI]+\s+N[º°.]*\s*(\d+)/iu.exec(cabeca);
  const situacao = opt.situacao || 'publicado';
  const r = { tipo: 'doema', data, edicao: mEd ? mEd[1] : '', situacao, pautas: [], clientes: [], termos: [], atos: [], sinaisPauta: [], personalizadas: [], avisos: [] };
  if (situacao !== 'naoPublicado') {
    r.pautas = extrairPautasTarf(doc);
    for (const t of cfg.termosPauta || []) {
      const hits = buscarLinhas(doc, t.termo);
      if (hits.length) r.sinaisPauta.push({ rotulo: t.rotulo, total: hits.length, hits: hits.slice(0, 8) });
    }
    for (const c of cfg.clientes || []) {
      const termos = [...new Set([c.nome, c.cnpj, ...(c.variantes || [])].filter(Boolean))];
      const hits = [];
      for (const t of termos) for (const h of buscarAchatado(doc, t, { contexto: 260 })) hits.push({ termo: t, p: h.p, i: h.i, trecho: h.trecho });
      const v = new Set();
      const unicos = hits.filter((h) => { const k = `${h.p}|${h.i}`; if (v.has(k)) return false; v.add(k); return true; });
      const naPauta = unicos.some((h) => r.pautas.some((p) => h.i >= p.linha && h.i <= p.linha + 400));
      if (unicos.length) r.clientes.push({ nome: c.nome, cnpj: c.cnpj, alertaImediato: !!c.alertaImediato, naPauta, hits: unicos });
    }
    for (const t of cfg.termosFiscais || []) {
      const hits = buscarLinhas(doc, t.termo);
      if (hits.length) r.termos.push({ rotulo: t.rotulo, alerta: t.alerta || 'normal', total: hits.length, hits: hits.slice(0, 12) });
    }
    r.atos = extrairAtos(doc, cfg);
    for (const b of cfg.buscas || []) r.personalizadas.push(...executarBusca(doc, b));
    if (!r.pautas.length && r.sinaisPauta.some((s) => /PAUTA DE JULGAMENTO|CAMARA JULGADORA/i.test(norm(s.rotulo)))) r.avisos.push('Há sinais de pauta (termos encontrados) mas nenhum cabeçalho "PAUTA DE JULGAMENTO Nº …/… – TARF" foi reconhecido. Confira as páginas indicadas.');
    for (const c of r.clientes) if (c.alertaImediato) r.avisos.push(`CLIENTE NA EDIÇÃO: ${c.nome}${c.naPauta ? ' — DENTRO DE PAUTA' : ''}. ${cfg.avisoImediato || ''}`);
    const temSefaz = r.termos.some((t) => /SEFAZ|FAZENDA/i.test(t.rotulo));
    r.temSefaz = temSefaz;
    if (!temSefaz) r.avisos.push('Nenhum ato da SEFAZ reconhecido — mesmo assim confira os atos do Executivo (MP, Lei, Decreto, Portaria GABIN) listados abaixo: legislação tributária do Governador sai fora do caderno da SEFAZ.');
  }
  r.email = montarEmailDoema(cfg, r, opt);
  r.resumo = { pautas: r.pautas.length, itens: r.pautas.reduce((s, p) => s + p.itens.length, 0), clientes: r.clientes.length, termos: r.termos.reduce((s, t) => s + t.total, 0), atos: r.atos.length };
  return r;
}

export function montarEmailDoema(cfg, r, opt = {}) {
  const vars = { ...varsData(r.data), EDICAO: r.edicao || '___', DATA_ACESSO: opt.dataAcesso || '__.__.____' };
  const A = cfg.assuntos || {};
  const temPauta = r.pautas.length > 0;
  let assunto;
  if (r.situacao === 'naoPublicado') assunto = A.naoPublicado;
  else if (r.situacao === 'emAtraso') assunto = A.emAtraso;
  else if (temPauta) assunto = A.comPauta;
  else assunto = A.semPauta;
  assunto = preencher(assunto || '', vars);
  const anexo = preencher(cfg.fonte?.nomeArquivo || '{AAAA.MM.DD} DOE MA.pdf', vars);
  const L = [];
  if (r.situacao === 'naoPublicado') {
    L.push(cfg.linhas?.naoPublicado || '');
  } else {
    L.push(anexo, '');
    if (r.situacao === 'emAtraso') L.push(preencher(cfg.linhas?.atraso || '', vars), '');
    L.push(temPauta ? (cfg.linhas?.comPauta || 'Houve pauta de julgamento do TARF nesta edição.') : (cfg.linhas?.semPauta || 'Sem pauta de julgamento do TARF nesta edição.'), '');
    const clientes = r.clientes.filter((c) => c.alertaImediato);
    if (clientes.length) L.push(preencher(cfg.linhas?.clientesSim || '', { CLIENTES: clientes.map((c) => c.nome).join(' e ') }), '');
    else L.push(cfg.linhas?.clientesNao || '', '');
    const destaques = [];
    for (const p of r.pautas) destaques.push(p.texto);
    for (const a of r.atos) if (a.incluir) destaques.push(`${a.titulo}\n\n${a.ementa}`.trim());
    for (const d of opt.destaquesExtras || []) if (d && d.trim()) destaques.push(d.trim());
    if (destaques.length) { L.push('Destaco:', ''); L.push(destaques.join('\n\n')); }
    else if (!temPauta && r.temSefaz === false) L.push(cfg.linhas?.semSefaz || '');
  }
  return { para: cfg.destinatarios || [], assunto, corpo: L.join('\n').replace(/\n{3,}/g, '\n\n').trim(), anexo };
}
