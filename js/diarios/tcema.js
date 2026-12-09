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
import { separarPublicacoes, publicacaoDaLinha, semDocumento } from './tcema-estrutura.js';

/** Ponto de partida da Situação: o dispositivo, cortado no fim de frase perto de 700 caracteres. */
export function resumirDispositivo(d, max = 700) {
  const s = colapsar(d);
  if (s.length <= max) return s;
  const corte = s.lastIndexOf('. ', max);
  return (corte > 200 ? s.slice(0, corte + 1) : s.slice(0, max) + '…') + ' [continua no texto publicado]';
}

/* --------------------------------------------- município como ENTE (não sobrenome) */

const ENTE_PALAVRAS = new Set(('MUNICIPIO MUNICIPAL MUNICIPIOS PREFEITURA CAMARA PREFEITO PREFEITA GABINETE FUNDO SECRETARIA INSTITUTO ENTE ENTIDADE '
  + 'JURISDICIONADO JURISDICIONADA ORIGEM AUTARQUIA SERVICO CONSORCIO PREVIDENCIA SAUDE EDUCACAO ASSISTENCIA SOCIAL PM CM SAAE VEREADORES '
  + 'ADMINISTRACAO FINANCAS OBRAS INFRAESTRUTURA AMBIENTE AGRICULTURA CULTURA ESPORTE ESPORTES LAZER GOVERNO PLANEJAMENTO TRANSPORTE TRANSPORTES '
  + 'SERVIDORES PUBLICOS GESTAO FAZENDA TRIBUTOS JUVENTUDE MULHER HABITACAO SANEAMENTO TURISMO COMUNICACAO CONTROLE PROCURADORIA DEFESA SEGURANCA '
  + 'PESCA TRABALHO RENDA DIREITOS CRIANCA IDOSO INTERNO URBANISMO DESENVOLVIMENTO ECONOMICO HOSPITAL MATERNIDADE ESCOLA EDUCACIONAL POLICLINICA '
  + 'FUNDEB FMS FME FMAS IPM ORGAO UNIDADE').split(' '));

/**
 * Ocorrência de município é forte quando o nome aparece como ENTE — "Prefeitura Municipal de X",
 * "Câmara Municipal X", "Ente: X", "X/MA", linha de tabela — e não como pedaço de outro nome
 * ("Sucupira do Riachão" ≠ Riachão; "Mayco Murilo Pinheiro" ≠ Pinheiro).
 * Com { lista: true } (publicação que enumera municípios), aceita também item de lista "A, X e B".
 */
export function municipioComoEnte(doc, i, termo, { lista = false } = {}) {
  const t = norm(termo);
  const L = doc.linhas;
  const ini = (L[i - 1]?.norm || '').length + 2;
  const fim = ini + (L[i]?.norm || '').length;
  const janela = `${L[i - 1]?.norm || ''} \n${L[i]?.norm || ''} ${L[i + 1]?.norm || ''}`;
  const re = new RegExp(`\\b${escapar(t)}\\b`, 'g');
  let m;
  while ((m = re.exec(janela))) {
    if (m.index < ini || m.index >= fim) continue; // só a ocorrência que começa na linha do acerto
    const antes = janela.slice(0, m.index).replace(/\s+$/, '');
    const depois = janela.slice(m.index + t.length);
    const c = /(?:^|\s)(DE|DO|DA|EM)$/.exec(antes);
    if (c) {
      const anterior = antes.slice(0, c.index).trim().split(/[\s,.;:()/–-]+/).pop() || '';
      if (ENTE_PALAVRAS.has(anterior)) return true;
      continue;
    }
    const ult = antes.split(/\s+/).pop() || '';
    if (/^(MUNICIPAL|PM|CM)$/.test(ult)) return true;
    if (/(MUNICIPIO|ENTE|ENTIDADE|JURISDICIONAD[OA]|ORIGEM|ORGAO|UNIDADE GESTORA)\s*:\s*$/.test(antes)) return true;
    const semNomeAntes = !ult || !/^[A-Z]{2,}$/.test(ult) || ENTE_PALAVRAS.has(ult);
    if (/^\s*(?:\/|-|–)\s*MA\b/.test(depois) && semNomeAntes) return true;
    const linhaInicio = /(?:^|\n)\s*(?:\d{1,3}\s*[-–.)]?\s*)?$/.test(antes);
    if (linhaInicio && /^\s*(?:[-–]\s*MA\b)?\s*[\d(]/.test(depois)) return true;
    if (lista && (linhaInicio || /,$/.test(antes) || /\sE$/.test(antes)) && /^\s*(?:,|\sE\s|$|\n|\d|\(|\.|;)/.test(depois)) return true;
  }
  return false;
}
function escapar(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

const RE_PESSOAL = /\b(APOSENTADORIA|PENSAO|PENSOES|ADMISSAO|ATOS? DE PESSOAL|REFORMA\b|TRANSFERENCIA PARA A RESERVA|REVISAO DE PROVENTOS|ABONO DE PERMANENCIA)\b/;
const RE_INSTITUCIONAL = /\b(RECESSO|PONTO FACULTATIVO|EXPEDIENTE|PRAZOS?\s+PROCESSUA|SUSPENS[AO]+O?\s+D[OE]S?\s+PRAZO|CONVOCACAO PARA EXERCER|REGIMENTO INTERNO|REGIME TRANSITORIO)/;
const TIPOS_LISTAGEM = /^(ALERTA|RESULTADO|PORTARIA|RESOLUC|ATO\b|ORDEM|OUTROS|EXTRATO|INSTRUC|AVISO)/;

function fmtTitulo(ent) {
  const n = norm(ent);
  const m = /(CAMARA MUNICIPAL|PREFEITURA MUNICIPAL|PREFEITURA|MUNICIPIO|GABINETE DO PREFEITO|FUNDO MUNICIPAL [A-Z ]+?|SECRETARIA MUNICIPAL [A-Z ]+?|INSTITUTO [A-Z ]+?)\s+(?:DE|DO|DA)\s+([A-Z][A-Z' -]{2,40}?)(?=\s*(?:\/|-|–|,|\(|$|\bMA\b))/.exec(n);
  if (!m) return null;
  const mun = m[2].trim();
  if (/^CAMARA/.test(m[1])) return { tipo: 'CAMARA', mun };
  if (/^(FUNDO|SECRETARIA|INSTITUTO)/.test(m[1])) return { tipo: 'OUTRO', ente: m[1], mun };
  return { tipo: 'MUNICIPIO', mun };
}

/** Título da entrada: entidade publicada > município que acertou > ente do gestor. */
function tituloDaPublicacao(pub, municipiosHit, gestoresHit, cfg) {
  const nomeOficial = (munN) => {
    const c = (cfg.municipios || []).find((m) => [m.nome, ...(m.variantes || [])].some((v) => norm(v) === munN));
    return (c ? c.nome : munN).toUpperCase();
  };
  const ent = pub.campos?.entidade || '';
  const f = ent && fmtTitulo(ent);
  if (f) {
    const mun = nomeOficial(f.mun);
    if (f.tipo === 'CAMARA') return `CÂMARA MUNICIPAL DE ${mun}/MA`;
    if (f.tipo === 'OUTRO') return `${f.ente} DE ${mun}/MA`;
    return `MUNICÍPIO DE ${mun}/MA`;
  }
  if (municipiosHit.length) {
    const M = norm(municipiosHit[0].nome);
    const n = pub.norm;
    const nome = municipiosHit[0].nome.toUpperCase();
    if (new RegExp(`CAMARA MUNICIPAL DE ${escapar(M)}\\b`).test(n)) return `CÂMARA MUNICIPAL DE ${nome}/MA`;
    return `MUNICÍPIO DE ${nome}/MA`;
  }
  if (gestoresHit.length) {
    const e = gestoresHit[0].ente || '';
    const m = /^(PM|CM|PREFEITURA|C[ÂA]MARA)\s+(?:MUNICIPAL\s+DE\s+)?(.+)$/i.exec(e);
    if (m) return (/^(CM|C)/i.test(m[1]) ? 'CÂMARA MUNICIPAL DE ' : 'MUNICÍPIO DE ') + m[2].toUpperCase().replace(/\/MA$/, '') + '/MA';
    if (e) return e.toUpperCase();
  }
  if (ent) return colapsar(ent).toUpperCase();
  return 'ENTE A IDENTIFICAR';
}

/**
 * Analisa o diário do TCE/MA.
 * @returns {object} resultado com publicações separadas, ocorrências, entradas sugeridas, pautas e e-mail
 */
export function analisarTcema(doc, cfg, opt = {}) {
  const cabeca = doc.paginas.slice(0, 2).join('\n');
  const mEd = /EDI[ÇC][ÃA]O\s*N[º°.]*\s*(\d+(?:\/\d{4})?)/iu.exec(cabeca);
  const data = opt.data || detectarData(cabeca) || null;
  const est = separarPublicacoes(doc);
  const pubs = est.publicacoes;
  const r = {
    tipo: 'tcema', data, edicao: mEd ? mEd[1] : '', blocos: pubs.filter((p) => p.processo).length, paginas: doc.paginas.length,
    publicacoes: pubs.map(resumoPublicacao), secoes: est.regioes.map((g) => ({ orgao: g.orgao, tipo: g.tipo, p: doc.linhas[g.ini]?.p, total: pubs.filter((p) => p.inicio >= g.ini && p.inicio < g.fim).length })),
    ocorrencias: [], quaseAcertos: [], sinalizar: [], entradas: [], foraDeBloco: [], pauta: null, pautas: [], avisos: [],
  };
  const armadilhas = (cfg.armadilhas || []).map((a) => ({ ...a, n: norm(a.aparece) }));

  const registrar = (hits, meta) => {
    for (const h of hits) {
      const linhaN = doc.linhas[h.i]?.norm || norm(h.trecho);
      const viz = `${doc.linhas[h.i - 1]?.norm || ''} ${linhaN} ${doc.linhas[h.i + 1]?.norm || ''}`;
      const arm = armadilhas.find((a) => a.n && (linhaN.includes(a.n) || viz.includes(a.n)) && armadilhaCobre(a.n, meta.termo));
      const pub = publicacaoDaLinha(pubs, h.i);
      const oc = {
        ...meta, p: h.p, i: h.i, trecho: h.trecho, linha: h.linha || doc.linhas[h.i]?.texto?.trim() || '',
        bloco: pub ? pub.k : null, processo: pub ? (pub.processo || pub.processoCitado || null) : null,
        armadilha: arm ? arm.naoConfundir : null,
      };
      if (pub?.itensAta?.length) {
        const it = [...pub.itensAta].reverse().find((x) => x.i <= h.i);
        if (it) { oc.itemAta = pub.itensAta.indexOf(it); oc.processo = it.processo; }
      }
      if (meta.categoria === 'municipio') oc.forte = municipioComoEnte(doc, h.i, meta.termo, { lista: !!pub && !pub.processo && /\bMUNICIPIOS\b/.test(pub.norm.slice(0, 4000)) });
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
    if (/\/\d{4}$/.test(num)) {
      const [a, b] = num.split('/');
      registrar(buscarRegex(doc, `\\b${Number(a)}\\s*\\/\\s*${b}\\b`), { categoria: 'processo', rotulo: `Proc. ${num}`, termo: num, ref: pr });
    } else registrar(buscarRegex(doc, `\\b${num}\\b`).slice(0, 40), { categoria: 'processoSemAno', rotulo: `Proc. ${num} (sem ano — conferir contexto)`, termo: num, ref: pr });
  }
  // --- 5. buscas personalizadas
  for (const b of cfg.buscas || []) registrar(executarBusca(doc, b), { categoria: b.categoria === 'carteira' ? 'carteira' : 'personalizada', rotulo: b.rotulo || b.termo, termo: b.termo, ref: b, alerta: b.alerta });

  // dedup (mesma linha, mesmo rótulo)
  const vistos = new Set();
  r.ocorrencias = r.ocorrencias.filter((o) => { const k = `${o.categoria}|${o.rotulo}|${o.i}`; if (vistos.has(k)) return false; vistos.add(k); return true; });

  // --- 6. segunda passada por token raro: só quando outro pedaço do mesmo nome está por perto
  const STOP = new Set(['DE', 'DA', 'DO', 'DOS', 'DAS', 'E']);
  for (const g of [...(cfg.gestores || []), ...(cfg.responsaveisPorAdvogado || [])]) {
    const nomes = [g.nome, ...(g.variantes || [])];
    const todos = nomes.map(norm);
    const pedacos = new Set(nomes.flatMap((n) => norm(n).split(' ')).filter((w) => w.length >= 3 && !STOP.has(w)));
    const toks = new Set();
    for (const nm of nomes) tokensRaros(nm, cfg.sobrenomesComuns || []).forEach((t) => toks.add(t));
    for (const t of toks) {
      const re = new RegExp(`\\b${t}\\b`);
      const hits = [];
      for (const l of doc.linhas) {
        if (!re.test(l.norm)) continue;
        const viz = doc.linhas.slice(Math.max(0, l.i - 1), l.i + 2).map((x) => x.norm).join(' ');
        if (todos.some((nm) => viz.includes(nm))) continue; // já é acerto pleno
        const outros = [...pedacos].filter((w) => w !== t && new RegExp(`\\b${w}\\b`).test(viz));
        if (!outros.length) continue;
        hits.push(l);
      }
      if (!hits.length) continue;
      r.quaseAcertos.push({
        gestor: g.nome, token: t, total: hits.length, comum: hits.length > 40,
        hits: hits.slice(0, 40).map((l) => {
          const arm = armadilhas.find((a) => a.n && l.norm.includes(a.n));
          return { p: l.p, i: l.i, trecho: contextoLinhas(doc, l.i, 1, 1), armadilha: arm ? arm.naoConfundir : null };
        }),
      });
    }
  }

  // --- 7. entradas sugeridas (uma por publicação; em ata, uma por processo citado)
  const grupos = new Map();
  for (const o of r.ocorrencias) {
    if (o.armadilha) continue;
    if (o.categoria === 'municipio' && !o.forte) continue;
    if (o.categoria === 'personalizada' || o.categoria === 'processoSemAno') continue;
    if (o.bloco == null) { r.foraDeBloco.push(o); continue; }
    const k = o.itemAta != null ? `${o.bloco}:${o.itemAta}` : `${o.bloco}`;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(o);
  }
  // atos do Tribunal que mexem em prazo/expediente (recesso, ponto facultativo, convocação…)
  for (const pub of pubs) {
    if (!/PRESIDENCIA|PLENO/.test(norm(pub.orgao)) || !/^(PORTARIA|RESOLUC|INSTRUC|ATO)/.test(norm(pub.tipo))) continue;
    const topo = norm(pub.raw.slice(0, 4).join(' '));
    if (RE_INSTITUCIONAL.test(topo) && !/FERIAS|DIARIAS|AFASTAMENTO|ABONO|GRATIFICA|NOMEACAO|EXONERACAO|FISCAIS DO CONTRATO/.test(topo) && !grupos.has(`${pub.k}`)) grupos.set(`${pub.k}`, []);
  }
  const adv = (cfg.advogados || []);
  const camarasCarteira = new Set((cfg.gestores || []).map((g) => /^(?:CM|C[ÂA]MARA(?: MUNICIPAL)?(?: DE)?)\s+(.+)$/i.exec(g.ente || '')).filter(Boolean).map((m) => norm(m[1])));
  const chaves = [...grupos.keys()].sort((a, b) => parseFloat(a.replace(':', '.')) - parseFloat(b.replace(':', '.')));
  for (const chave of chaves) {
    const ocs = grupos.get(chave);
    const [kPub, kItem] = chave.split(':').map(Number);
    const pub = pubs[kPub];
    const itemAta = Number.isFinite(kItem) ? pub.itensAta[kItem] : null;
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
    const institucional = !ocs.length;
    if (institucional) portas.push('ato do Tribunal');

    const tipoN = norm(pub.tipo);
    const listagem = !itemAta && !pub.processo && TIPOS_LISTAGEM.test(tipoN || norm(pub.titulo));

    let marcador = '';
    if (!gestoresHit.length && (advHit.length || respAdv.length)) {
      const nomes = advHit.length ? advHit : adv.filter((a) => /Adriana Santos/i.test(a.nome));
      const lista = nomes.map((a) => `${a.tratamento ? a.tratamento + ' ' : ''}${a.nome.toUpperCase()}`).join(' E ');
      const plural = nomes.length > 1;
      marcador = `(NÃO ESTÁ NA LISTA, MAS POSSUI O NOME ${plural ? 'DOS(AS)' : 'DA'} ${lista} COMO PROCURADOR${plural ? 'ES' : 'A'} CONSTITUÍD${plural ? 'OS' : 'A'})`.replace('DA DR. ', 'DO DR. ');
    } else if (!gestoresHit.length && municipiosHit.length && !listagem) {
      marcador = '(MUNICÍPIO DA CARTEIRA — RESPONSÁVEL INDICADO NÃO CONSTA DA NOSSA LISTA: VERIFICAR)';
    }

    const statusGestores = [...gestoresHit.map((g) => ({ nome: g.nome, cargo: g.cargo, situacao: g.situacao })), ...respAdv.map((g) => ({ nome: g.nome, cargo: g.cargo, situacao: g.situacao || 'atual' }))];
    const anot = statusGestores.map((g) => {
      const rot = g.situacao === 'ex' ? `ex-${(g.cargo || 'gestor').replace(/^ex-/i, '')}` : `${g.cargo || 'gestor'}${g.situacao === 'atual' ? ' atual' : ''}`;
      return `${g.nome} (${rot})`;
    });
    let responsavel = semDocumento(pub.campos.responsavel || '');
    if (!responsavel && anot.length) responsavel = anot.join(', ');
    const exercicio = (pub.campos.exercicio || '').replace(/[.;]\s*$/, '');
    if (exercicio && responsavel && !/exerc/i.test(responsavel)) responsavel += ` — Exercício ${exercicio}`;

    const temEx = statusGestores.length > 0 && statusGestores.every((g) => g.situacao === 'ex');
    let titulo, situacaoOriginal, processo = pub.processo, decisorio = pub.numeroAto, natureza = pub.campos.natureza || '';
    if (itemAta) {
      // trecho da ata entre este processo e o próximo
      const prox = pub.itensAta[kItem + 1];
      const ls = doc.linhas.slice(itemAta.i, prox ? prox.i + 1 : Math.min(pub.fim, itemAta.i + 25)).map((x) => x.texto);
      situacaoOriginal = colapsar(ls.join(' '));
      processo = itemAta.processo;
      decisorio = `ATA — ${colapsar(pub.raw[0]).slice(0, 120)}`;
      titulo = tituloDaPublicacao({ ...pub, campos: {}, norm: norm(situacaoOriginal) }, municipiosHit, gestoresHit, cfg);
      natureza = /APRECIACAO DA LEGALIDADE DOS ATOS DE PESSOAL/.test(norm(situacaoOriginal)) ? 'Ato de pessoal (citado em ata)' : 'Citado em ata de sessão';
    } else if (listagem) {
      titulo = colapsar(pub.numeroAto || pub.titulo).toUpperCase();
      const linhasMun = [];
      for (const o of ocs.filter((x) => x.categoria === 'municipio')) {
        const ctx = colapsar([doc.linhas[o.i - 1], doc.linhas[o.i], doc.linhas[o.i + 1]].filter(Boolean).map((x) => x.texto).join(' '));
        linhasMun.push(`${o.rotulo}: …${ctx.slice(0, 180)}…`);
      }
      const ementaAto = colapsar(pub.raw.slice(1, 4).join(' ')).slice(0, 260);
      situacaoOriginal = [ementaAto, ...[...new Set(linhasMun)]].join('\n');
      processo = pub.processoCitado || '';
      natureza = pub.tipo || 'Publicação';
    } else {
      titulo = tituloDaPublicacao(pub, municipiosHit, gestoresHit, cfg);
      situacaoOriginal = pub.dispositivo;
    }
    if (institucional) titulo = colapsar(pub.numeroAto || pub.titulo).toUpperCase();

    // fraca (aparece, mas desmarcada): ato de pessoal, citação em ata, portaria/extrato administrativo só por município
    const soMunicipio = portas.length === 1 && portas[0] === 'municipio';
    const pessoal = RE_PESSOAL.test(norm(`${natureza} ${pub.campos.especie || ''} ${pub.ementa || ''}`.slice(0, 400)));
    let incluir = true;
    let motivoFora = '';
    if (itemAta) { incluir = false; motivoFora = 'Processo citado dentro de ata de sessão — a decisão sai publicada à parte.'; }
    else if (pessoal && soMunicipio) { incluir = false; motivoFora = 'Ato de pessoal (aposentadoria/pensão/admissão) só pelo município.'; }
    else if (soMunicipio && /SECRETARIA DE GESTAO/.test(norm(pub.orgao)) && /^(PORTARIA|EXTRATO|OUTROS|ATO)/.test(tipoN)) { incluir = false; motivoFora = 'Ato administrativo interno do Tribunal que só cita o município.'; }
    else if (soMunicipio && /^CÂMARA MUNICIPAL DE /.test(titulo) && !/^EDITA/.test(tipoN) && !/^EDITAL/.test(norm(decisorio || '')) && !camarasCarteira.has(norm(titulo.replace(/^CÂMARA MUNICIPAL DE /, '').replace(/\/MA$/, '')))) {
      incluir = false; motivoFora = 'Câmara Municipal que não está na carteira (o cliente é a Prefeitura). Marque se for do interesse.';
    }

    const termos = [...new Set(ocs.map((o) => o.termo).filter(Boolean))];
    r.entradas.push({
      id: `e${chave.replace(':', '_')}`, bloco: kPub, itemAta: itemAta ? kItem : null, p: itemAta ? doc.linhas[itemAta.i].p : pub.p, pFim: pub.pFim,
      inicio: itemAta ? itemAta.i : pub.inicio, fim: pub.fim, iDecisorio: itemAta ? null : pub.iDecisorio,
      orgao: pub.orgao, tipoPublicacao: pub.tipo, titulo,
      processo, natureza, responsavel, relator: semDocumento(pub.campos.relator || pub.relatorGrupo || ''), exercicio,
      decisorio, ementa: pub.ementa, situacao: resumirDispositivo(situacaoOriginal), exGestor: temEx, obs: '', situacaoOriginal, textoBloco: itemAta ? situacaoOriginal : pub.texto,
      marcador, portas, statusGestores, anotacoes: anot, termos, advogados: pub.advogados,
      processosMonitorados: procHit.map((p) => p.numero), incluir, motivoFora,
      obsInterna: procHit.length ? `Processo monitorado (${procHit.map((p) => `${p.numero}${p.obs ? ': ' + p.obs : ''}`).join('; ')})` : '',
    });
  }

  // --- 8. pautas de sessão
  r.pautas = est.pautas.map((pt) => montarPauta(doc, pt, pubs, grupos, r));
  r.pauta = r.pautas.find((p) => p.nossos.length) || r.pautas[0] || null;

  // --- 9. e-mail
  r.email = montarEmailTcema(cfg, data, opt.obs || '', r);
  r.resumo = {
    entradas: r.entradas.length,
    publicacoes: pubs.length,
    ocorrencias: r.ocorrencias.length,
    municipiosFracos: r.ocorrencias.filter((o) => o.categoria === 'municipio' && !o.forte && !o.armadilha).length,
    armadilhas: r.ocorrencias.filter((o) => o.armadilha).length,
    quaseAcertos: r.quaseAcertos.reduce((s, q) => s + q.total, 0),
    pauta: r.pautas.reduce((s, p) => s + p.nossos.length, 0),
  };
  return r;
}

/** A armadilha só vale para o termo que ela imita (ex.: "Mayco Murilo Pinheiro" × município de Pinheiro). */
function armadilhaCobre(armN, termo) {
  const t = norm(termo || '');
  if (!t) return true;
  return armN.includes(t) || t.split(' ').some((w) => w.length >= 4 && armN.includes(w));
}

function resumoPublicacao(p) {
  return {
    k: p.k, orgao: p.orgao, tipo: p.tipo, inicio: p.inicio, fim: p.fim, p: p.p, pFim: p.pFim, iDecisorio: p.iDecisorio,
    processo: p.processo || p.processoCitado || '', numeroAto: p.numeroAto, titulo: p.titulo,
    entidade: p.campos.entidade || '', responsavel: semDocumento(p.campos.responsavel || ''), natureza: p.campos.natureza || '',
    item: p.item, pauta: p.pauta ?? null, itensAta: p.itensAta ? p.itensAta.length : 0,
  };
}

function montarPauta(doc, pt, pubs, grupos, r) {
  const itens = pt.itens.map((k) => pubs[k]);
  const nossos = itens.filter((b) => grupos.has(`${b.k}`)).map((b) => {
    const e = r.entradas.find((x) => x.bloco === b.k);
    return {
      processo: b.processo, item: b.item, natureza: [b.campos.natureza, b.campos.especie].filter(Boolean).join(' — '), exercicio: b.campos.exercicio || '',
      responsavel: e ? e.responsavel : semDocumento(b.campos.responsavel || ''), relator: semDocumento(b.campos.relator || b.relatorGrupo || ''),
      objeto: b.campos.objeto || colapsar([b.campos.entidade, b.campos.observacao].filter((x) => x && x !== '-').join(' — ')).slice(0, 400) || colapsar(b.raw.slice(1, 6).join(' ')).slice(0, 400),
      titulo: e ? e.titulo : '', marcador: e ? e.marcador : '', p: b.p, advogados: b.advogados, inicio: b.inicio, fim: b.fim, k: b.k,
    };
  });
  for (const e of r.entradas) if (itens.some((b) => b.k === e.bloco)) { e.naPauta = true; e.incluir = false; e.motivoFora = 'Item de pauta — vai no Informativo de Pauta.'; }
  const dataSessao = lerDataExtenso(pt.cabecalho) || lerData(pt.cabecalho);
  const fim = itens.length ? Math.max(...itens.map((b) => b.fim)) : pt.linha;
  return { linha: pt.linha, p: pt.p, inicio: pt.linha, fim, numero: pt.numero, tipo: pt.tipo, orgao: pt.orgao, data: dataSessao, totalProcessos: itens.length, nossos, termosCarteira: [...new Set(nossos.flatMap((x) => r.entradas.find((e) => e.bloco === x.k)?.termos || []))] };
}

/** Uma linha por entrada marcada — para quem usa {ITENS} no corpo do e-mail. */
export function linhasItensTcema(r) {
  if (!r?.entradas) return '';
  return r.entradas.filter((e) => e.incluir).map((e) => {
    const proc = e.processo ? `Proc. ${e.processo} - ` : '';
    const ente = e.titulo.replace(/^MUNICÍPIO DE /, 'PM ').replace(/^CÂMARA MUNICIPAL DE /, 'CM ').replace(/\/MA$/, '');
    return `${ente} - ${proc}${e.decisorio || e.natureza || ''}`.replace(/\s+-\s*$/, '');
  }).join('\n');
}

export function montarEmailTcema(cfg, data, obs = '', r = null) {
  const vars = { ...varsData(data), DATA: formatar(data, 'DD/MM/AAAA'), ITENS: linhasItensTcema(r) };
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
