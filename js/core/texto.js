/* =============================================================================
 * texto.js — normalização e busca em texto de diário oficial
 *
 * Regras herdadas das rotinas dos escritórios:
 *   - buscar SEM acento e em CAIXA ALTA (NFD + remoção de diacríticos);
 *   - buscar também em texto "achatado" (sem espaços nem pontuação), porque os
 *     PDFs diagramados em colunas quebram razões sociais e nomes no meio;
 *   - devolver sempre página, linha e trecho de contexto para conferência.
 * ========================================================================== */

export function semAcento(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Caixa alta, sem acento, espaços colapsados. */
export function norm(s) {
  return semAcento(s).toUpperCase().replace(/\s+/g, ' ').trim();
}

/** Só letras e dígitos, caixa alta, sem acento. */
export function achatar(s) {
  return semAcento(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Achatado com mapa de posições (índice no plano -> índice no original). */
export function achatarComMapa(s) {
  const mapa = [];
  let plano = '';
  for (let i = 0; i < s.length; i++) {
    const base = semAcento(s[i]).toUpperCase();
    for (const c of base) {
      if (c >= 'A' && c <= 'Z' || c >= '0' && c <= '9') { plano += c; mapa.push(i); }
    }
  }
  return { plano, mapa };
}

export function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/* ---------------------------------------------------------------- documento */

/**
 * Monta a estrutura de documento usada por todos os analisadores.
 * @param {string[]} paginas  texto de cada página
 * @param {object} meta       nome do arquivo, origem etc.
 */
export function montarDocumento(paginas, meta = {}) {
  const linhas = [];
  const inicioPagina = [];
  let offset = 0;
  paginas.forEach((pg, pi) => {
    inicioPagina.push(offset);
    const ls = pg.split('\n');
    ls.forEach((l, li) => {
      linhas.push({ p: pi + 1, i: linhas.length, li, texto: l, norm: norm(l) });
    });
    offset += pg.length + 1; // \f
  });
  return { ...meta, paginas, linhas, texto: paginas.join('\f'), inicioPagina };
}

export function documentoDeTexto(texto, meta = {}) {
  const t = String(texto ?? '').replace(/\r\n?/g, '\n');
  const paginas = t.includes('\f') ? t.split('\f') : [t];
  return montarDocumento(paginas, meta);
}

export function paginaDaPosicao(doc, pos) {
  const ini = doc.inicioPagina;
  let lo = 0, hi = ini.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ini[mid] <= pos) lo = mid; else hi = mid - 1;
  }
  return lo + 1;
}

export function linhaDaPosicao(doc, pos) {
  // índice global da linha que contém a posição pos no texto completo
  const p = paginaDaPosicao(doc, pos);
  const rel = pos - doc.inicioPagina[p - 1];
  const pg = doc.paginas[p - 1];
  let li = 0;
  for (let i = 0; i < rel && i < pg.length; i++) if (pg[i] === '\n') li++;
  const primeira = doc.linhas.findIndex((l) => l.p === p);
  return primeira >= 0 ? primeira + li : 0;
}

export function contextoLinhas(doc, idx, antes = 2, depois = 2) {
  const ini = Math.max(0, idx - antes);
  const fim = Math.min(doc.linhas.length, idx + depois + 1);
  return doc.linhas.slice(ini, fim).map((l) => l.texto.trim()).filter(Boolean).join('\n');
}

/* ------------------------------------------------------------------- buscas */

/**
 * Busca literal (normalizada) linha a linha.
 * @returns {Array<{p:number,i:number,trecho:string,linha:string}>}
 */
export function buscarLinhas(doc, alvo, { contexto = 1 } = {}) {
  const a = norm(alvo);
  if (!a) return [];
  const out = [];
  const L = doc.linhas;
  for (let k = 0; k < L.length; k++) {
    const l = L[k];
    if (l.norm.includes(a)) {
      out.push({ p: l.p, i: l.i, linha: l.texto.trim(), trecho: contextoLinhas(doc, l.i, contexto, contexto) });
      continue;
    }
    // nome quebrado no fim da linha (coluna estreita): "São Francisco do" / "Brejão", "Bre-" / "jão"
    const prox = L[k + 1];
    if (!prox || !l.norm || !a.includes(' ') && !l.norm.endsWith('-')) continue;
    if (prox.norm.includes(a)) continue;
    const junto = `${l.norm} ${prox.norm}`;
    const hifen = l.norm.endsWith('-') ? `${l.norm.slice(0, -1)}${prox.norm}` : null;
    if (junto.includes(a) || (hifen && hifen.includes(a))) {
      out.push({ p: l.p, i: l.i, linha: `${l.texto.trim()} ${prox.texto.trim()}`, trecho: contextoLinhas(doc, l.i, contexto, contexto + 1), quebrado: true });
    }
  }
  return out;
}

/**
 * Busca achatada no texto inteiro (atravessa quebras de linha e de coluna).
 * @returns {Array<{p:number,i:number,inicio:number,fim:number,trecho:string}>}
 */
export function buscarAchatado(doc, alvo, { contexto = 220 } = {}) {
  const a = achatar(alvo);
  if (!a) return [];
  if (!doc._achatado) doc._achatado = achatarComMapa(doc.texto);
  const { plano, mapa } = doc._achatado;
  const out = [];
  let pos = plano.indexOf(a);
  while (pos >= 0) {
    const inicio = mapa[pos];
    const fim = mapa[Math.min(pos + a.length, mapa.length) - 1] + 1;
    out.push({
      p: paginaDaPosicao(doc, inicio),
      i: linhaDaPosicao(doc, inicio),
      inicio, fim,
      trecho: doc.texto.slice(Math.max(0, inicio - contexto), Math.min(doc.texto.length, fim + contexto)).replace(/\s+/g, ' ').trim(),
    });
    pos = plano.indexOf(a, pos + 1);
  }
  return out;
}

/** Busca por expressão regular (flags gi + u) no texto completo. */
export function buscarRegex(doc, padrao, { contexto = 220, flags = 'giu' } = {}) {
  let re;
  try { re = new RegExp(padrao, flags.includes('g') ? flags : 'g' + flags); } catch { return []; }
  const out = [];
  let m;
  while ((m = re.exec(doc.texto)) && out.length < 500) {
    if (m[0] === '') { re.lastIndex++; continue; }
    out.push({
      p: paginaDaPosicao(doc, m.index), i: linhaDaPosicao(doc, m.index), inicio: m.index, fim: m.index + m[0].length, casado: m[0],
      trecho: doc.texto.slice(Math.max(0, m.index - contexto), Math.min(doc.texto.length, m.index + m[0].length + contexto)).replace(/\s+/g, ' ').trim(),
    });
  }
  return out;
}

/**
 * Executa uma busca configurável.
 * busca = { rotulo, termo, modo: 'literal'|'achatado'|'regex', categoria, alerta, ativo }
 */
export function executarBusca(doc, busca) {
  if (busca.ativo === false || !busca.termo) return [];
  let hits;
  switch (busca.modo) {
    case 'regex': hits = buscarRegex(doc, busca.termo); break;
    case 'achatado': hits = buscarAchatado(doc, busca.termo); break;
    default: hits = buscarLinhas(doc, busca.termo);
  }
  return hits.map((h) => ({ ...h, rotulo: busca.rotulo || busca.termo, termo: busca.termo, categoria: busca.categoria || 'outro', alerta: busca.alerta || 'normal', modo: busca.modo || 'literal' }));
}

/* ------------------------------------------------------------------ tokens */

export const STOPWORDS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'DI', 'DEL', 'VON', 'VAN', 'JUNIOR', 'FILHO', 'NETO', 'SOBRINHO']);

/** Tokens raros de um nome (6+ letras, fora dos sobrenomes comuns) — segunda passada. */
export function tokensRaros(nome, comuns = [], minimo = 6) {
  const c = new Set(comuns.map(norm));
  return norm(nome).replace(/[()]/g, ' ').split(' ').filter((t) => t.length >= minimo && !c.has(t) && !STOPWORDS.has(t) && /^[A-Z]+$/.test(t));
}

/** Verifica se duas strings compartilham todos os tokens de `nome` (ordem livre). */
export function contemTodosTokens(texto, nome) {
  const t = norm(texto);
  return norm(nome).split(' ').filter((x) => x && !STOPWORDS.has(x)).every((tok) => t.includes(tok));
}

/** Remove linhas de cabeçalho/rodapé repetidas (número de página, ISSN, etc.). */
export function limparLinhas(linhas, padroes = []) {
  const res = padroes.map((p) => (p instanceof RegExp ? p : new RegExp(p, 'i')));
  return linhas.filter((l) => !res.some((r) => r.test(l.trim())));
}

export function colapsar(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}
