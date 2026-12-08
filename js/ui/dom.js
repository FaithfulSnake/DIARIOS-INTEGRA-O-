/* dom.js — utilidades pequenas de interface (sem framework) */

/** Cria elemento. attrs: class, on{Evento}, dataset, style (obj), demais viram atributos/propriedades. */
export function h(tag, attrs = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else if (k === 'value' || k === 'checked' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  anexar(el, filhos);
  return el;
}

function anexar(el, filhos) {
  for (const f of filhos.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
}

export function limpar(el) { while (el.firstChild) el.firstChild.remove(); return el; }

export function trocar(el, ...filhos) { limpar(el); anexar(el, filhos); return el; }

let caixaAvisos = null;
export function toast(msg, tipo = 'ok', ms = 3200) {
  if (!caixaAvisos) { caixaAvisos = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(caixaAvisos); }
  const t = h('div', { class: `toast toast-${tipo}` }, msg);
  caixaAvisos.append(t);
  setTimeout(() => { t.classList.add('saindo'); setTimeout(() => t.remove(), 300); }, ms);
}

export function debounce(fn, ms = 400) {
  let id;
  return (...a) => { clearTimeout(id); id = setTimeout(() => fn(...a), ms); };
}

export function confirmar(msg) { return window.confirm(msg); }

/** Card com título, ícone numérico opcional e corpo. */
export function card(titulo, { passo, extra, id, classe } = {}, ...corpo) {
  return h('section', { class: `card ${classe || ''}`, id },
    h('header', { class: 'card-cab' },
      passo ? h('span', { class: 'passo' }, passo) : null,
      h('h2', {}, titulo),
      extra ? h('div', { class: 'card-extra' }, extra) : null),
    h('div', { class: 'card-corpo' }, corpo));
}

export function campo(rotulo, entrada, ajuda) {
  return h('label', { class: 'campo' }, h('span', { class: 'rotulo' }, rotulo), entrada, ajuda ? h('small', { class: 'ajuda' }, ajuda) : null);
}

export function botao(texto, onclick, { classe = '', titulo, desabilitado, icone } = {}) {
  return h('button', { type: 'button', class: `btn ${classe}`, onclick, title: titulo, disabled: !!desabilitado }, icone ? h('span', { class: 'ico', 'aria-hidden': 'true' }, icone) : null, texto);
}

export function selo(texto, tipo = 'neutro') { return h('span', { class: `selo selo-${tipo}` }, texto); }

/** Ajusta a altura de um textarea ao conteúdo. */
export function autoAltura(ta, max = 520) {
  const f = () => { ta.style.height = 'auto'; ta.style.height = Math.min(max, ta.scrollHeight + 2) + 'px'; };
  ta.addEventListener('input', f);
  requestAnimationFrame(f);
  return ta;
}

export function textarea(valor, oninput, { linhas = 3, classe = '', placeholder } = {}) {
  const ta = h('textarea', { rows: linhas, class: classe, placeholder, value: valor ?? '' });
  ta.value = valor ?? '';
  ta.addEventListener('input', () => oninput?.(ta.value));
  return autoAltura(ta);
}

export function input(valor, oninput, { tipo = 'text', placeholder, classe = '' } = {}) {
  const el = h('input', { type: tipo, class: classe, placeholder });
  el.value = valor ?? '';
  el.addEventListener('input', () => oninput?.(tipo === 'checkbox' ? el.checked : el.value));
  return el;
}

export function caixa(marcado, onchange, rotulo) {
  const el = h('input', { type: 'checkbox' });
  el.checked = !!marcado;
  el.addEventListener('change', () => onchange?.(el.checked));
  return h('label', { class: 'caixa' }, el, h('span', {}, rotulo));
}

export function seletor(valor, opcoes, onchange) {
  const el = h('select', {}, opcoes.map((o) => h('option', { value: o.valor ?? o, selected: (o.valor ?? o) === valor }, o.rotulo ?? o)));
  el.value = valor;
  el.addEventListener('change', () => onchange?.(el.value));
  return el;
}
