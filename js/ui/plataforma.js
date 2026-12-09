/* =============================================================================
 * plataforma.js — o que muda entre a extensão e a versão Termux
 *
 *   'extensao' : página da extensão (chrome-extension://)
 *   'termux'   : página servida pelo servidor local (termux/servidor.mjs)
 *   'web'      : qualquer outro servidor estático (só leitura/baixar)
 * ========================================================================== */

import { usarServidor } from '../core/storage.js';
import { baixarArquivo } from '../core/email.js';

export const P = { modo: 'web', info: null };

export async function detectarPlataforma() {
  if (typeof chrome !== 'undefined' && chrome?.runtime?.id && location.protocol === 'chrome-extension:') {
    P.modo = 'extensao';
    return P;
  }
  try {
    const r = await fetch('api/info', { cache: 'no-store' });
    if (r.ok) {
      const j = await r.json();
      if (j && j.servidor === 'diarios') { P.modo = 'termux'; P.info = j; usarServidor(''); }
    }
  } catch { /* servidor estático comum */ }
  return P;
}

export const ehTermux = () => P.modo === 'termux';
export const ehExtensao = () => P.modo === 'extensao';

/** Dispara o download de um link do próprio servidor (o navegador põe na pasta Download). */
function dispararDownload(href, nome) {
  const a = document.createElement('a');
  a.href = href; a.download = nome; a.rel = 'noopener'; a.style.display = 'none';
  document.body.appendChild(a); a.click();
  setTimeout(() => a.remove(), 2000);
}

/**
 * Entrega um arquivo gerado como download de verdade do navegador, nas duas versões.
 * No Termux o servidor também guarda uma cópia (para Abrir/Compartilhar).
 * @returns {{nome, caminho, salvoNoServidor, baixar:Function}}
 */
export async function salvarArquivo(nome, conteudo, mime = 'application/octet-stream') {
  if (ehTermux()) {
    try {
      const corpo = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: mime });
      const r = await fetch(`api/salvar?nome=${encodeURIComponent(nome)}`, { method: 'POST', body: corpo });
      if (r.ok) {
        const j = await r.json();
        const baixar = () => dispararDownload(j.url, j.nome);
        baixar();
        return { ...j, salvoNoServidor: true, baixar };
      }
    } catch { /* cai para o download comum */ }
  }
  const baixar = () => baixarArquivo(nome, conteudo, mime);
  baixar();
  return { caminho: nome, nome, salvoNoServidor: false, baixar };
}

export async function abrirNoAparelho(caminho, { compartilhar = false } = {}) {
  if (!ehTermux()) return false;
  const r = await fetch('api/abrir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caminho, compartilhar }) });
  return r.ok;
}

export async function abrirUrlNoAparelho(url) {
  if (ehTermux()) {
    const r = await fetch('api/abrir-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
    if (r.ok) return true;
  }
  window.open(url, '_blank', 'noopener');
  return true;
}

/* ---------------------------------------------------------------------------
 * Pasta de diários na extensão (File System Access API): o usuário liga a pasta
 * Download uma vez; o "handle" fica no IndexedDB e a lista de recentes aparece
 * igual à do Termux. Só leitura — nada sai do computador.
 * ------------------------------------------------------------------------- */

const IDB = { nome: 'grifo', loja: 'pastas', chave: 'downloads' };

function idb(modo, fn) {
  return new Promise((ok, erro) => {
    const req = indexedDB.open(IDB.nome, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB.loja);
    req.onerror = () => erro(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction(IDB.loja, modo);
      const r = fn(tx.objectStore(IDB.loja));
      tx.oncomplete = () => { req.result.close(); ok(r?.result); };
      tx.onerror = () => { req.result.close(); erro(tx.error); };
    };
  });
}

/** A extensão pode ligar uma pasta local (Chrome/Edge no computador). */
export const temPastaLocal = () => ehExtensao() && typeof window.showDirectoryPicker === 'function';

async function handlePasta() {
  try { return (await idb('readonly', (l) => l.get(IDB.chave))) || null; } catch { return null; }
}

/** Guarda a pasta escolhida (também usado pelos testes com uma pasta do próprio navegador). */
export async function usarPasta(handle) {
  await idb('readwrite', (l) => (handle ? l.put(handle, IDB.chave) : l.delete(IDB.chave)));
  cacheRecentes.clear();
}

export async function escolherPasta() {
  const handle = await window.showDirectoryPicker({ id: 'grifo-diarios', mode: 'read', startIn: 'downloads' });
  await usarPasta(handle);
  return handle;
}

/** { handle, nome, permissao: 'granted' | 'prompt' | 'denied' | null } */
export async function estadoPasta() {
  const handle = await handlePasta();
  if (!handle) return { handle: null, nome: '', permissao: null };
  let permissao = 'granted';
  try { if (handle.queryPermission) permissao = await handle.queryPermission({ mode: 'read' }); } catch { permissao = 'prompt'; }
  return { handle, nome: handle.name, permissao };
}

/** Pede de novo a leitura da pasta (o Chrome exige um toque do usuário a cada sessão). */
export async function liberarPasta() {
  const handle = await handlePasta();
  if (!handle) return false;
  try { return (await handle.requestPermission({ mode: 'read' })) === 'granted'; } catch { return false; }
}

const cacheRecentes = new Map();
const EXT_DIARIO = /\.(pdf|txt|md)$/i;
const doisDig = (n) => String(n).padStart(2, '0');
const quando = (ms) => { const d = new Date(ms); return `${doisDig(d.getDate())}/${doisDig(d.getMonth() + 1)} ${doisDig(d.getHours())}:${doisDig(d.getMinutes())}`; };

async function recentesDaPasta(max = 40) {
  const { handle, permissao } = await estadoPasta();
  if (!handle || permissao !== 'granted') return [];
  const achados = [];
  let vistos = 0;
  for await (const [nome, h] of handle.entries()) {
    if (h.kind !== 'file' || !EXT_DIARIO.test(nome) || nome.startsWith('.')) continue;
    if (++vistos > 600) break; // pasta Download enorme: os 600 primeiros diários bastam
    try { const f = await h.getFile(); achados.push({ nome, caminho: nome, ms: f.lastModified, arquivo: f }); } catch { /* sem leitura */ }
  }
  achados.sort((a, b) => b.ms - a.ms);
  cacheRecentes.clear();
  return achados.slice(0, max).map((a) => { cacheRecentes.set(a.caminho, a.arquivo); return { nome: a.nome, caminho: a.caminho, quando: quando(a.ms) }; });
}

/** Lista PDFs/TXT recentes da pasta Download (Termux) ou da pasta ligada (extensão). */
export async function listarRecentes() {
  if (temPastaLocal()) return recentesDaPasta();
  if (!ehTermux()) return [];
  try { const r = await fetch('api/recentes', { cache: 'no-store' }); return r.ok ? (await r.json()).arquivos : []; } catch { return []; }
}

export async function lerRecente(caminho) {
  if (cacheRecentes.has(caminho)) return cacheRecentes.get(caminho);
  const r = await fetch(`api/arquivo?caminho=${encodeURIComponent(caminho)}`);
  if (!r.ok) throw new Error('Não consegui ler o arquivo.');
  const nome = caminho.split('/').pop();
  return new File([await r.blob()], nome, { type: nome.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'text/plain' });
}

/** Baixa um PDF pelo link. Extensão pede permissão para o site; Termux usa o servidor local. */
export async function baixarDoLink(url) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Use um link http(s).');
  let resp;
  if (ehTermux()) {
    resp = await fetch(`api/baixar?url=${encodeURIComponent(u.href)}`);
  } else {
    if (ehExtensao() && chrome.permissions) {
      const origem = `${u.protocol}//${u.host}/*`;
      const tem = await chrome.permissions.contains({ origins: [origem] });
      if (!tem) {
        const ok = await chrome.permissions.request({ origins: [origem] });
        if (!ok) throw new Error('Permissão negada para acessar este site.');
      }
    }
    resp = await fetch(u.href, { credentials: 'include' });
  }
  if (!resp.ok) throw new Error(`O site respondeu ${resp.status}.`);
  const tipo = resp.headers.get('content-type') || '';
  const nome = decodeURIComponent(u.pathname.split('/').pop() || 'diario') || 'diario';
  const blob = await resp.blob();
  if (!/pdf/i.test(tipo) && !/\.pdf$/i.test(nome)) {
    const ini = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
    if (String.fromCharCode(...ini) !== '%PDF-') throw new Error('O link não devolveu um PDF (talvez a página peça login ou captcha). Baixe o PDF e carregue o arquivo.');
  }
  return new File([blob], /\.pdf$/i.test(nome) ? nome : `${nome}.pdf`, { type: 'application/pdf' });
}
