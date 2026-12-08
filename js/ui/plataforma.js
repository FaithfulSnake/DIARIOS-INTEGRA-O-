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

/** Salva um arquivo gerado: no Termux grava na pasta de saída; no resto, baixa pelo navegador. */
export async function salvarArquivo(nome, conteudo, mime = 'application/octet-stream') {
  if (ehTermux()) {
    try {
      const corpo = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: mime });
      const r = await fetch(`api/salvar?nome=${encodeURIComponent(nome)}`, { method: 'POST', body: corpo });
      if (r.ok) return { ...(await r.json()), salvoNoServidor: true };
    } catch { /* cai para o download comum */ }
  }
  baixarArquivo(nome, conteudo, mime);
  return { caminho: nome, salvoNoServidor: false };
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

/** Lista PDFs/TXT recentes da pasta Download (só Termux). */
export async function listarRecentes() {
  if (!ehTermux()) return [];
  try { const r = await fetch('api/recentes', { cache: 'no-store' }); return r.ok ? (await r.json()).arquivos : []; } catch { return []; }
}

export async function lerRecente(caminho) {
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
