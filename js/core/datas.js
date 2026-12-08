/* datas.js — formatos de data usados nos assuntos, nomes de arquivo e documentos */

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

const pad = (n) => String(n).padStart(2, '0');

/** Data local sem fuso: {d, m, a}. */
export function hoje() {
  const d = new Date();
  return { d: d.getDate(), m: d.getMonth() + 1, a: d.getFullYear() };
}

export function paraISO({ d, m, a }) { return `${a}-${pad(m)}-${pad(d)}`; }

export function deISO(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? { a: +m[1], m: +m[2], d: +m[3] } : null;
}

/**
 * Formata uma data {d,m,a}.
 * fmt: 'DD.MM.AAAA' | 'DD/MM/AAAA' | 'AAAA.MM.DD' | 'DD-MM-AAAA' | 'DD_MM_AAAA' | 'extenso'
 */
export function formatar(data, fmt = 'DD/MM/AAAA') {
  if (!data) return '';
  const { d, m, a } = data;
  if (fmt === 'extenso') return `${d === 1 ? '1º' : d} de ${MESES[m - 1]} de ${a}`;
  return fmt.replace('DD', pad(d)).replace('MM', pad(m)).replace('AAAA', String(a));
}

/** Lê "DD/MM/AAAA", "DD.MM.AAAA", "DD-MM-AAAA" ou "AAAA-MM-DD". */
export function lerData(s) {
  if (!s) return null;
  let m = /(\d{1,2})[./-](\d{1,2})[./-](\d{4})/.exec(s);
  if (m) return { d: +m[1], m: +m[2], a: +m[3] };
  m = /(\d{4})[./-](\d{2})[./-](\d{2})/.exec(s);
  if (m) return { a: +m[1], m: +m[2], d: +m[3] };
  return null;
}

/** Lê "1º de setembro de 2026", "01 DE SETEMBRO DE 2026", "1 de Setembro de 2026". */
export function lerDataExtenso(s) {
  if (!s) return null;
  const m = /(\d{1,2})\s*[ºo°]?\s*de\s+([a-zçã]+)\s+de\s+(\d{4})/i.exec(s.normalize('NFC'));
  if (!m) return null;
  const nome = m[2].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const idx = MESES.findIndex((x) => x.normalize('NFD').replace(/[̀-ͯ]/g, '') === nome);
  if (idx < 0) return null;
  return { d: +m[1], m: idx + 1, a: +m[3] };
}

export function diaSemana({ d, m, a }) {
  return DIAS_SEMANA[new Date(a, m - 1, d).getDay()];
}

/** Procura a data da edição no texto (primeiras páginas) por qualquer dos formatos. */
export function detectarData(texto) {
  const cabeca = (texto || '').slice(0, 20000);
  return lerDataExtenso(cabeca) || lerData(cabeca);
}
