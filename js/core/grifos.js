/* =============================================================================
 * grifos.js — as "provas" da análise: de onde saiu cada coisa do e-mail/relatório
 *
 * Para cada diário, transforma o resultado da análise numa lista de provas:
 *   { id, grupo, rotulo, titulo, detalhe, estado, p, ini, fim, termos, pontos, chaves, ref }
 *     estado  'usado'    vai para o e-mail / relatório          (colchete vermelho)
 *             'conferir' achado que pede um olho humano            (colchete âmbar)
 *             'fora'     achado que ficou de fora de propósito     (colchete cinza)
 *             'neutro'   só a separação das publicações            (contorno fino)
 *     ini..fim linhas do documento (índices de doc.linhas) que formam a publicação
 *     termos   palavras que dispararam o achado — grifadas em amarelo
 *     pontos   [{ i, termo }] grifos em linhas específicas
 *     chaves   linhas inteiras grifadas (título, decisório, cabeçalho da pauta)
 *
 * Tudo aqui é puro (sem DOM): roda no navegador, no Termux e nos testes.
 * ========================================================================== */

import { achatarComMapa, achatar, norm } from './texto.js';

const RE_MOLDURA_TCE = /^(PAGINA \d+ DE \d+|TRIBUNAL DE CONTAS DO ESTADO DO MARANHAO DIARIO OFICIAL ELETRONICO\b.*)$/;

const curto = (s, n = 70) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const valido = (i, doc) => Number.isInteger(i) && i >= 0 && i < doc.linhas.length;

function prova(doc, o) {
  const ini = valido(o.ini, doc) ? o.ini : (valido(o.pontos?.[0]?.i, doc) ? o.pontos[0].i : 0);
  let fim = valido(o.fim, doc) ? o.fim : ini;
  if (fim < ini) fim = ini;
  return {
    estado: 'usado', termos: [], pontos: [], chaves: [], detalhe: '', ...o,
    ini, fim, p: doc.linhas[ini]?.p ?? o.p ?? 1, pFim: doc.linhas[fim]?.p ?? o.p ?? 1,
  };
}

/** Primeira linha, a partir de `de`, cujo texto achatado contém `alvo` (até `max` linhas). */
export function acharLinha(doc, alvo, de = 0, max = 400, para = 1) {
  const a = achatar(alvo);
  if (!a) return -1;
  for (let k = 0, i = de; k < max && i >= 0 && i < doc.linhas.length; k++, i += para) {
    if (achatar(doc.linhas[i].texto).includes(a)) return i;
    const prox = doc.linhas[i + 1];
    if (prox && achatar(doc.linhas[i].texto + prox.texto).includes(a) && !achatar(prox.texto).includes(a)) return i;
  }
  return -1;
}

/* ================================================================ por aba */

function provasTcema(doc, r) {
  const out = [];
  const entradas = r.entradas || [];
  entradas.forEach((e, n) => {
    if (!valido(e.inicio, doc)) return;
    const ata = e.itemAta != null;
    const ultima = (e.fim ?? e.inicio + 1) - 1; // e.fim é exclusivo: aponta para o começo da publicação seguinte
    const fim = ata ? Math.min(ultima, e.inicio + 8) : ultima;
    const proc = e.processo ? `Proc. ${e.processo}` : '';
    out.push(prova(doc, {
      id: `t-${e.id}`, grupo: e.naPauta ? 'Itens de pauta (vão no Informativo)' : 'Relatório Diário', tipo: 'entrada',
      rotulo: `${n + 1}. ${curto(e.titulo.replace(/^MUNICÍPIO DE /, '').replace(/\/MA$/, ''), 38)}${proc ? ` — ${proc}` : ''}`,
      titulo: e.titulo, detalhe: [proc, e.decisorio || e.natureza, e.tipoPublicacao].filter(Boolean).join(' · '),
      estado: e.incluir ? 'usado' : 'fora', motivo: e.incluir ? '' : (e.motivoFora || 'Desmarcada no relatório.'),
      ini: e.inicio, fim, termos: [...(e.termos || []), ...(e.processosMonitorados || [])],
      chaves: [e.inicio, e.iDecisorio].filter((i) => valido(i, doc)), ref: e,
    }));
  });
  (r.pautas || []).forEach((pt, n) => {
    if (!valido(pt.linha, doc)) return;
    const nossos = pt.nossos || [];
    out.push(prova(doc, {
      id: `t-pauta-${n}`, grupo: 'Pauta de sessão', tipo: 'pauta',
      rotulo: `Pauta ${pt.numero || ''}ª Sessão ${pt.tipo || ''} — ${pt.orgao || ''} (${nossos.length} da carteira)`.replace(/\s+/g, ' '),
      titulo: `PAUTA DA ${pt.numero || ''}ª SESSÃO ${pt.tipo || ''} ${pt.orgao ? 'DO ' + pt.orgao : ''}`.replace(/\s+/g, ' ').trim(),
      detalhe: `${pt.totalProcessos} processo(s) na pauta; ${nossos.length} da carteira`,
      estado: nossos.length ? 'usado' : 'neutro',
      ini: pt.linha, fim: Math.min((pt.fim ?? pt.linha + 1) - 1, pt.linha + 3), chaves: [pt.linha],
      ref: pt,
    }));
    nossos.forEach((x, m) => {
      if (!valido(x.inicio, doc)) return;
      out.push(prova(doc, {
        id: `t-pauta-${n}-${m}`, grupo: 'Pauta de sessão', tipo: 'itemPauta',
        rotulo: `  Item ${x.item || m + 1} — Proc. ${x.processo}${x.titulo ? ` — ${curto(x.titulo.replace(/^MUNICÍPIO DE /, '').replace(/\/MA$/, ''), 30)}` : ''}`,
        titulo: x.titulo || `Proc. ${x.processo}`, detalhe: [x.natureza, x.responsavel].filter(Boolean).join(' · '),
        estado: 'usado', ini: x.inicio, fim: (x.fim ?? x.inicio + 1) - 1, termos: [x.processo, ...(entradas.find((e) => e.bloco === x.k)?.termos || [])], chaves: [x.inicio], ref: x,
      }));
    });
  });
  for (const [n, o] of (r.foraDeBloco || []).entries()) {
    out.push(prova(doc, {
      id: `t-fora-${n}`, grupo: 'Para conferir', tipo: 'ocorrencia', rotulo: `${curto(o.rotulo, 40)} — p. ${o.p}`,
      titulo: o.rotulo, detalhe: 'Nome da carteira fora de uma publicação reconhecida', estado: 'conferir',
      ini: Math.max(0, o.i - 1), fim: o.i + 1, pontos: [{ i: o.i, termo: o.termo || o.rotulo }], ref: o,
    }));
  }
  for (const [n, o] of (r.ocorrencias || []).filter((x) => x.categoria === 'personalizada').entries()) {
    out.push(prova(doc, {
      id: `t-busca-${n}`, grupo: 'Suas buscas', tipo: 'ocorrencia', rotulo: `${curto(o.rotulo, 40)} — p. ${o.p}`, titulo: o.rotulo,
      estado: o.alerta === 'alto' ? 'conferir' : 'neutro', ini: o.i, fim: o.i, pontos: [{ i: o.i, termo: o.termo }], ref: o,
    }));
  }
  for (const [n, pub] of (r.publicacoes || []).entries()) {
    if (!valido(pub.inicio, doc)) continue;
    const ident = pub.processo ? `Proc. ${pub.processo}` : curto(pub.numeroAto || pub.titulo, 50);
    out.push(prova(doc, {
      id: `t-pub-${pub.k ?? n}`, grupo: 'Todas as publicações da edição', tipo: 'publicacao',
      rotulo: `${n + 1}. ${pub.tipo || 'Publicação'} — ${ident || '(sem número)'} · p. ${pub.p}`,
      titulo: `${pub.orgao || ''} · ${pub.tipo || ''}`.replace(/^ · | · $/g, ''), detalhe: [ident, curto(pub.entidade, 60)].filter(Boolean).join(' · '),
      estado: 'neutro', ini: pub.inicio, fim: (pub.fim ?? pub.inicio + 1) - 1, chaves: [pub.inicio, pub.iDecisorio].filter((i) => valido(i, doc)), ref: pub,
    }));
  }
  return out;
}

function provasDou(doc, r) {
  const out = [];
  r.cliente?.achados?.forEach((a, n) => out.push(prova(doc, {
    id: `d-mencao-${n}`, grupo: 'Menções à cliente', tipo: 'mencao', rotulo: `${curto(a.termo, 36)} — p. ${a.p}`,
    titulo: a.cliente, detalhe: `Encontrado: "${a.termo}"`, estado: 'usado', ini: Math.max(0, a.i - 1), fim: a.i + 2, pontos: [{ i: a.i, termo: a.termo }], ref: a,
  })));
  r.pautas?.forEach((pt, n) => {
    const processos = (pt.sessoes || []).flatMap((s) => s.itens.map((it) => it.processo)).filter(Boolean);
    const linhas = [];
    let de = 0;
    for (const proc of processos) {
      const i = acharLinha(doc, proc, de, doc.linhas.length);
      if (i >= 0) { linhas.push(i); de = i; }
    }
    if (!linhas.length) return;
    const primeira = Math.min(...linhas);
    let cab = acharLinha(doc, 'PAUTA DE JULGAMENTO', primeira, 120, -1);
    if (cab < 0) cab = primeira;
    const orgao = (pt.orgao || '').replace('DELEGACIA DE JULGAMENTO DA RECEITA FEDERAL DO BRASIL', 'DRJ');
    out.push(prova(doc, {
      id: `d-pauta-${n}`, grupo: 'Pautas de julgamento', tipo: 'pauta',
      rotulo: `${curto(orgao || 'Pauta', 34)}${pt.turma ? ` — ${curto(pt.turma, 22)}` : ''} (${pt.totalItens} itens)`,
      titulo: `${orgao}${pt.turma ? ` — ${pt.turma}` : ''}`, detalhe: `${pt.periodo || ''} · ${pt.totalItens} itens transcritos no e-mail`,
      estado: 'usado', ini: cab, fim: Math.max(...linhas) + 1, termos: processos, chaves: [cab], ref: pt,
    }));
  });
  r.cliente?.possiveis?.forEach((a, n) => out.push(prova(doc, {
    id: `d-g5-${n}`, grupo: '"G5" solto — conferir', tipo: 'ocorrencia', rotulo: `${curto(a.rotulo, 30)} — p. ${a.p}`, titulo: a.rotulo,
    detalhe: 'Pode não ser a cliente: confira o CNPJ', estado: 'conferir', ini: a.i, fim: a.i, pontos: [{ i: a.i, termo: 'G5' }], ref: a,
  })));
  r.cliente?.homonimos?.forEach((x, n) => x.hits.forEach((a, m) => out.push(prova(doc, {
    id: `d-hom-${n}-${m}`, grupo: 'Homônimos (NÃO são a cliente)', tipo: 'ocorrencia', rotulo: `${curto(x.nome, 34)} — p. ${a.p}`, titulo: `${x.nome} (${x.cnpj})`,
    estado: 'fora', motivo: 'Outra empresa com nome parecido.', ini: a.i, fim: a.i, pontos: [{ i: a.i, termo: x.nome }], ref: a,
  }))));
  provasBuscas(doc, r.personalizadas, 'd', out);
  return out;
}

function provasDoema(doc, r) {
  const out = [];
  r.pautas?.forEach((pt, n) => {
    const termos = pt.itens.flatMap((it) => [...it.processos, ...it.autos]).filter(Boolean);
    let fim = pt.linha;
    for (const t of termos) { const i = acharLinha(doc, t, pt.linha, 400); if (i > fim) fim = i; }
    const ult = pt.itens[pt.itens.length - 1];
    if (ult?.procedencia) { const i = acharLinha(doc, ult.procedencia, fim, 8); if (i > fim) fim = i; }
    out.push(prova(doc, {
      id: `e-pauta-${n}`, grupo: 'Pauta do TARF', tipo: 'pauta', rotulo: `Pauta nº ${pt.numero} — ${pt.itens.length} processo(s)`,
      titulo: `PAUTA Nº ${pt.numero} – TARF`, detalhe: [pt.camara, pt.dataSessao, pt.hora].filter(Boolean).join(' · '),
      estado: 'usado', ini: pt.linha, fim: fim + 1, termos, chaves: [pt.linha], ref: pt,
    }));
  });
  r.clientes?.forEach((c) => c.hits.forEach((a, m) => out.push(prova(doc, {
    id: `e-cli-${achatar(c.nome).slice(0, 12)}-${m}`, grupo: 'Clientes', tipo: 'mencao', rotulo: `${curto(c.nome, 32)} — p. ${a.p}`,
    titulo: c.nome, detalhe: `Encontrado: "${a.termo}"${c.naPauta ? ' · EM PAUTA' : ''}`, estado: 'usado',
    ini: Math.max(0, a.i - 1), fim: a.i + 2, pontos: [{ i: a.i, termo: a.termo }], ref: a,
  }))));
  r.atos?.forEach((a, n) => {
    let fim = a.i;
    const ementa = achatar(a.ementa);
    for (let j = a.i + 1; j < Math.min(doc.linhas.length, a.i + 14) && ementa; j++) {
      const t = achatar(doc.linhas[j].texto);
      if (!t) { if (fim > a.i) break; continue; }
      if (ementa.includes(t.slice(0, 40))) fim = j; else if (fim > a.i) break;
    }
    out.push(prova(doc, {
      id: `e-ato-${n}`, grupo: 'Atos do Executivo', tipo: 'ato', rotulo: `${curto(a.titulo, 56)} — p. ${a.p}`, titulo: a.titulo, detalhe: curto(a.ementa, 160),
      estado: a.incluir ? 'usado' : 'fora', motivo: a.incluir ? '' : 'Não marcado para o "Destaco:".', ini: a.i, fim, chaves: [a.i], ref: a, editavel: 'ato',
    }));
  });
  r.termos?.forEach((t) => t.hits.forEach((a, m) => out.push(prova(doc, {
    id: `e-termo-${achatar(t.rotulo).slice(0, 12)}-${m}`, grupo: 'Termos fiscais', tipo: 'ocorrencia', rotulo: `${curto(t.rotulo, 34)} — p. ${a.p}`, titulo: t.rotulo,
    estado: t.alerta === 'alto' ? 'conferir' : 'neutro', ini: a.i, fim: a.i, pontos: [{ i: a.i, termo: a.termo || t.rotulo }], ref: a,
  }))));
  provasBuscas(doc, r.personalizadas, 'e', out);
  return out;
}

function provasDomslz(doc, r) {
  const out = [];
  r.pautas?.forEach((pt, n) => out.push(prova(doc, {
    id: `m-pauta-${n}`, grupo: 'Matéria do TARF', tipo: 'pauta', rotulo: `Pauta de julgamento nº ${pt.numero} — ${pt.itens.length} processo(s)`,
    titulo: `PAUTA DE JULGAMENTO N.º ${pt.numero}`, detalhe: [pt.camara, pt.sessao].filter(Boolean).join(' · '), estado: 'usado',
    ini: pt.linha, fim: (pt.fim ?? pt.linha + 1) - 1, termos: pt.itens.map((x) => x.processo).filter(Boolean), chaves: [pt.linha], ref: pt,
  })));
  r.acordaos?.forEach((a, n) => out.push(prova(doc, {
    id: `m-acordao-${n}`, grupo: 'Matéria do TARF', tipo: 'acordao', rotulo: `Acórdão nº ${a.numero}${a.recorrente ? ` — ${curto(a.recorrente, 30)}` : ''}`,
    titulo: `ACÓRDÃO N.º ${a.numero}`, detalhe: [a.processo && `Processo ${a.processo}`, a.recorrente].filter(Boolean).join(' · '), estado: 'usado',
    ini: a.linha, fim: (a.fim ?? a.linha + 1) - 1, termos: [a.processo].filter(Boolean), chaves: [a.linha], ref: a,
  })));
  r.editais?.forEach((e, n) => out.push(prova(doc, {
    id: `m-edital-${n}`, grupo: 'Editais SAF/SEMFAZ', tipo: 'edital', rotulo: `${curto(e.titulo, 50)} — p. ${e.p}`, titulo: e.titulo,
    estado: e.incluir ? 'usado' : 'fora', motivo: e.incluir ? '' : 'Não envolve cliente.', ini: e.linha, fim: (e.fim ?? e.linha + 1) - 1, chaves: [e.linha], ref: e, editavel: 'edital',
  })));
  r.clientes?.forEach((c) => c.hits.forEach((a, m) => out.push(prova(doc, {
    id: `m-cli-${achatar(c.nome).slice(0, 12)}-${m}`, grupo: 'Clientes', tipo: 'mencao', rotulo: `${curto(c.nome, 32)} — p. ${a.p}`, titulo: c.nome,
    detalhe: `Encontrado: "${a.termo}"`, estado: 'usado', ini: Math.max(0, a.i - 1), fim: a.i + 2, pontos: [{ i: a.i, termo: a.termo }], ref: a,
  }))));
  r.sinais?.forEach((s) => s.hits.forEach((a, m) => out.push(prova(doc, {
    id: `m-sinal-${achatar(s.rotulo).slice(0, 12)}-${m}`, grupo: 'Sinais de matéria do TARF', tipo: 'ocorrencia', rotulo: `${curto(s.rotulo, 34)} — p. ${a.p}`, titulo: s.rotulo,
    estado: 'neutro', ini: a.i, fim: a.i, pontos: [{ i: a.i, termo: s.rotulo.replace(/\s*\(.*\)\s*$/, '') }], ref: a,
  }))));
  provasBuscas(doc, r.personalizadas, 'm', out);
  return out;
}

function provasBuscas(doc, lista, pre, out) {
  (lista || []).forEach((a, n) => out.push(prova(doc, {
    id: `${pre}-busca-${n}`, grupo: 'Suas buscas', tipo: 'ocorrencia', rotulo: `${curto(a.rotulo, 34)} — p. ${a.p}`, titulo: a.rotulo,
    estado: a.alerta === 'alto' ? 'conferir' : 'neutro', ini: a.i, fim: a.i,
    pontos: a.casado || a.modo !== 'regex' ? [{ i: a.i, termo: a.casado || a.termo }] : [], chaves: a.modo === 'regex' && !a.casado ? [a.i] : [], ref: a,
  })));
}

/**
 * Provas de um diário analisado.
 * @returns {Array<object>} na ordem em que aparecem no e-mail/relatório; depois as de conferência
 */
export function montarProvas(aba, r, doc) {
  if (!r || !doc || r.situacao === 'naoPublicado' || !doc.linhas?.length) return [];
  const f = { tcema: provasTcema, dou: provasDou, doema: provasDoema, domslz: provasDomslz }[aba];
  const lista = f ? f(doc, r) : [];
  for (const p of lista) { p.aba = aba; if (aba === 'tcema') p.ignorar = RE_MOLDURA_TCE; }
  return lista;
}

/* ================================================================ grifos */

/**
 * Onde o termo aparece em linhas consecutivas (achatado: sem acento, espaço nem pontuação).
 * Devolve pedaços { k, ini, fim } — k é o índice da linha em `textos`; um termo
 * quebrado no fim da linha vira dois pedaços. Só ocorrências que COMEÇAM na 1ª linha.
 */
export function localizar(textos, termo) {
  const alvo = achatar(termo);
  if (!alvo || alvo.length < 2) return [];
  const mapas = textos.map((t) => achatarComMapa(t || ''));
  const plano = mapas.map((m) => m.plano).join('');
  const limite = mapas[0].plano.length;
  const out = [];
  let pos = plano.indexOf(alvo);
  while (pos >= 0 && pos < limite) {
    let resta = alvo.length;
    let base = 0;
    for (let k = 0; k < mapas.length && resta > 0; k++) {
      const m = mapas[k];
      const a = Math.max(pos, base) - base;
      if (a < m.plano.length && pos < base + m.plano.length) {
        const b = Math.min(m.plano.length, pos + alvo.length - base);
        if (b > a) { out.push({ k, ini: m.mapa[a], fim: m.mapa[b - 1] + 1 }); resta -= b - a; }
      }
      base += m.plano.length;
    }
    pos = plano.indexOf(alvo, pos + 1);
  }
  return out;
}

/**
 * Trechos a grifar: [{ i, ini, fim, tipo: 'termo'|'chave' }] em posições do texto de doc.linhas[i].
 */
export function marcasDaProva(doc, pv) {
  const marcas = [];
  const vistos = new Set();
  const add = (i, ini, fim, tipo) => {
    const k = `${i}|${ini}|${fim}`;
    if (vistos.has(k) || fim <= ini) return;
    vistos.add(k);
    marcas.push({ i, ini, fim, tipo });
  };
  const texto = (i) => doc.linhas[i]?.texto ?? '';
  const procurar = (i, termo) => {
    let achou = false;
    for (const s of localizar([texto(i), texto(i + 1)], termo)) { add(i + s.k, s.ini, s.fim, 'termo'); achou = true; }
    return achou;
  };
  for (const i of pv.chaves || []) if (texto(i).trim()) add(i, texto(i).search(/\S/), texto(i).trimEnd().length, 'chave');
  const termos = [...new Set((pv.termos || []).filter((t) => achatar(t).length >= 3))];
  if (termos.length) {
    for (let i = pv.ini; i <= pv.fim && i < doc.linhas.length; i++) for (const t of termos) procurar(i, t);
  }
  for (const pt of pv.pontos || []) {
    let achou = false;
    for (const i of [pt.i, pt.i - 1, pt.i + 1]) if (i >= 0 && procurar(i, pt.termo)) { achou = true; break; }
    if (!achou && texto(pt.i).trim()) add(pt.i, texto(pt.i).search(/\S/), texto(pt.i).trimEnd().length, 'chave');
  }
  return marcas.sort((a, b) => a.i - b.i || a.ini - b.ini);
}

/* ======================================================== caixas na página */

/**
 * Casa as linhas do documento de uma página com as caixas lidas do PDF.
 * As linhas não vazias saem na mesma ordem; se algo divergir, casa pelo texto.
 * @returns {Map<number, object>} índice da linha no documento -> caixa
 */
export function casarCaixas(doc, p, caixas) {
  const mapa = new Map();
  if (!caixas?.length) return mapa;
  const linhas = doc.linhas.filter((l) => l.p === p && l.texto.trim());
  const igual = (l, c) => l.texto.trim() === c.texto.trim();
  if (linhas.length === caixas.length && linhas.every((l, k) => igual(l, caixas[k]))) {
    linhas.forEach((l, k) => mapa.set(l.i, caixas[k]));
    return mapa;
  }
  let c = 0;
  for (const l of linhas) {
    const alvo = norm(l.texto);
    let achou = -1;
    for (let j = c; j < Math.min(caixas.length, c + 40); j++) if (norm(caixas[j].texto) === alvo) { achou = j; break; }
    if (achou >= 0) { mapa.set(l.i, caixas[achou]); c = achou + 1; }
  }
  return mapa;
}

// largura aproximada de cada letra (Times, em milésimos do corpo): o pdf.js só dá a largura do pedaço inteiro
const LARGURA = (() => {
  const t = { ' ': 250, '.': 250, ',': 250, ':': 278, ';': 278, '/': 278, '-': 333, '–': 500, '—': 1000, '(': 333, ')': 333, '"': 408, "'": 180, 'º': 300, 'ª': 276, '°': 400, '!': 333, '?': 444, '%': 833, '&': 778, '§': 500 };
  'abcdefghijklmnopqrstuvwxyz'.split('').forEach((c, k) => { t[c] = [444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444][k]; });
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach((c, k) => { t[c] = [722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611][k]; });
  '0123456789'.split('').forEach((c) => { t[c] = 500; });
  return t;
})();
const larguraLetra = (c) => LARGURA[c] ?? LARGURA[c.normalize('NFD')[0]] ?? 500;

/** x de cada posição (0..n) dentro do pedaço de texto, repartindo a largura pelas letras. */
function posicoesNoItem(it) {
  if (it._pos) return it._pos;
  const s = it.s ?? ' '.repeat(it.n);
  const pesos = [...s].map(larguraLetra);
  const total = pesos.reduce((x, y) => x + y, 0) || 1;
  const pos = [it.x0];
  let acc = 0;
  for (const w of pesos) { acc += w; pos.push(it.x0 + (acc / total) * (it.x1 - it.x0)); }
  while (pos.length <= it.n) pos.push(it.x1);
  Object.defineProperty(it, '_pos', { value: pos, enumerable: false });
  return pos;
}

/** Retângulo (coordenadas do PDF) do trecho [ini, fim) do texto da linha. */
export function retanguloTrecho(doc, i, caixa, ini, fim) {
  const tDoc = doc.linhas[i]?.texto ?? '';
  // a caixa e a linha do documento têm o mesmo texto; só os espaços do começo podem diferir
  let delta = (tDoc.length - tDoc.trimStart().length) - (caixa.texto.length - caixa.texto.trimStart().length);
  if (tDoc.trim() !== caixa.texto.trim()) {
    const s = localizar([caixa.texto], tDoc.slice(ini, fim))[0];
    if (!s) return { x0: caixa.x0, x1: caixa.x1, y0: caixa.yBot, y1: caixa.yTop };
    delta = 0; ini = s.ini; fim = s.fim;
  }
  const a = ini - delta, b = fim - delta;
  let x0 = Infinity, x1 = -Infinity;
  for (const it of caixa.itens) {
    const ia = Math.max(a, it.ini), ib = Math.min(b, it.ini + it.n);
    if (ib <= ia || !it.n) continue;
    const pos = posicoesNoItem(it);
    x0 = Math.min(x0, pos[ia - it.ini]);
    x1 = Math.max(x1, pos[ib - it.ini]);
  }
  if (x0 === Infinity) { x0 = caixa.x0; x1 = caixa.x1; }
  return { x0, x1, y0: caixa.yBot, y1: caixa.yTop };
}

/**
 * Geometria de uma prova numa página: retângulos amarelos e blocos (colchetes) da publicação.
 * caixaDe(i) devolve a caixa da linha i (ou nada se a linha não estiver nesta página).
 */
export function geometriaNaPagina(doc, pv, marcas, p, caixaDe) {
  const realces = [];
  for (const m of marcas) {
    if (doc.linhas[m.i]?.p !== p) continue;
    const c = caixaDe(m.i);
    if (c) realces.push({ ...retanguloTrecho(doc, m.i, c, m.ini, m.fim), tipo: m.tipo });
  }
  const blocos = [];
  let atual = null;
  for (let i = pv.ini; i <= pv.fim && i < doc.linhas.length; i++) {
    const l = doc.linhas[i];
    if (l.p !== p || !l.texto.trim() || (pv.ignorar && pv.ignorar.test(l.norm))) continue;
    const c = caixaDe(i);
    if (!c) continue;
    const alt = c.yTop - c.yBot;
    // nova coluna: a linha sobe na página (título centralizado não quebra o colchete)
    if (!atual || c.yTop > atual.ultimoBot + alt * 1.5) {
      atual = { x0: c.x0, x1: c.x1, y0: c.yBot, y1: c.yTop, ultimoBot: c.yBot };
      blocos.push(atual);
    } else {
      atual.x0 = Math.min(atual.x0, c.x0); atual.x1 = Math.max(atual.x1, c.x1);
      atual.y0 = Math.min(atual.y0, c.yBot); atual.y1 = Math.max(atual.y1, c.yTop); atual.ultimoBot = c.yBot;
    }
  }
  return { realces, blocos: blocos.map(({ ultimoBot, ...b }) => b) };
}

/** Páginas que a prova ocupa. */
export function paginasDaProva(doc, pv) {
  const ps = new Set();
  // página que só entra pelo rodapé/cabeçalho do diário ("Página 6 de 50") não conta
  for (let i = pv.ini; i <= pv.fim && i < doc.linhas.length; i++) {
    const l = doc.linhas[i];
    if (!l.texto.trim() || (pv.ignorar && pv.ignorar.test(l.norm))) continue;
    ps.add(l.p);
  }
  if (!ps.size && doc.linhas[pv.ini]) ps.add(doc.linhas[pv.ini].p);
  for (const pt of pv.pontos || []) if (doc.linhas[pt.i]) ps.add(doc.linhas[pt.i].p);
  return [...ps].sort((a, b) => a - b);
}

/* ============================================================== nomes */

const limparNome = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
  .replace(/\bN\s*[.º°O]*\s*(?=\d)/g, '').replace(/[ºª°]/g, '').replace(/\//g, '-').replace(/[^A-Z0-9-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');

const dd = (n) => String(n).padStart(2, '0');

/** Nome do PDF grifado de uma prova, no padrão do escritório (TCE/MA) ou do diário (Fanjas). */
export function nomeGrifado(aba, pv, data) {
  const dt = data ? `${dd(data.d)}_${dd(data.m)}_${data.a}` : 'SEM_DATA';
  if (aba === 'tcema') {
    if (pv?.tipo === 'pauta' || pv?.tipo === 'itemPauta') {
      const pt = pv.tipo === 'pauta' ? pv.ref : null;
      const sessao = pt ? `PAUTA_${pt.numero || ''}a_SESSAO_${limparNome(pt.orgao || '')}${pt.data ? `_${dd(pt.data.d)}-${dd(pt.data.m)}-${pt.data.a}` : ''}` : `PAUTA_${limparNome(pv.titulo)}`;
      return `GRIFADO_DOE_${dt}_${sessao}.pdf`.replace(/_+/g, '_');
    }
    if (!pv) return `GRIFADO_DOE_${dt}.pdf`;
    const e = pv.ref || {};
    const ente = limparNome(String(pv.titulo || '').replace(/^MUNIC[ÍI]PIO DE /i, '').replace(/^C[ÂA]MARA MUNICIPAL DE /i, 'CM ').replace(/\/MA$/i, ''));
    // só o ato com o número ("DECISÃO PL-TCE Nº 500/2026: arquivamento." → DECISAO_PL-TCE_500-2026)
    const ato = limparNome(String(e.decisorio || e.natureza || '').replace(/^(.*?\d+\s*\/\s*\d{4}).*$/s, '$1'));
    const partes = e.processo ? [ente, `PROC_${limparNome(e.processo)}`, ato] : [ato || ente];
    return `GRIFADO_DOE_${dt}_${partes.filter(Boolean).join('_')}`.slice(0, 150).replace(/_+$/, '') + '.pdf';
  }
  const rot = { dou: 'DOU', doema: 'DOE MA', domslz: 'DOM SLZ' }[aba] || aba.toUpperCase();
  const d = data ? `${data.a}.${dd(data.m)}.${dd(data.d)}` : 'sem data';
  return `${d} ${rot} - GRIFADO.pdf`;
}
