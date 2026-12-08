/* =============================================================================
 * dou.js — Diário Oficial da União → e-mail diário do Fanjas Advogados
 *
 * 1. Menção à cliente (busca achatada: o PDF do DOU quebra palavras no meio).
 * 2. Pautas de julgamento da DRJ e do CARF, reordenadas pelo número do item
 *    (o fluxo de texto do PDF se embaralha nas colunas).
 * 3. Assunto padronizado + corpo sem saudação nem fecho.
 * ========================================================================== */

import { norm, achatar, buscarAchatado, buscarRegex, executarBusca, colapsar } from '../core/texto.js';
import { detectarData, formatar, lerDataExtenso } from '../core/datas.js';
import { preencher, varsData } from './comum.js';

// palavras separadas por \s+: em coluna estreita o cabeçalho do órgão quebra em duas linhas
const RE_ORGAO = /(DELEGACIA\s+DE\s+JULGAMENTO\s+DA\s+RECEITA\s+FEDERAL\s+DO\s+BRASIL(?:[ \t]*\n?[ \t]*\d{1,2}(?![ªº°a-z\d]))?|CONSELHO\s+ADMINISTRATIVO\s+DE\s+RECURSOS\s+FISCAIS)/gi;
const RE_TURMA = /^\s*(\d+\s*[ªa]?\s*TURMA[^\n]*)$/gim;
const RE_PERIODO = /Per[ií]odo da Reuni[ãa]o de\s*([\d/]+)\s*a\s*([\d/]+)/i;
const RE_PERIODO_G = /Per[ií]odo da Reuni[ãa]o de\s*([\d/]+)\s*a\s*([\d/]+)/gi;
const RE_DATA_REUNIAO = /Data da Reuni[ãa]o:\s*([\d/]+)/i;
const RE_DATA_REUNIAO_G = /Data da Reuni[ãa]o:\s*([\d/]+)/gi;
const RE_DESCR = /(Pauta (?:ordin[áa]ria |extraordin[áa]ria )?de julgamento [^\n]+(?:\n(?!OBSERVA|DIA\s+\d|Relator|ITEM\s*\||\s*\d+\s*-\s*Processo)[^\n]+){0,4})/i;
const RE_SESSAO = /^\s*(DIA\s+\d+\s*[ºo°]?\s*(?:de|DE)\s+\p{L}+\s+(?:de|DE)\s+\d{4}\s*,?\s*[ÀA]S\s*[\d:h]+\s*(?:HORAS)?)/gimu;
const RE_RELATOR = /^\s*Relator\(a\):\s*(.+?)\s*$/gm;
const RE_ITEM = /(\d+)\s*-\s*Processo\s*n[ºo°]:\s*([\d.\-/]+)\s*-\s*(Recorrente|Embargante|Interessado|Requerente|Contribuinte)\s*:\s*([\s\S]+?)\s*e\s+Interessad[oa]\s*:\s*([^\n]+?)(?=\s*(?:\d+\s*-\s*Processo|Relator\(a\)|DIA\s+\d|OBSERVA[ÇC]|PAUTA DE JULGAMENTO|CONSELHO ADMINISTRATIVO|DELEGACIA DE JULGAMENTO)|[ \t]*\n|[ \t]*$)/gi;
const RE_REPETITIVOS = /(ITEM\s*\|\s*PROCESSO\s*\|\s*ITENS REPETITIVOS[^\n]*)/i;

/** Tira rodapé de assinatura digital, ISSN, número de página e cabeçalho de seção. */
export function limparDou(t) {
  const fora = [
    /Documento assinado digitalmente conforme MP[\s\S]*?ICP-Brasil\./g,
    /Este documento pode ser verificado no endere[çc]o eletr[ôo]nico\s*http:\/\/www\.in\.gov\.br\/autenticidade\.html,\s*pelo c[óo]digo\s*\d+/gi,
    /N[ºo°]\s*\d+,\s*\p{L}+-feira,\s*\d+ de \p{L}+ de \d{4}/giu,
    /ISSN\s*[\d-]+/g,
    /^\s*Se[çc][ãa]o\s*\d\s*$/gim,
    /^\s*\d{1,3}\s*$/gm,
  ];
  // "…RECEITA FEDERAL DO BRASIL" / "06": o número da DRJ sozinho na linha não é número de página
  t = t.replace(/(RECEITA\s+FEDERAL\s+DO\s+BRASIL)[ \t]*\n[ \t]*(\d{1,2})[ \t]*(?=\n)/gi, '$1 $2');
  for (const re of fora) t = t.replace(re, '');
  return t.replace(/\n{3,}/g, '\n\n');
}

export function extrairPautasDou(textoBruto) {
  const texto = limparDou(textoBruto.replace(/\f/g, '\n'));
  const marcas = [...texto.matchAll(RE_PERIODO_G), ...texto.matchAll(RE_DATA_REUNIAO_G)].map((m) => m.index).sort((a, b) => a - b);
  if (!marcas.length) return [];
  const inicios = marcas.map((i) => {
    const k = texto.lastIndexOf('PAUTA DE JULGAMENTO', i);
    return k > 0 && i - k < 900 ? k : i;
  });
  const fins = inicios.slice(1).concat([texto.length]);
  const orgaosPos = [...texto.matchAll(RE_ORGAO)].map((m) => [m.index, colapsar(m[1]).toUpperCase()]);
  const orgaoEm = (pos) => { const v = orgaosPos.filter(([p]) => p < pos); return v.length ? v[v.length - 1][1] : null; };

  const pautas = [];
  inicios.forEach((ini, k) => {
    const fim = fins[k];
    const bloco = texto.slice(ini, fim);
    // turma: só a que aparece depois do último cabeçalho de órgão (a pauta do CARF não herda a turma da DRJ)
    const ultOrgao = orgaosPos.filter(([pp]) => pp < ini).pop();
    const antes = texto.slice(Math.max(0, ini - 1200, ultOrgao ? ultOrgao[0] : 0), ini);
    const turmas = [...antes.matchAll(RE_TURMA)].map((m) => m[1]);
    const periodo = RE_PERIODO.exec(bloco);
    const dataUnica = RE_DATA_REUNIAO.exec(bloco);
    const descr = RE_DESCR.exec(bloco);
    const repet = RE_REPETITIVOS.exec(bloco);
    const sessMarks = [...bloco.matchAll(RE_SESSAO)].map((m) => [m.index, colapsar(m[1])]);
    const relMarks = [...bloco.matchAll(RE_RELATOR)].map((m) => [m.index, m[1].trim()]);
    const ultimo = (marks, pos) => { const v = marks.filter(([p]) => p < pos); return v.length ? v[v.length - 1][1] : null; };

    const itens = [];
    for (const m of bloco.matchAll(RE_ITEM)) {
      const parte = colapsar(m[4]);
      let inter = colapsar(m[5]);
      inter = inter.split(/\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{3,}(?:\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,}){2,}\s*$)/)[0];
      inter = inter.replace(/\s*(Presidente da Turma|\d+ª?\s*TURMA|PAUTA DE JULGAMENTO).*$/i, '').trim();
      if (/^FAZENDA$/i.test(inter)) inter = 'FAZENDA NACIONAL';
      itens.push({ n: +m[1], processo: m[2], papel: m[3].toUpperCase(), parte, interessado: inter, _sessao: ultimo(sessMarks, m.index), _relator: ultimo(relMarks, m.index) });
    }
    if (!itens.length && !periodo && !dataUnica) return;
    itens.sort((a, b) => a.n - b.n);
    let sessaoAtual = sessMarks.length ? sessMarks[0][1] : null;
    let relatorAtual = null;
    for (const it of itens) {
      if (it._sessao) sessaoAtual = it._sessao;
      if (it._relator) relatorAtual = it._relator;
      it.sessao = sessaoAtual; it.relator = relatorAtual;
      delete it._sessao; delete it._relator;
    }
    const sessoes = [];
    const vistas = new Map();
    for (const it of itens) {
      const ch = it.sessao || '(sessão não identificada)';
      if (!vistas.has(ch)) { vistas.set(ch, { sessao: ch, itens: [] }); sessoes.push(vistas.get(ch)); }
      vistas.get(ch).itens.push(it);
    }
    const nums = itens.map((i) => i.n);
    const max = nums.length ? Math.max(...nums) : 0;
    const faltando = [];
    for (let i = 1; i <= max; i++) if (!nums.includes(i)) faltando.push(i);
    pautas.push({
      orgao: orgaoEm(ini), turma: turmas.length ? turmas[turmas.length - 1].toUpperCase().trim() : null,
      periodo: periodo ? `${periodo[1]} a ${periodo[2]}` : (dataUnica ? dataUnica[1] : null),
      descricao: descr ? colapsar(descr[1]) : null,
      itensRepetitivos: repet ? colapsar(repet[1]) : null,
      sessoes, totalItens: itens.length, itensFaltando: faltando,
    });
  });
  return pautas;
}

/** Transcrição de uma pauta no gabarito do e-mail (sem o bloco de OBSERVAÇÕES). */
export function transcreverPauta(p) {
  const L = [];
  if (p.orgao) L.push(p.orgao);
  L.push('');
  if (p.turma) L.push(p.turma);
  L.push('PAUTA DE JULGAMENTO');
  L.push('');
  if (p.periodo) L.push(`Período da Reunião de ${p.periodo}`);
  if (p.descricao) L.push(p.descricao);
  if (p.itensRepetitivos) { L.push(''); L.push(p.itensRepetitivos); }
  for (const s of p.sessoes) {
    L.push('');
    if (s.sessao && !s.sessao.startsWith('(')) L.push(s.sessao);
    let rel = null;
    for (const it of s.itens) {
      if (it.relator !== rel) { rel = it.relator; L.push(''); if (rel) L.push(`Relator(a): ${rel}`); }
      L.push(`${it.n} - Processo nº: ${it.processo} - ${it.papel.charAt(0) + it.papel.slice(1).toLowerCase()}: ${it.parte} e Interessado: ${it.interessado}`);
    }
  }
  return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function buscarClienteDou(doc, cfg) {
  const res = { achados: [], possiveis: [], homonimos: [] };
  for (const c of cfg.clientes || []) {
    const termos = [...new Set([c.nome, c.cnpj, ...(c.variantes || [])].filter(Boolean))];
    for (const t of termos) {
      for (const h of buscarAchatado(doc, t, { contexto: 400 })) res.achados.push({ cliente: c.nome, termo: t, p: h.p, i: h.i, linha: doc.linhas[h.i]?.texto?.trim() || '', trecho: h.trecho, alertaImediato: !!c.alertaImediato });
    }
  }
  for (const f of cfg.alvosFracos || []) {
    for (const h of buscarRegex(doc, f.regex, { contexto: 200 }).slice(0, 60)) res.possiveis.push({ rotulo: f.rotulo, p: h.p, i: h.i, trecho: h.trecho });
  }
  for (const h of cfg.homonimos || []) {
    const hits = buscarAchatado(doc, h.nome.slice(0, 32), { contexto: 200 });
    if (hits.length) res.homonimos.push({ ...h, hits: hits.map((x) => ({ p: x.p, i: x.i, trecho: x.trecho })) });
  }
  // dedup por posição
  const v = new Set();
  res.achados = res.achados.filter((a) => { const k = `${a.cliente}|${a.p}|${a.i}`; if (v.has(k)) return false; v.add(k); return true; });
  return res;
}

export function analisarDou(doc, cfg, opt = {}) {
  const cabeca = doc.paginas.slice(0, 2).join('\n');
  const data = opt.data || lerDataExtenso(cabeca) || detectarData(cabeca) || null;
  const situacao = opt.situacao || 'publicado';
  const cliente = buscarClienteDou(doc, cfg);
  const pautas = situacao === 'naoPublicado' ? [] : extrairPautasDou(doc.texto);
  const personalizadas = [];
  for (const b of cfg.buscas || []) personalizadas.push(...executarBusca(doc, b));
  const r = { tipo: 'dou', data, situacao, cliente, pautas, personalizadas, avisos: [] };
  const temMencao = cliente.achados.length > 0;
  const temPauta = pautas.length > 0;
  if (situacao === 'publicado' && !temPauta) r.avisos.push('Nenhuma pauta de julgamento encontrada. O DOU tem pauta quase todo dia: confirme que a edição INTEIRA foi carregada (não só o sumário) antes de usar "sem matéria relevante".');
  for (const p of pautas) if (p.itensFaltando.length) r.avisos.push(`${p.orgao || 'Pauta'} — ${p.turma || ''}: itens não capturados ${p.itensFaltando.join(', ')} — conferir no PDF/HTML do in.gov.br.`);
  if (cliente.homonimos.length) r.avisos.push(`Homônimo na edição (NÃO é a cliente): ${cliente.homonimos.map((h) => `${h.nome} (CNPJ ${h.cnpj})`).join('; ')}. Confira o CNPJ antes de afirmar menção.`);
  r.email = montarEmailDou(cfg, r, opt);
  r.resumo = { mencao: temMencao, pautas: pautas.length, itens: pautas.reduce((s, p) => s + p.totalItens, 0), possiveis: cliente.possiveis.length };
  return r;
}

/** Descreve onde cada menção à cliente aparece (pauta/item/processo ou página e linha). */
export function descreverMencoes(r) {
  const out = [];
  const vistos = new Set();
  for (const a of r.cliente.achados) {
    let desc = null;
    const alvo = achatar(a.termo);
    for (const p of r.pautas) {
      for (const s of p.sessoes) for (const it of s.itens) {
        if (achatar(`${it.parte} ${it.interessado} ${it.processo}`).includes(alvo)) {
          desc = `${(p.orgao || 'Pauta').replace('DELEGACIA DE JULGAMENTO DA RECEITA FEDERAL DO BRASIL', 'DRJ')}${p.turma ? ' — ' + p.turma : ''}, pauta de julgamento (${p.periodo || 's/ período'}), item ${it.n}, Processo nº ${it.processo} (${it.papel.toLowerCase()})`;
        }
      }
    }
    if (!desc) desc = `p. ${a.p}: "${colapsar(a.linha || a.trecho).slice(0, 180)}"`;
    if (!vistos.has(desc)) { vistos.add(desc); out.push(desc); }
  }
  return out;
}

export function montarEmailDou(cfg, r, opt = {}) {
  const vars = varsData(r.data);
  const A = cfg.assuntos || {};
  const temMencao = r.cliente.achados.length > 0;
  const temPauta = r.pautas.length > 0;
  let assunto;
  if (r.situacao === 'naoPublicado') assunto = A.naoPublicado;
  else if (r.situacao === 'emAtraso') assunto = A.emAtraso;
  else if (temPauta && temMencao) assunto = A.pautaComMencao;
  else if (temPauta) assunto = A.pautaSemMencao;
  else assunto = A.semPauta;
  assunto = preencher(assunto || '', vars);

  const L = [];
  if (r.situacao === 'naoPublicado') {
    L.push(cfg.linhas?.naoPublicado || '');
  } else {
    if (r.situacao === 'emAtraso') L.push(`Edição de ${formatar(r.data, 'DD/MM/AAAA')} não publicada na data e disponibilizada no in.gov.br somente em ${opt.dataAcesso || formatar(opt.hoje, 'DD/MM/AAAA') || '__/__/____'}.`, '');
    if (temMencao) {
      const onde = descreverMencoes(r).join('; ');
      L.push(preencher(cfg.linhas?.comMencao || '**Menção à cliente nesta edição:** {ONDE}', { ONDE: onde }));
    } else {
      L.push(cfg.linhas?.semMencao || 'Sem menções à cliente nesta edição.');
    }
    if (cfg.transcreverPautas !== false) for (const p of r.pautas) { L.push(''); L.push(transcreverPauta(p)); }
  }
  return { para: cfg.destinatarios || [], assunto, corpo: L.join('\n').trim(), anexo: preencher(cfg.fonte?.nomeArquivo || '{AAAA.MM.DD} DOU.pdf', vars) };
}
