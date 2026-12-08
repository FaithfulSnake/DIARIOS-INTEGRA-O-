/* =============================================================================
 * tcema.js — Diário Oficial Eletrônico do TCE/MA → Relatório Diário e
 *            Informativo de Pauta (Adriana Matos Advocacia)
 *
 * Três portas de entrada (basta uma):
 *   1. nome de gestor/ex-gestor da carteira;
 *   2. advogado do escritório como procurador constituído;
 *   3. município da carteira — SEMPRE entra, mesmo com responsável desconhecido.
 * Mais: processos monitorados por número, segunda passada por token raro e
 * armadilhas (quase-acertos conhecidos que NÃO são nossos).
 * ========================================================================== */

import { norm, buscarLinhas, buscarAchatado, buscarRegex, executarBusca, tokensRaros, contextoLinhas, colapsar } from '../core/texto.js';
import { detectarData, formatar, lerData, lerDataExtenso } from '../core/datas.js';
import { preencher, varsData } from './comum.js';

const RE_CABECALHO_PROCESSO = /^(?:\d+\s*[.)-]\s*)?PROCESSO\s*(?:N[º°O]?\.?\s*)?[:.]?\s*(\d{1,6}\/\d{4})/;
const RE_DECISORIO = /^(AC[ÓO]RD[ÃA]O|DECIS[ÃA]O|PARECER PR[ÉE]VIO|RESOLU[ÇC][ÃA]O)\b/i;
const RE_DISPOSITIVO = /\b(ACORDAM|DECIDEM|DECIDE|RESOLVE[M]?|VISTOS, RELATADOS)\b/i;
const RE_NUM_DECISORIO = /(AC[ÓO]RD[ÃA]O|DECIS[ÃA]O|PARECER PR[ÉE]VIO)\s*((?:PL|CP|1[ªA]\s*C[ÂA]MARA|2[ªA]\s*C[ÂA]MARA|[12][ªA]C)?[-\s]*TCE(?:\/MA)?)?\s*N[º°.]*\s*(\d+\/\d{4})/iu;

function campo(linhasRaw, re) {
  for (const l of linhasRaw) {
    const m = re.exec(l);
    if (m) return colapsar(m[1]);
  }
  return '';
}

/** Segmenta o diário em blocos de processo (cabeçalho "Processo nº 0000/0000" em linha própria). */
export function segmentarBlocos(doc, maxLinhas = 160) {
  const cab = [];
  doc.linhas.forEach((l) => {
    const m = RE_CABECALHO_PROCESSO.exec(l.norm);
    if (m) cab.push({ i: l.i, processo: m[1] });
  });
  const blocos = cab.map((c, k) => {
    const fim = Math.min(k + 1 < cab.length ? cab[k + 1].i : doc.linhas.length, c.i + maxLinhas);
    const ls = doc.linhas.slice(c.i, fim);
    const raw = ls.map((x) => x.texto);
    const texto = raw.join('\n');
    return {
      k, inicio: c.i, fim, p: ls[0].p, processo: c.processo, raw, texto, norm: norm(texto),
      natureza: campo(raw, /^\s*NATUREZA\s*[:\-–]\s*(.+)$/iu),
      responsavel: campo(raw, /RESPONS[ÁA]VE(?:L|IS)\s*(?:\((?:IS|EIS)\))?\s*[:\-–]\s*(.+)$/iu),
      interessado: campo(raw, /^\s*INTERESSADO(?:S)?\s*[:\-–]\s*(.+)$/iu),
      relator: campo(raw, /^\s*RELATOR(?:A)?\s*[:\-–]\s*(.+)$/iu),
      exercicio: campo(raw, /EXERC[ÍI]CIO\s*[:\-–]?\s*(\d{4}(?:\s*(?:\/|a|-)\s*\d{4})?)/iu),
      objeto: campo(raw, /^\s*(?:OBJETO|ASSUNTO|EMENTA)\s*[:\-–]\s*(.+)$/iu),
      unidade: campo(raw, /^\s*(?:UNIDADE GESTORA|ENTIDADE|[ÓO]RG[ÃA]O|ENTE|UNIDADE JURISDICIONADA)\s*[:\-–]\s*(.+)$/iu),
      municipio: campo(raw, /^\s*MUNIC[ÍI]PIO\s*[:\-–]\s*(.+)$/iu),
      advogado: campo(raw, /^\s*(?:ADVOGADO(?:S|\(S\))?|PROCURADOR(?:ES)?)\s*[:\-–]\s*(.+)$/iu),
    };
  });
  for (const b of blocos) {
    let ini = b.raw.findIndex((l) => RE_DECISORIO.test(l.trim()) || RE_DISPOSITIVO.test(l));
    if (ini < 0) ini = Math.min(b.raw.length, 1);
    b.dispositivo = colapsar(b.raw.slice(ini).join(' '));
    const m = RE_NUM_DECISORIO.exec(b.texto);
    b.decisorio = m ? colapsar(m[0]).toUpperCase() : '';
  }
  return blocos;
}

/** Ponto de partida da Situação: o dispositivo, cortado no fim de frase perto de 700 caracteres. */
export function resumirDispositivo(d, max = 700) {
  const s = colapsar(d);
  if (s.length <= max) return s;
  const corte = s.lastIndexOf('. ', max);
  return (corte > 200 ? s.slice(0, corte + 1) : s.slice(0, max) + '…') + ' [continua no texto publicado]';
}

function blocoDaLinha(blocos, i) {
  let lo = 0, hi = blocos.length - 1, r = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (blocos[mid].inicio <= i) { r = blocos[mid]; lo = mid + 1; } else hi = mid - 1;
  }
  return r && i < r.fim ? r : null;
}

function tituloCase(s) {
  return s.toLowerCase().replace(/(^|\s|-)([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase())
    .replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (m) => m.toLowerCase());
}

/** Título da entrada a partir do bloco e dos municípios/gestores que acertaram. */
function tituloDoBloco(bloco, municipiosHit, gestoresHit, cfg) {
  const n = bloco.norm;
  const tipoDe = (mun) => {
    const M = norm(mun);
    if (new RegExp(`CAMARA MUNICIPAL DE ${M}\\b`).test(n)) return `CÂMARA MUNICIPAL DE ${mun.toUpperCase()}/MA`;
    const fundo = new RegExp(`(FUNDO MUNICIPAL DE [A-Z ]+?) DE ${M}\\b`).exec(n);
    if (fundo) return `${fundo[1]} DE ${mun.toUpperCase()}/MA`;
    const sec = new RegExp(`(SECRETARIA MUNICIPAL DE [A-Z ]+?) DE ${M}\\b`).exec(n);
    if (sec) return `${sec[1]} DE ${mun.toUpperCase()}/MA`;
    return `MUNICÍPIO DE ${mun.toUpperCase()}/MA`;
  };
  if (municipiosHit.length) return tipoDe(municipiosHit[0].nome);
  if (gestoresHit.length) {
    const ente = gestoresHit[0].ente || '';
    const m = /^(PM|CM|PREFEITURA|C[ÂA]MARA)\s+(?:MUNICIPAL\s+DE\s+)?(.+)$/i.exec(ente);
    if (m) return (/^(CM|C)/i.test(m[1]) ? 'CÂMARA MUNICIPAL DE ' : 'MUNICÍPIO DE ') + m[2].toUpperCase().replace(/\/MA$/, '') + '/MA';
    if (ente) return ente.toUpperCase();
  }
  const g = /(CAMARA MUNICIPAL DE|PREFEITURA MUNICIPAL DE|MUNICIPIO DE|GABINETE DO PREFEITO DE)\s+([A-Z][A-Z ]{2,40}?)(?=\s*(?:[-–/,;.(:]|\bMA\b|\bCNPJ\b|\bEXERC|\bRESPONS|$))/m.exec(n);
  if (g) return (g[1].startsWith('CAMARA') ? 'CÂMARA MUNICIPAL DE ' : 'MUNICÍPIO DE ') + g[2].trim() + '/MA';
  if (bloco.unidade) return bloco.unidade.toUpperCase();
  return 'ENTE A IDENTIFICAR';
}

/**
 * Analisa o diário do TCE/MA.
 * @returns {object} resultado com ocorrências, quase-acertos, entradas sugeridas, pauta e e-mail
 */
export function analisarTcema(doc, cfg, opt = {}) {
  const cabeca = doc.paginas.slice(0, 2).join('\n');
  const mEd = /EDI[ÇC][ÃA]O\s*N[º°.]*\s*(\d+(?:\/\d{4})?)/iu.exec(cabeca);
  const data = opt.data || detectarData(cabeca) || null;
  const blocos = segmentarBlocos(doc);
  const r = {
    tipo: 'tcema', data, edicao: mEd ? mEd[1] : '', blocos: blocos.length, paginas: doc.paginas.length,
    ocorrencias: [], quaseAcertos: [], sinalizar: [], entradas: [], foraDeBloco: [], pauta: null, avisos: [],
  };
  const armadilhas = (cfg.armadilhas || []).map((a) => ({ ...a, n: norm(a.aparece) }));
  const palavrasEnte = (cfg.palavrasEnte || []).map(norm);

  const registrar = (hits, meta) => {
    for (const h of hits) {
      const linhaN = doc.linhas[h.i]?.norm || norm(h.trecho);
      const arm = armadilhas.find((a) => a.n && (linhaN.includes(a.n) || norm(h.trecho).includes(a.n)));
      const bloco = blocoDaLinha(blocos, h.i);
      const oc = {
        ...meta, p: h.p, i: h.i, trecho: h.trecho, linha: h.linha || doc.linhas[h.i]?.texto?.trim() || '',
        bloco: bloco ? bloco.k : null, processo: bloco ? bloco.processo : null,
        armadilha: arm ? arm.naoConfundir : null,
      };
      if (meta.categoria === 'municipio') {
        oc.forte = palavrasEnte.some((w) => linhaN.includes(w)) || !!bloco;
      }
      r.ocorrencias.push(oc);
    }
  };

  // --- 1. municípios (terceira porta)
  for (const m of cfg.municipios || []) {
    for (const termo of [m.nome, ...(m.variantes || [])]) registrar(buscarLinhas(doc, termo), { categoria: 'municipio', rotulo: m.nome, termo, ref: m });
  }
  // --- 2. gestores e ex-gestores
  for (const g of cfg.gestores || []) {
    for (const termo of [g.nome, ...(g.variantes || [])]) registrar(buscarLinhas(doc, termo), { categoria: 'gestor', rotulo: g.nome, termo, ref: g });
  }
  for (const g of cfg.responsaveisPorAdvogado || []) {
    registrar(buscarLinhas(doc, g.nome), { categoria: 'responsavelAdvogado', rotulo: g.nome, termo: g.nome, ref: g });
  }
  // --- 3. advogados do escritório
  for (const a of cfg.advogados || []) {
    registrar(buscarLinhas(doc, a.nome), { categoria: 'advogado', rotulo: a.nome, termo: a.nome, ref: a });
    for (const v of a.variantes || []) {
      const hits = /\d/.test(v) ? buscarAchatado(doc, v) : buscarLinhas(doc, v);
      registrar(hits, { categoria: 'advogado', rotulo: a.nome, termo: v, ref: a });
    }
  }
  for (const s of cfg.sinalizar || []) {
    const hits = buscarLinhas(doc, s.nome);
    if (hits.length) r.sinalizar.push({ nome: s.nome, obs: s.obs, hits: hits.map((h) => ({ p: h.p, i: h.i, trecho: h.trecho })) });
  }
  // --- 4. processos monitorados
  for (const pr of cfg.processos || []) {
    const num = String(pr.numero || '').trim();
    if (!num) continue;
    if (/\/\d{4}$/.test(num)) registrar(buscarLinhas(doc, num), { categoria: 'processo', rotulo: `Proc. ${num}`, termo: num, ref: pr });
    else registrar(buscarRegex(doc, `\\b${num}\\b`).slice(0, 40), { categoria: 'processoSemAno', rotulo: `Proc. ${num} (sem ano — conferir contexto)`, termo: num, ref: pr });
  }
  // --- 5. buscas personalizadas
  for (const b of cfg.buscas || []) registrar(executarBusca(doc, b), { categoria: b.categoria === 'carteira' ? 'carteira' : 'personalizada', rotulo: b.rotulo || b.termo, termo: b.termo, ref: b, alerta: b.alerta });

  // dedup (mesma linha, mesmo rótulo)
  const vistos = new Set();
  r.ocorrencias = r.ocorrencias.filter((o) => { const k = `${o.categoria}|${o.rotulo}|${o.i}`; if (vistos.has(k)) return false; vistos.add(k); return true; });

  // --- 6. segunda passada por token raro (variação de grafia)
  const nomesCompletos = [];
  for (const g of [...(cfg.gestores || []), ...(cfg.responsaveisPorAdvogado || [])]) {
    const todos = [g.nome, ...(g.variantes || [])].map(norm);
    const toks = new Set();
    for (const nm of [g.nome, ...(g.variantes || [])]) tokensRaros(nm, cfg.sobrenomesComuns || []).forEach((t) => toks.add(t));
    for (const t of toks) nomesCompletos.push({ g, t, todos });
  }
  const tokensVistos = new Map();
  for (const { g, t, todos } of nomesCompletos) {
    const re = new RegExp(`\\b${t}\\b`);
    const hits = [];
    for (const l of doc.linhas) {
      if (!re.test(l.norm)) continue;
      const viz = doc.linhas.slice(Math.max(0, l.i - 2), l.i + 3).map((x) => x.norm).join(' ');
      if (todos.some((nm) => viz.includes(nm))) continue; // já é acerto pleno
      hits.push(l);
    }
    if (!hits.length) continue;
    const chave = `${g.nome}|${t}`;
    if (tokensVistos.has(chave)) continue;
    tokensVistos.set(chave, true);
    if (hits.length > 40) { r.quaseAcertos.push({ gestor: g.nome, token: t, total: hits.length, comum: true, hits: [] }); continue; }
    r.quaseAcertos.push({
      gestor: g.nome, token: t, total: hits.length, comum: false,
      hits: hits.slice(0, 40).map((l) => {
        const arm = armadilhas.find((a) => a.n && l.norm.includes(a.n));
        return { p: l.p, i: l.i, trecho: contextoLinhas(doc, l.i, 1, 1), armadilha: arm ? arm.naoConfundir : null };
      }),
    });
  }

  // --- 7. entradas sugeridas (agrupadas por bloco de processo)
  const porBloco = new Map();
  for (const o of r.ocorrencias) {
    if (o.armadilha) continue;
    if (o.categoria === 'municipio' && !o.forte) continue;
    if (o.categoria === 'personalizada' || o.categoria === 'processoSemAno') continue;
    if (o.bloco == null) { r.foraDeBloco.push(o); continue; }
    if (!porBloco.has(o.bloco)) porBloco.set(o.bloco, []);
    porBloco.get(o.bloco).push(o);
  }
  const adv = (cfg.advogados || []);
  for (const [k, ocs] of [...porBloco.entries()].sort((a, b) => a[0] - b[0])) {
    const b = blocos[k];
    const municipiosHit = [...new Map(ocs.filter((o) => o.categoria === 'municipio').map((o) => [o.rotulo, o.ref])).values()];
    const gestoresHit = [...new Map(ocs.filter((o) => o.categoria === 'gestor').map((o) => [o.rotulo, o.ref])).values()];
    const respAdv = [...new Map(ocs.filter((o) => o.categoria === 'responsavelAdvogado').map((o) => [o.rotulo, o.ref])).values()];
    const advHit = [...new Map(ocs.filter((o) => o.categoria === 'advogado').map((o) => [o.rotulo, o.ref])).values()];
    const procHit = ocs.filter((o) => o.categoria === 'processo').map((o) => o.ref);
    const carteiraHit = ocs.filter((o) => o.categoria === 'carteira');
    const portas = [];
    if (gestoresHit.length) portas.push('gestor');
    if (advHit.length || respAdv.length) portas.push('advogado');
    if (municipiosHit.length) portas.push('municipio');
    if (procHit.length) portas.push('processo monitorado');
    if (carteiraHit.length) portas.push('busca personalizada');

    let marcador = '';
    if (!gestoresHit.length && (advHit.length || respAdv.length)) {
      const nomes = advHit.length ? advHit : adv.filter((a) => /Adriana Santos/i.test(a.nome));
      const lista = nomes.map((a) => `${a.tratamento ? a.tratamento + ' ' : ''}${a.nome.toUpperCase()}`).join(' E ');
      const plural = nomes.length > 1;
      marcador = `(NÃO ESTÁ NA LISTA, MAS POSSUI O NOME ${plural ? 'DOS(AS)' : 'DA'} ${lista} COMO PROCURADOR${plural ? 'ES' : 'A'} CONSTITUÍD${plural ? 'OS' : 'A'})`.replace('DA DR. ', 'DO DR. ');
    } else if (!gestoresHit.length && municipiosHit.length) {
      marcador = '(MUNICÍPIO DA CARTEIRA — RESPONSÁVEL INDICADO NÃO CONSTA DA NOSSA LISTA: VERIFICAR)';
    }

    const statusGestores = [...gestoresHit.map((g) => ({ nome: g.nome, cargo: g.cargo, situacao: g.situacao })), ...respAdv.map((g) => ({ nome: g.nome, cargo: g.cargo, situacao: g.situacao || 'atual' }))];
    let responsavel = b.responsavel || '';
    const anot = statusGestores.map((g) => {
      const rot = g.situacao === 'ex' ? `ex-${(g.cargo || 'gestor').replace(/^ex-/i, '')}` : `${g.cargo || 'gestor'}${g.situacao === 'atual' ? ' atual' : ''}`;
      return `${g.nome} (${rot})`;
    });
    if (!responsavel && anot.length) responsavel = anot.join(', ');
    if (b.exercicio && !/exerc/i.test(responsavel)) responsavel += ` — Exercício ${b.exercicio}`;

    const temEx = statusGestores.length > 0 && statusGestores.every((g) => g.situacao === 'ex');
    const situacao = resumirDispositivo(b.dispositivo);

    r.entradas.push({
      id: `e${k}`, bloco: k, p: b.p, titulo: tituloDoBloco(b, municipiosHit, gestoresHit, cfg),
      processo: b.processo, natureza: b.natureza, responsavel, relator: b.relator, exercicio: b.exercicio,
      decisorio: b.decisorio, situacao, exGestor: temEx, obs: '', situacaoOriginal: b.dispositivo, textoBloco: b.texto,
      marcador, portas, statusGestores, anotacoes: anot,
      processosMonitorados: procHit.map((p) => p.numero), incluir: true,
      obsInterna: procHit.length ? `Processo monitorado (${procHit.map((p) => `${p.numero}${p.obs ? ': ' + p.obs : ''}`).join('; ')})` : '',
    });
  }

  // --- 8. pauta de sessão
  r.pauta = detectarPauta(doc, blocos, porBloco, r);

  // --- 9. e-mail
  r.email = montarEmailTcema(cfg, data, opt.obs || '');
  r.resumo = {
    entradas: r.entradas.length,
    ocorrencias: r.ocorrencias.length,
    municipiosFracos: r.ocorrencias.filter((o) => o.categoria === 'municipio' && !o.forte && !o.armadilha).length,
    armadilhas: r.ocorrencias.filter((o) => o.armadilha).length,
    quaseAcertos: r.quaseAcertos.reduce((s, q) => s + q.total, 0),
    pauta: r.pauta ? r.pauta.nossos.length : 0,
  };
  return r;
}

function detectarPauta(doc, blocos, porBloco, r) {
  const idx = doc.linhas.findIndex((l) => /\bPAUTA\b/.test(l.norm) && /SESS[AÃ]O/.test(l.norm) && !/PUBLICA[CÇ][AÃ]O DA PAUTA/.test(l.norm));
  if (idx < 0) return null;
  const regiao = doc.linhas.slice(idx, idx + 20).map((l) => l.texto).join(' ');
  const mN = /(\d+)\s*[ªA]?\s*SESS[ÃA]O\s+(ORDIN[ÁA]RIA|EXTRAORDIN[ÁA]RIA)/iu.exec(regiao);
  const orgao = /PLEN[ÁA]RIO|PLENO/i.test(regiao) ? 'PLENO' : (/(1|PRIMEIRA)[ªA]?\s*C[ÂA]MARA/i.test(regiao) ? '1ª CÂMARA' : (/(2|SEGUNDA)[ªA]?\s*C[ÂA]MARA/i.test(regiao) ? '2ª CÂMARA' : ''));
  const dataSessao = lerDataExtenso(regiao) || lerData(regiao);
  // fim da região: próximo título forte ou fim
  let fim = doc.linhas.length;
  for (let i = idx + 3; i < doc.linhas.length; i++) {
    if (/^(PORTARIA|RESOLU[CÇ][AÃ]O|INSTRU[CÇ][AÃ]O NORMATIVA|ATA DA|ALERTA N|EDITAL|AC[OÓ]RD[AÃ]O|DECIS[AÃ]O|PARECER PR[EÉ]VIO|EXTRATO)\b/.test(doc.linhas[i].norm)) { fim = i; break; }
  }
  const dentro = blocos.filter((b) => b.inicio >= idx && b.inicio < fim);
  const nossos = dentro.filter((b) => porBloco.has(b.k)).map((b) => {
    const e = r.entradas.find((x) => x.bloco === b.k);
    return {
      processo: b.processo, natureza: b.natureza, exercicio: b.exercicio, responsavel: e ? e.responsavel : b.responsavel,
      relator: b.relator, objeto: b.objeto || colapsar(b.raw.slice(1, 6).join(' ')).slice(0, 400), titulo: e ? e.titulo : '', marcador: e ? e.marcador : '', p: b.p,
    };
  });
  // entradas que estão na pauta não são "publicações" — marcam-se como pauta
  for (const e of r.entradas) if (dentro.some((b) => b.k === e.bloco)) { e.naPauta = true; e.incluir = false; }
  return { linha: idx, p: doc.linhas[idx].p, numero: mN ? mN[1] : '', tipo: mN ? mN[2].toUpperCase() : 'ORDINÁRIA', orgao, data: dataSessao, totalProcessos: dentro.length, nossos };
}

export function montarEmailTcema(cfg, data, obs = '') {
  const vars = { ...varsData(data), DATA: formatar(data, 'DD/MM/AAAA') };
  const assunto = preencher(cfg.email?.assunto || 'Relatório Diário TCE/MA — {DATA}', vars);
  const obsTxt = obs && obs.trim() ? `OBS.: ${obs.trim().toUpperCase()}\n\n` : '';
  const corpo = preencher(cfg.email?.corpo || '', { ...vars, OBS: obsTxt });
  return { para: cfg.email?.destinatarios || [], assunto, corpo };
}

export function nomeArquivoRelatorio(cfg, data) {
  return preencher(cfg.nomeArquivo?.relatorio || 'RELATORIO_DIARIO_TCEMA_{DD_MM_AAAA}.docx', varsData(data));
}
export function nomeArquivoPauta(cfg, data, n) {
  return preencher(cfg.nomeArquivo?.pauta || 'INFORMATIVO_DE_PAUTA_{N}a_SESSAO_ORDINARIA_PLENO_{DD-MM-AAAA}.docx', { ...varsData(data), N: n || 'N' });
}
