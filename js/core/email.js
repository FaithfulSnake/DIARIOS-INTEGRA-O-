/* email.js — cartão de e-mail: assunto, corpo, .eml (rascunho do Outlook) e mailto */

export function escaparHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Converte o corpo em texto (com **negrito** opcional) para HTML simples.
 * Quebras de linha viram <br>; blocos separados por linha em branco viram parágrafos.
 */
export function textoParaHtml(texto, { fonte = 'Calibri', tamanho = '11pt' } = {}) {
  const paras = String(texto ?? '').replace(/\r\n?/g, '\n').split(/\n{2,}/);
  const html = paras.map((p) => {
    const linhas = p.split('\n').map((l) => escaparHtml(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'));
    return `<p style="margin:0 0 10pt 0">${linhas.join('<br>')}</p>`;
  }).join('\n');
  return `<html><head><meta charset="utf-8"></head><body style="font-family:${fonte};font-size:${tamanho}">${html}</body></html>`;
}

/** Remove a marcação **negrito** para a versão em texto puro. */
export function textoPuro(texto) {
  return String(texto ?? '').replace(/\*\*(.+?)\*\*/g, '$1');
}

function b64utf8(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function quebrar76(b64) { return b64.replace(/(.{76})/g, '$1\r\n'); }

function cabecalhoUtf8(valor) {
  return /^[\x20-\x7e]*$/.test(valor) ? valor : `=?UTF-8?B?${b64utf8(valor)}?=`;
}

function b64bytes(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * Gera um arquivo .eml que o Outlook abre como rascunho editável (X-Unsent: 1).
 * Não envia nada: o usuário confere e dispara.
 * anexos: [{nome, mime, dados: Uint8Array}] — p. ex. o PDF da edição já com o nome padrão,
 * ou o Relatório Diário .docx.
 */
export function montarEml({ para = [], cc = [], assunto = '', corpo = '', html = null, anexos = [] }) {
  const rnd = () => Math.random().toString(36).slice(2);
  const limAlt = '----=_Diarios_alt_' + rnd();
  const limMix = '----=_Diarios_mix_' + rnd();
  const htmlFinal = html || textoParaHtml(corpo);
  const texto = textoPuro(corpo);
  const alternativo = [
    `Content-Type: multipart/alternative; boundary="${limAlt}"`,
    '',
    `--${limAlt}`,
    'Content-Type: text/plain; charset="utf-8"',
    'Content-Transfer-Encoding: base64',
    '',
    quebrar76(b64utf8(texto)),
    `--${limAlt}`,
    'Content-Type: text/html; charset="utf-8"',
    'Content-Transfer-Encoding: base64',
    '',
    quebrar76(b64utf8(htmlFinal)),
    `--${limAlt}--`,
  ];
  const cab = [
    'X-Unsent: 1',
    `To: ${para.join(', ')}`,
    cc.length ? `Cc: ${cc.join(', ')}` : null,
    `Subject: ${cabecalhoUtf8(assunto)}`,
    'MIME-Version: 1.0',
  ].filter((l) => l !== null);
  const validos = (anexos || []).filter((a) => a && a.dados && a.nome);
  if (!validos.length) return [...cab, ...alternativo, ''].join('\r\n');
  const partes = [...cab, `Content-Type: multipart/mixed; boundary="${limMix}"`, '', `--${limMix}`, ...alternativo];
  for (const a of validos) {
    const nome = cabecalhoUtf8(a.nome);
    partes.push(`--${limMix}`,
      `Content-Type: ${a.mime || 'application/octet-stream'}; name="${nome}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${nome}"`,
      '',
      quebrar76(b64bytes(a.dados instanceof Uint8Array ? a.dados : new Uint8Array(a.dados))));
  }
  partes.push(`--${limMix}--`, '');
  return partes.join('\r\n');
}

export function mailtoUrl({ para = [], assunto = '', corpo = '' }) {
  const q = new URLSearchParams();
  if (assunto) q.set('subject', assunto);
  if (corpo) q.set('body', textoPuro(corpo));
  return `mailto:${para.join(',')}?${q.toString().replace(/\+/g, '%20')}`;
}

export function baixarArquivo(nome, conteudo, mime = 'application/octet-stream') {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
}

export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch { return false; }
}

/** Copia HTML + texto para a área de transferência (cola formatado no Outlook). */
export async function copiarHtml(html, texto) {
  try {
    const item = new ClipboardItem({
      'text/html': new Blob([html], { type: 'text/html' }),
      'text/plain': new Blob([texto], { type: 'text/plain' }),
    });
    await navigator.clipboard.write([item]);
    return true;
  } catch {
    return copiar(texto);
  }
}
