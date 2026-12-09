/* =============================================================================
 * tcema-estrutura.js — separa o Diário Oficial Eletrônico do TCE/MA em
 * publicações, do jeito que o próprio diário se organiza:
 *
 *   SUMÁRIO → órgão (Pleno, Primeira Câmara, Presidência, Gabinete dos
 *   Relatores…) → tipo (Pauta, Acórdão, Decisão, Parecer Prévio, Edital de
 *   Citação, Portaria, Alertas, Resultado de Fiscalização, Ata…) → publicação.
 *
 * Cada publicação sabe onde começa e termina (linha e página), o número do
 * processo, os campos do cabeçalho (natureza, entidade, responsável,
 * procuradores, relator…), a ementa, o decisório PRÓPRIO (e não o acórdão
 * recorrido citado no cabeçalho) e o dispositivo. Itens de pauta e processos
 * citados dentro de atas viram sub-itens.
 *
 * Sem sumário (texto colado, PDF parcial), cai num modo simples: corta nos
 * cabeçalhos "Processo nº …" e nos títulos em caixa alta.
 * ========================================================================== */

import { norm, colapsar } from '../core/texto.js';

/* ------------------------------------------------------------- vocabulário */

const RE_TIPO = /^(PAUTAS?|ACORDAOS?|DECISO?E?S?|DECISAO|PARECER|PARECERES|PORTARIAS?|EDITA[LI]S?|DESPACHOS?|RESULTADOS? DE|ATOS?\b|ATAS?\b|RESOLUC|ORDEM|ORDENS|EXTRATOS?|ALERTAS?|OUTROS|INSTRUC|AVISOS?|ERRATAS?|NOTIFICAC|CITAC|INTIMAC|TERMOS?\b|COMUNICAD|RETIFICAC|CERTID|RELATORIO|CONVOCAC|EMENTARIO)/;

const ROTULOS = [
  [/^NATUREZA( DO PROCESSO)?$/, 'natureza'],
  [/^ESPECIE$/, 'especie'],
  [/^EXERCICIOS?( FINANCEIROS?)?$/, 'exercicio'],
  [/^(ENTIDADE|JURISDICIONADO|JURISDICIONADA|ENTE|ENTE DA FEDERACAO|ORGAO|ORGAO DE ORIGEM|ORGAO\/ENTIDADE|UNIDADE GESTORA|UNIDADE JURISDICIONADA|UNIDADE|MUNICIPIO|ORIGEM)$/, 'entidade'],
  [/^RESPONSAVE(L|IS)( ?\((EIS|IS|S)\))?$/, 'responsavel'],
  [/^(RECORRENTES?|EMBARGANTES?|REQUERENTES?|INTERESSAD[OA]S?|GESTOR(ES)?|GESTOR\(A\)|AGRAVANTES?|CONSULENTES?)$/, 'recorrente'],
  [/^(REPRESENTAD[OA]S?|DENUNCIAD[OA]S?)$/, 'representado'],
  [/^(CONCEDENTE|CONVENENTE|ORGAO CONCEDENTE)$/, 'concedente'],
  [/^(BENEFICIARI[OA]S?|INTERESSAD[OA]\(S\))$/, 'beneficiario'],
  [/^(PROCURADOR(ES)?( CONSTITUIDOS?| HABILITADOS?)?|PROCURADORES\/ADVOGADOS CONSTITUIDOS|PROCURADOR\(ES\)|ADVOGAD[OA]S?( CONSTITUIDOS?)?|ADVOGADO\(S\)|ADVOGADO\(A\)|REPRESENTANTES?( ?\(S\))? LEGA(L|IS)( ?\((IS|S)\))?|REPRESENTANTE\(S\) LEGAL\(IS\))$/, 'advogado'],
  [/^MINISTERIO PUBLICO( DE CONTAS)?$/, 'mpc'],
  [/^(RELATOR|RELATORA|RELATOR\(A\)|RELATORIA)$/, 'relator'],
  [/^(ACORDAO|DECISAO|PARECER PREVIO) (RECORRID[OA]|EMBARGAD[OA]|REVISAND[OA])$/, 'recorrido'],
  [/^PARTES?$/, 'parte'],
  [/^OBSERVACAO$/, 'observacao'],
  [/^(OBJETO|ASSUNTO)$/, 'objeto'],
  [/^REFERENCIA$/, 'referencia'],
  [/^(DENUNCIANTES?|REPRESENTANTES?|AUTOR(ES)?)$/, 'autor'],
  [/^PRAZO$/, 'prazo'],
  [/^APENSOS?$/, 'apenso'],
];

function chaveDoRotulo(rot) {
  const r = norm(rot).replace(/\s*\(\s*/g, '(').replace(/\s*\)\s*/g, ')').replace(/\(/g, ' (').trim().replace(/\s+\(/g, ' (');
  const r2 = norm(rot).replace(/\s+/g, ' ');
  for (const [re, k] of ROTULOS) if (re.test(r) || re.test(r2) || re.test(r2.replace(/ \(/g, '('))) return k;
  return null;
}

/** "Natureza: Representação" → ['natureza', 'Representação']; outras linhas → null. */
export function lerRotulo(linha) {
  const m = /^\s*([A-Za-zÀ-ÿ()/ ]{3,48}?)\s*(?:n[º°]\s*)?:\s*(.*)$/.exec(linha);
  if (!m) return null;
  const k = chaveDoRotulo(m[1]);
  return k ? [k, m[2].trim()] : null;
}

/* Cabeçalho de processo em linha própria: "Processo nº 4648/2025-TCE/MA",
 * "Processo n.º: 3734/2022-TCE/MA", "1 - PROCESSO: 2966 / 2021". */
const RE_PROC = /^(?:(\d{1,3})\s*[-–.)]\s*)?PROCESSOS?\s*(?:SPE\s*|TCE\s*\/?\s*MA\s*)?[:.]?\s*(?:N\s*[.º°O]*\s*[.º°]?\s*)?[:.]?\s*(\d{1,6})\s*\/\s*(\d{4})(.*)$/;
const RE_PROC_CAUDA = /^\s*(?:[-–—]\s*)?(?:TCE(?:\s*[-/]\s*MA)?)?\s*[.,;]?\s*(?:\(.*)?$/;

function cabecalhoProcesso(l, prox) {
  const m = RE_PROC.exec(l.norm);
  if (!m) return null;
  const cauda = m[4] || '';
  const okCauda = RE_PROC_CAUDA.test(cauda);
  const proxRot = prox && lerRotulo(prox.texto);
  if (!okCauda && !(proxRot && cauda.length < 40)) return null;
  return { item: m[1] ? Number(m[1]) : null, processo: `${Number(m[2])}/${m[3]}` };
}

function caixaAlta(raw, n = 8) {
  const letras = raw.trim().slice(0, 40).replace(/[^A-Za-zÀ-ÿ]/g, '').slice(0, n);
  return letras.length >= 3 && letras === letras.toUpperCase();
}

/* Título de publicação sem processo próprio (portaria, edital, alerta…). */
const RE_TITULO = /^(PORTARIA\b|ATO\s*N|RESOLUC[AO]O\b|ALERTA\s*N|RESULTADO DE FISCALIZAC|EDITAL\b|EXTRATO\b|INSTRUC[AO]O NORMATIVA\b|ORDEM DE SERVIC|AVISO\b|ERRATA\b|COMUNICADO\b|TERMO DE\b|NOTIFICAC[AO]O\b|CONVOCAC[AO]O\b)/;
const RE_GABINETE = /^(?:(?:GCONS|GCSUB|GPROC|GPRES)\d*\s*\/\s*[A-Z]{2,6}\s*[-–]\s*GABINETE|GABINETE D[OA] CONSELHEIR)/;

/* Cabeçalho/rodapé de página que o PDF repete no meio das publicações. */
export const RE_MOLDURA = /^(PAGINA \d+ DE \d+|TRIBUNAL DE CONTAS DO ESTADO DO MARANHAO DIARIO OFICIAL ELETRONICO\b.*)$/;
const moldura = (l) => RE_MOLDURA.test(l.norm);

/* Decisório próprio: linha em caixa alta que começa por ACÓRDÃO/DECISÃO/… */
const RE_DECISORIO = /^(ACORDAO|DECISAO|PARECER PREVIO|RESOLUCAO|DESPACHO|DECISAO MONOCRATICA)\b(?!\s*(RECORRID|EMBARGAD|REVISAND))(?!\s*:)/;
const RE_NUM = /N\s*[.º°O]*\s*[.º°]?\s*(\d+)\s*\/\s*(\d{4})/;
const RE_DISPOSITIVO = /\b(ACORDAM(?:\s+EM)?\s*:|DECIDEM\s*:|DECIDE\s*:|RESOLVEM?\s*:|EMITE[M]?\s*(?:O\s*)?PARECER|ACORDAM\b|DECIDEM\b|DECIDO\b|DEFIRO\b|INDEFIRO\b|RESOLVE\b)/;

/* ------------------------------------------------------------------ sumário */

/** Lê o SUMÁRIO (página 2): [{nome, n, tipo:boolean}] na ordem do diário. */
export function lerSumario(doc) {
  const linhas = doc.linhas;
  const lim = Math.min(linhas.length, 400);
  let ini = -1;
  for (let i = 0; i < lim; i++) if (/^SUMARIO$/.test(linhas[i].norm)) { ini = i; break; }
  if (ini < 0) return null;
  const itens = [];
  let i = ini + 1;
  for (; i < linhas.length; i++) {
    const t = linhas[i].texto;
    if (!/(\.\s?){3}/.test(t)) break;
    const nome = t.replace(/\s*(\.\s?)+\s*\d*\s*$/, '').trim();
    if (nome) itens.push({ nome, n: norm(nome) });
  }
  let lista = itens;
  if (lista[0]?.n === 'COMPOSICAO DO TRIBUNAL DE CONTAS') {
    const fim = lista.findIndex((x, k) => k > 0 && x.n === 'SECRETARIA DO TRIBUNAL DE CONTAS');
    lista = lista.slice(fim > 0 && fim < 9 ? fim + 1 : 1);
  }
  for (const x of lista) x.tipo = RE_TIPO.test(x.n);
  return { fimSumario: i, itens: lista };
}

/** Acha no corpo as linhas de título (órgão/tipo) na ordem do sumário. */
function regioesPeloSumario(doc, sum) {
  const { itens, fimSumario } = sum;
  const marcas = [];
  let ptr = 0;
  for (let i = fimSumario; i < doc.linhas.length && ptr < itens.length; i++) {
    const n = doc.linhas[i].norm;
    if (!n || n.length > 80) continue;
    for (let d = 0; d < 3 && ptr + d < itens.length; d++) {
      if (n === itens[ptr + d].n) { marcas.push({ i, ...itens[ptr + d] }); ptr += d + 1; break; }
    }
  }
  const regioes = [];
  let orgao = '';
  for (let k = 0; k < marcas.length; k++) {
    const m = marcas[k];
    if (!m.tipo) { orgao = m.nome; continue; }
    const prox = marcas.slice(k + 1).find(() => true);
    regioes.push({ orgao, tipo: m.nome, ini: m.i + 1, fim: prox ? prox.i : doc.linhas.length, titulo: m.i });
  }
  return regioes;
}

/** Sem sumário: uma região só, com a pauta (se houver) separada. */
function regioesSimples(doc) {
  const L = doc.linhas;
  const regioes = [];
  let ini = 0;
  for (let i = 0; i < L.length; i++) {
    const n = L[i].norm;
    if (/^PAUTA\b/.test(n) && /SESS[AÃ]O/.test(n) && !/PUBLICACAO DA PAUTA/.test(n)) {
      if (i > ini) regioes.push({ orgao: '', tipo: '', ini, fim: i });
      let fim = L.length;
      for (let j = i + 2; j < L.length; j++) {
        if (RE_TITULO.test(L[j].norm) && caixaAlta(L[j].texto) && !/^EDITAL/.test(L[j].norm)) { fim = j; break; }
        if (/^(ATA DA|ACORDAO|DECISAO|PARECER PREVIO)\b/.test(L[j].norm) && caixaAlta(L[j].texto) && !RE_PROC.test(L[j - 1]?.norm || '')) { fim = j; break; }
      }
      regioes.push({ orgao: /PLENO/.test(n) ? 'Pleno' : '', tipo: 'Pauta', ini: i, fim, titulo: i });
      ini = fim;
      i = fim - 1;
    }
  }
  if (ini < L.length) regioes.push({ orgao: '', tipo: '', ini, fim: L.length });
  return regioes;
}

/* ------------------------------------------------------------ publicações */

function tipoNorm(t) { return norm(t || ''); }
const ehPauta = (t) => /^PAUTA/.test(tipoNorm(t));
const ehAta = (t) => /^ATA/.test(tipoNorm(t));

/** Que títulos abrem publicação nova em cada tipo de seção (ementa em caixa alta não corta acórdão). */
function titulosDaRegiao(tipo) {
  const t = tipoNorm(tipo);
  if (!t) return RE_TITULO;
  if (/^(ACORDA|DECIS|PARECER|DESPACHO)/.test(t)) return null;
  if (/^EDITA/.test(t)) return /^EDITAL\b/;
  if (/^PORTARIA/.test(t)) return /^PORTARIA\b/;
  if (/^ATOS?\b/.test(t)) return /^ATO\s*N/;
  if (/^RESOLUC/.test(t)) return /^RESOLUC/;
  if (/^ALERTA/.test(t)) return /^ALERTA\s*N/;
  if (/^RESULTADO/.test(t)) return /^RESULTADO DE FISCALIZAC/;
  if (/^INSTRUC/.test(t)) return /^INSTRUC/;
  return RE_TITULO;
}

/** Corta uma região em publicações (índices de linha). */
function cortarRegiao(doc, reg) {
  const L = doc.linhas;
  const inicios = [];
  const pauta = ehPauta(reg.tipo);
  const ata = ehAta(reg.tipo);
  let pautaCab = null;
  let relatorGrupo = '';
  const reTit = titulosDaRegiao(reg.tipo);
  for (let i = reg.ini; i < reg.fim; i++) {
    const l = L[i];
    if (!l.norm) continue;
    if (pauta) {
      const g = /^(\d{1,2})\s*-\s*(CONSELHEIR[OA].*)$/.exec(l.norm);
      if (g && !/PROCESSO/.test(l.norm)) { relatorGrupo = colapsar(l.texto.replace(/^\s*\d{1,2}\s*-\s*/, '')); continue; }
      if (/^PAUTA\b/.test(l.norm) && !pautaCab) pautaCab = i;
      const c = cabecalhoProcesso(l, L[i + 1]);
      if (c) inicios.push({ i, ...c, relatorGrupo, pautaItem: true });
      continue;
    }
    if (ata) {
      if (/^ATA DA\b/.test(l.norm) || /^ATA\s+D[AE]\s/.test(l.norm)) inicios.push({ i, titulo: true });
      continue;
    }
    const c = cabecalhoProcesso(l, L[i + 1]);
    if (c) {
      const ult = inicios[inicios.length - 1];
      // "GCONS…" / "EDITAL DE CITAÇÃO" logo acima: o processo é dessa mesma publicação
      if (ult && !ult.processo && i - ult.i <= 6 && (ult.gabinete || ult.edital)) { ult.processo = c.processo; continue; }
      inicios.push({ i, ...c });
      continue;
    }
    if (RE_GABINETE.test(l.norm)) { inicios.push({ i, gabinete: true }); continue; }
    if (reTit && reTit.test(l.norm) && caixaAlta(l.texto)) {
      const ult = inicios[inicios.length - 1];
      if (ult && ult.gabinete && !ult.processo && i - ult.i <= 2) { ult.edital = /^EDITAL/.test(l.norm); continue; }
      inicios.push({ i, titulo: true, edital: /^EDITAL/.test(l.norm) });
    }
  }
  if (!inicios.length || (inicios[0].i > reg.ini && !pauta && L.slice(reg.ini, inicios[0].i).some((x) => x.norm.length > 20))) {
    inicios.unshift({ i: reg.ini, solto: true });
  }
  const pubs = inicios.map((s, k) => ({ ...s, fim: k + 1 < inicios.length ? inicios[k + 1].i : reg.fim }));
  // edital "solto" logo depois dos campos de um processo (formato antigo): junta com o anterior
  const out = [];
  for (const p of pubs) {
    const ant = out[out.length - 1];
    if (ant && p.edital && !p.processo && ant.processo && p.i - ant.i < 12 && !temProcessoProprio(L, p)) { ant.fim = p.fim; continue; }
    out.push(p);
  }
  return { pubs: out, pautaCab };
}

function temProcessoProprio(L, p) {
  for (let i = p.i; i < Math.min(p.fim, p.i + 8); i++) if (RE_PROC.test(L[i].norm)) return true;
  return false;
}

/** Campos do cabeçalho, ementa, decisório e dispositivo de uma publicação. */
function lerPublicacao(doc, s) {
  const L = doc.linhas;
  const ls = L.slice(s.i, s.fim);
  const raw = ls.map((x) => x.texto);
  const campos = {};
  const advogados = [];
  let k = 0;
  // pula título, gabinete, "Prazo de trinta dias" e o próprio cabeçalho de processo
  while (k < ls.length && k < 6 && !lerRotulo(raw[k]) && (k === 0 || RE_PROC.test(ls[k].norm) || /^PRAZO\b/.test(ls[k].norm) || RE_TITULO.test(ls[k].norm) || RE_GABINETE.test(ls[k].norm))) k++;
  let ultimo = null;
  let fimCampos = k;
  for (; k < ls.length; k++) {
    const t = raw[k].trim();
    if (!t || moldura(ls[k])) continue;
    const r = lerRotulo(t);
    if (r) {
      const [ch, v] = r;
      if (ch === 'advogado') { if (v && !/^N[AÃ]O H[AÁ]\.?$/i.test(v)) advogados.push(v); }
      else if (campos[ch]) campos[ch] += ` ${v}`;
      else campos[ch] = v;
      ultimo = ch;
      fimCampos = k + 1;
      continue;
    }
    if (/^ADVOGAD[OA]\s*:/i.test(t)) { advogados.push(t.replace(/^[^:]+:\s*/, '')); ultimo = 'advogado'; fimCampos = k + 1; continue; }
    if (RE_DECISORIO.test(ls[k].norm) && caixaAlta(t, 6)) break;
    if (!ultimo) break;
    const prev = ultimo === 'advogado' ? (advogados[advogados.length - 1] || '') : (campos[ultimo] || '');
    let kp = k + 1;
    while (kp < ls.length && moldura(ls[kp])) kp++;
    const proxRot = raw[kp] && lerRotulo(raw[kp].trim());
    const cont = /^[a-zà-ÿ(]/.test(t) || /[,;–\-(]$|\se$|\sde$/.test(prev.trim())
      || (t.length < 95 && !/\.\s/.test(t) && (proxRot || (raw[kp] && RE_DECISORIO.test(norm(raw[kp])))));
    if (!cont) break;
    if (ultimo === 'advogado') advogados[advogados.length - 1] = `${prev} ${t}`.trim();
    else campos[ultimo] = `${prev} ${t}`.trim();
    fimCampos = k + 1;
  }
  const pareceEnte = (v) => /MUNIC|PREFEIT|CAMARA|SECRETARIA|FUNDO|INSTITUTO|GABINETE|FUNDACAO|ASSEMBLEIA|TRIBUNAL|AUTARQUIA|EMPRESA|CONSORCIO|SERVICO/.test(norm(v));
  if (!campos.entidade && campos.representado && pareceEnte(campos.representado)) campos.entidade = campos.representado;
  if (!campos.entidade && campos.concedente) campos.entidade = campos.concedente;
  if (!campos.responsavel && campos.representado && !pareceEnte(campos.representado)) campos.responsavel = campos.representado;
  if (!campos.responsavel && campos.recorrente) campos.responsavel = campos.recorrente;
  // decisório próprio: primeira linha em caixa alta ACÓRDÃO/DECISÃO/… depois dos campos
  let iDec = -1;
  for (let j = fimCampos; j < ls.length; j++) {
    if (RE_DECISORIO.test(ls[j].norm) && caixaAlta(raw[j], 6) && raw[j].trim().length < 120) { iDec = j; break; }
  }
  let numeroAto = '';
  if (iDec >= 0) numeroAto = colapsar(raw[iDec]).toUpperCase().replace(/\s*[–-]\s*$/, '');
  else {
    // títulos que já são o próprio ato (EDITAL DE CITAÇÃO Nº…, PORTARIA Nº…, ALERTA Nº…)
    const t0 = ls.findIndex((x) => RE_TITULO.test(x.norm) && caixaAlta(x.texto));
    if (t0 >= 0 && t0 < 4) numeroAto = colapsar(raw[t0]).toUpperCase();
  }
  const limpo = (a, b) => ls.slice(a, b).filter((x) => !moldura(x)).map((x) => x.texto);
  const ementa = colapsar(limpo(fimCampos, iDec >= 0 ? iDec : Math.min(raw.length, fimCampos + 8)).join(' '));
  const corpo = iDec >= 0 ? limpo(iDec) : limpo(fimCampos);
  const corpoTxt = colapsar(corpo.join(' '));
  const md = RE_DISPOSITIVO.exec(norm(corpoTxt));
  // posição aproximada do dispositivo no texto original (norm só tira acento/colapsa espaço)
  const dispositivo = md && md.index > 40 ? corpoTxt.slice(Math.max(0, md.index)) : corpoTxt;
  return {
    campos, advogados, ementa: iDec >= 0 ? ementa : '', numeroAto, iDecisorio: iDec >= 0 ? s.i + iDec : null,
    dispositivo, texto: limpo(0).join('\n'), raw,
  };
}

/** Processos citados dentro de uma ata (cada um vira um sub-item). */
function itensDaAta(doc, pub) {
  const out = [];
  const re = /PROCESSO\s*N\s*[°º.O]*\s*[.°º]?\s*(\d{1,6})\s*\/\s*(\d{4})/g;
  for (let i = pub.inicio; i < pub.fim; i++) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(doc.linhas[i].norm))) out.push({ i, col: m.index, processo: `${Number(m[1])}/${m[2]}` });
  }
  return out;
}

/**
 * Separa o diário em publicações.
 * @returns {{regioes:object[], publicacoes:object[], pautas:object[], sumario:object|null}}
 */
export function separarPublicacoes(doc) {
  const sum = lerSumario(doc);
  let regioes = sum && sum.itens.length ? regioesPeloSumario(doc, sum) : [];
  if (!regioes.length) regioes = regioesSimples(doc);
  const L = doc.linhas;
  const publicacoes = [];
  const pautas = [];
  for (const reg of regioes) {
    const { pubs, pautaCab } = cortarRegiao(doc, reg);
    let pauta = null;
    if (ehPauta(reg.tipo)) {
      const ini = pautaCab ?? reg.titulo ?? reg.ini;
      const cab = L.slice(ini, Math.min(reg.fim, ini + 6)).map((x) => x.texto).join(' ');
      const mN = /(\d+)\s*[ªºA°]?\s*SESS[ÃA]O\s+(ORDIN[ÁA]RIA|EXTRAORDIN[ÁA]RIA)(?:\s+(?:DO|DA)\s+([\p{L}\d ]+?))?(?=\s*\d{1,2}\/|\s*$|\s+SESS|\s+REALIZ|\s+A\s+REALIZAR)/iu.exec(cab);
      const orgao = /PLEN[ÁA]RIO|PLENO/i.test(cab) ? 'PLENO' : (/(1|PRIMEIRA)[ªA]?\s*C[ÂA]MARA/i.test(cab) ? '1ª CÂMARA' : (/(2|SEGUNDA)[ªA]?\s*C[ÂA]MARA/i.test(cab) ? '2ª CÂMARA' : norm(reg.orgao)));
      pauta = { linha: ini, p: L[ini].p, cabecalho: colapsar(cab), numero: mN ? mN[1] : '', tipo: mN ? norm(mN[2]).replace('ORDINARIA', 'ORDINÁRIA').replace('EXTRAORDINARIA', 'EXTRAORDINÁRIA') : 'ORDINÁRIA', orgao, itens: [] };
      pautas.push(pauta);
    }
    for (const s of pubs) {
      const info = lerPublicacao(doc, s);
      const primeira = L[s.i];
      const pub = {
        k: publicacoes.length,
        orgao: reg.orgao || '', tipo: reg.tipo || '', inicio: s.i, fim: s.fim, p: primeira.p, pFim: L[Math.max(s.i, s.fim - 1)].p,
        processo: s.processo || '', item: s.item ?? null, relatorGrupo: s.relatorGrupo || '', pautaItem: !!s.pautaItem,
        titulo: colapsar(primeira.texto).slice(0, 160),
        ...info,
        norm: norm(info.texto),
      };
      if (!pub.processo) {
        const mp = /PROCESSO\s*(?:DE\s+FISCALIZACAO\s*)?N\s*[.º°O]*\s*[.º°]?\s*(\d{1,6})\s*\/\s*(\d{4})/.exec(pub.norm.slice(0, 600));
        if (mp && !ehAta(reg.tipo)) pub.processoCitado = `${Number(mp[1])}/${mp[2]}`;
      }
      if (ehAta(reg.tipo)) pub.itensAta = itensDaAta(doc, pub);
      if (pauta && pub.pautaItem) { pub.pauta = pautas.length - 1; pauta.itens.push(pub.k); }
      publicacoes.push(pub);
    }
  }
  return { sumario: sum, regioes, publicacoes, pautas };
}

/** Publicação que contém a linha i (busca binária). */
export function publicacaoDaLinha(publicacoes, i) {
  let lo = 0, hi = publicacoes.length - 1, r = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (publicacoes[mid].inicio <= i) { r = publicacoes[mid]; lo = mid + 1; } else hi = mid - 1;
  }
  return r && i < r.fim ? r : null;
}

/** Tira CPF/CNPJ e parênteses vazios de um nome de responsável. */
export function semDocumento(s) {
  return colapsar(String(s || '')
    .replace(/,?\s*\(?\s*(?:CPF|CNPJ)\s*(?:n\s*[.º°]*\s*)?[:.]?\s*[\d.\-/*X]{11,20}\s*\)?/giu, '')
    .replace(/\(\s*\d{3}\.\d{3}\.\d{3}-\d{2}\s*\)/g, '')
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([.,;])/g, '$1')
    .replace(/[,;–-]\s*$/, '')
    .replace(/\.\s*$/, ''));
}
