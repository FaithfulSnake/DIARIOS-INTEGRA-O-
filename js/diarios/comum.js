/* comum.js — utilidades compartilhadas pelos analisadores */

import { formatar } from '../core/datas.js';

/** Substitui {CHAVES} num modelo. */
export function preencher(modelo, vars = {}) {
  return String(modelo ?? '').replace(/\{([A-Z_.\-]+)\}/g, (m, k) => (k in vars ? String(vars[k] ?? '') : m));
}

/** Variáveis de data para assuntos e nomes de arquivo. */
export function varsData(data) {
  if (!data) return {};
  return {
    DATA: formatar(data, 'DD.MM.AAAA'),
    'DATA_BARRA': formatar(data, 'DD/MM/AAAA'),
    'DATA_EXTENSO': formatar(data, 'extenso'),
    'AAAA.MM.DD': formatar(data, 'AAAA.MM.DD'),
    'DD_MM_AAAA': formatar(data, 'DD_MM_AAAA'),
    'DD-MM-AAAA': formatar(data, 'DD-MM-AAAA'),
    'DD/MM/AAAA': formatar(data, 'DD/MM/AAAA'),
  };
}

/** Situação da edição: 'publicado' | 'naoPublicado' | 'emAtraso'. */
export const SITUACOES = [
  { valor: 'publicado', rotulo: 'Diário publicado' },
  { valor: 'naoPublicado', rotulo: 'Diário NÃO publicado (enviar print)' },
  { valor: 'emAtraso', rotulo: 'Diário publicado EM ATRASO' },
];

/** Linhas de cabeçalho/rodapé que não devem ir para o corpo do e-mail. */
export function ehLixoDePagina(linha, extras = []) {
  const l = linha.trim();
  if (!l) return false;
  if (/^\d{1,3}$/.test(l)) return true;
  if (/^P[áa]gina\s+\d+/i.test(l)) return true;
  if (/ISSN\s*[\d-]+/i.test(l)) return true;
  if (/Documento assinado digitalmente/i.test(l)) return true;
  if (/pode ser verificado no endere[çc]o eletr[ôo]nico/i.test(l)) return true;
  if (/in\.gov\.br\/autenticidade/i.test(l)) return true;
  return extras.some((r) => r.test(l));
}

export function tirarLixo(linhas, extras = []) {
  return linhas.filter((l) => !ehLixoDePagina(l, extras));
}

/** Junta linhas de um bloco preservando parágrafos (linha em branco). */
export function juntarBloco(linhas) {
  return linhas.join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
