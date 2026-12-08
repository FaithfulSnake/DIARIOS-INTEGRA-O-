/* =============================================================================
 * storage.js — onde as configurações ficam guardadas
 *
 *   extensão  → chrome.storage.local (só neste navegador)
 *   Termux    → arquivo ~/.diarios/config.json, via servidor local
 *               (o mesmo arquivo que a linha de comando lê)
 *   outro     → localStorage do navegador
 * ========================================================================== */

let servidor = null; // base URL do servidor local quando rodando no Termux

export function usarServidor(base = '') { servidor = base; }
export function modoArmazenamento() {
  if (servidor !== null) return 'servidor';
  if (typeof chrome !== 'undefined' && chrome?.storage?.local) return 'chrome';
  return 'local';
}

export async function carregar(chave, padrao = null) {
  try {
    const modo = modoArmazenamento();
    if (modo === 'servidor') {
      const r = await fetch(`${servidor}/api/config/${encodeURIComponent(chave)}`);
      if (!r.ok) return padrao;
      const j = await r.json();
      return j.valor === undefined || j.valor === null ? padrao : j.valor;
    }
    if (modo === 'chrome') {
      const r = await chrome.storage.local.get(chave);
      return r && chave in r && r[chave] !== undefined ? r[chave] : padrao;
    }
    const v = localStorage.getItem(chave);
    return v == null ? padrao : JSON.parse(v);
  } catch {
    return padrao;
  }
}

export async function salvar(chave, valor) {
  try {
    const modo = modoArmazenamento();
    if (modo === 'servidor') {
      const r = await fetch(`${servidor}/api/config/${encodeURIComponent(chave)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ valor }),
      });
      return r.ok;
    }
    if (modo === 'chrome') { await chrome.storage.local.set({ [chave]: valor }); return true; }
    localStorage.setItem(chave, JSON.stringify(valor));
    return true;
  } catch (e) {
    console.warn('storage.salvar falhou', e);
    return false;
  }
}

export async function remover(chave) { return salvar(chave, null); }

/** Mescla a configuração salva sobre o padrão (chaves novas do padrão aparecem para o usuário). */
export function mesclarConfig(padrao, salva) {
  const out = estruturar(padrao);
  if (!salva || typeof salva !== 'object') return out;
  for (const k of Object.keys(salva)) {
    const v = salva[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) out[k] = { ...out[k], ...v };
    else out[k] = v;
  }
  return out;
}

export function estruturar(obj) { return JSON.parse(JSON.stringify(obj)); }
