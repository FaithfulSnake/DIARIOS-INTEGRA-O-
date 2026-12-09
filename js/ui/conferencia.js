/* =============================================================================
 * conferencia.js — tela de conferência: prova, no próprio diário, de onde saiu
 * cada item do e-mail / relatório.
 *
 *   - escolhe o diário e o item (listas suspensas) ou toca na lista lateral;
 *   - mostra a(s) página(s) do PDF com o trecho grifado em amarelo (o que foi
 *     encontrado) e um colchete vermelho na margem (a publicação inteira);
 *   - TCE/MA: mostra a separação automática das publicações da edição;
 *   - dá para marcar/desmarcar, editar e remover o item ali mesmo;
 *   - baixa o PDF GRIFADO (só as páginas usadas, texto continua selecionável).
 * Sem PDF (arquivo .txt) a página é desenhada como texto, com os mesmos grifos.
 * ========================================================================== */

import { h, botao, toast, trocar, confirmar, textarea, input } from './dom.js';
import { abrirPdf, caixasDaPagina } from '../core/pdf.js';
import { montarProvas, marcasDaProva, casarCaixas, geometriaNaPagina, paginasDaProva, nomeGrifado } from '../core/grifos.js';
import { gerarPdfGrifado } from '../core/pdf-grifado.js';
import { salvarArquivo } from './plataforma.js';

const ESTADOS = {
  usado: { rotulo: 'vai no e-mail/relatório', classe: 'usado' },
  conferir: { rotulo: 'conferir', classe: 'conferir' },
  fora: { rotulo: 'ficou de fora', classe: 'fora' },
  neutro: { rotulo: 'informativo', classe: 'neutro' },
};
const FILTROS = [
  { id: 'principais', rotulo: 'Usados e a conferir', ok: (p) => p.estado === 'usado' || p.estado === 'conferir' || p.estado === 'fora' },
  { id: 'todos', rotulo: 'Tudo', ok: () => true },
];

/** Leitores de PDF abertos por diário (reaproveitados entre aberturas da tela). */
const leitores = new WeakMap();

async function leitorDe(st) {
  const arquivos = [st.arquivo, ...(st.extras || [])].filter(Boolean);
  const chave = st.doc;
  const antigo = leitores.get(chave);
  if (antigo && antigo.arquivos.length === arquivos.length && antigo.arquivos.every((f, k) => f === arquivos[k])) return antigo;
  const l = { arquivos, fontes: [], caixas: new Map(), texto: true };
  try {
    if (arquivos.length && arquivos.every((f) => /\.pdf$/i.test(f.name || '') || f.type === 'application/pdf')) {
      let inicio = 0;
      for (const f of arquivos) {
        const pdf = await abrirPdf(await f.arrayBuffer());
        l.fontes.push({ pdf, inicio, total: pdf.numPages });
        inicio += pdf.numPages;
      }
      l.texto = inicio !== st.doc.paginas.length;
    }
  } catch (e) { console.warn('conferência: PDF não abriu, mostrando o texto', e); l.texto = true; }
  leitores.set(chave, l);
  return l;
}

/**
 * Abre a conferência.
 * @param {{estados:object, nomes:object, aba:string, provaId?:string, onMudou:(aba:string)=>void}} op
 *   nomes: { tcema: 'TCE/MA', … } — só os diários analisados entram na lista
 */
export function abrirConferencia({ estados, nomes, aba, provaId, onMudou }) {
  const disponiveis = Object.keys(nomes).filter((a) => estados[a]?.resultado && estados[a]?.doc && estados[a].resultado.situacao !== 'naoPublicado');
  if (!disponiveis.length) { toast('Analise um diário primeiro.', 'erro'); return; }
  if (!disponiveis.includes(aba)) aba = disponiveis[0];

  const mudou = new Set();
  let provas = [];
  let atual = null;
  let filtro = 'principais';
  let zoom = 1;
  let zoomAuto = true; // celular: abre ampliado na coluna da publicação; −/+ desligam
  let separacao = false;
  let extras = []; // páginas vizinhas pedidas
  let geracao = 0; // cancela desenhos antigos

  const dlg = h('dialog', { class: 'conf', 'aria-label': 'Conferência no diário' });
  const selDiario = h('select', { class: 'conf-sel', 'aria-label': 'Diário' }, disponiveis.map((a) => h('option', { value: a, selected: a === aba }, nomes[a])));
  const selProva = h('select', { class: 'conf-sel conf-sel-item', 'aria-label': 'Item' });
  const contador = h('span', { class: 'conf-contador' });
  const lista = h('div', { class: 'conf-lista', role: 'listbox', 'aria-label': 'Itens' });
  const detalhe = h('div', { class: 'conf-detalhe' });
  const paginasEl = h('div', { class: 'conf-paginas' });
  const corpo = h('div', { class: 'conf-corpo' }, h('aside', { class: 'conf-lado' }, lista), h('section', { class: 'conf-principal' }, detalhe, paginasEl));
  const btnLista = botao('Lista', () => corpo.classList.toggle('com-lista'), { classe: 'btn-sec btn-peq conf-btn-lista', titulo: 'Mostrar/ocultar a lista de itens' });
  const chkSep = h('label', { class: 'conf-chk' }, h('input', { type: 'checkbox', onchange: (e) => { separacao = e.target.checked; desenharPaginas(); } }), ' Separação das publicações');
  const selFiltro = h('select', { class: 'conf-sel', 'aria-label': 'Filtro' }, FILTROS.map((f) => h('option', { value: f.id }, f.rotulo)));
  selFiltro.addEventListener('change', () => { filtro = selFiltro.value; preencherItens(); });

  const fechar = () => { dlg.close(); };
  dlg.addEventListener('close', () => { geracao++; dlg.remove(); for (const a of mudou) onMudou?.(a); });
  dlg.addEventListener('keydown', (e) => {
    if (e.target.closest('textarea, input, select')) return;
    if (e.key === 'ArrowRight' || e.key === 'j') { e.preventDefault(); passo(1); }
    if (e.key === 'ArrowLeft' || e.key === 'k') { e.preventDefault(); passo(-1); }
  });

  dlg.append(
    h('header', { class: 'conf-topo' },
      h('div', { class: 'conf-linha' },
        h('strong', { class: 'conf-titulo' }, 'Conferência no diário'),
        h('span', { class: 'conf-legenda' }, h('i', { class: 'lg-amarelo' }), 'encontrado', h('i', { class: 'lg-vermelho' }), 'publicação usada', h('i', { class: 'lg-ambar' }), 'conferir', h('i', { class: 'lg-cinza' }), 'de fora'),
        botao('✕', fechar, { classe: 'btn-link conf-fechar', titulo: 'Fechar (Esc)' })),
      h('div', { class: 'conf-linha conf-controles' },
        selDiario,
        h('div', { class: 'conf-nav conf-passos' }, botao('‹', () => passo(-1), { classe: 'btn-sec btn-peq', titulo: 'Item anterior (←)' }), contador, botao('›', () => passo(1), { classe: 'btn-sec btn-peq', titulo: 'Próximo item (→)' })),
        selProva,
        h('div', { class: 'conf-ferramentas' },
          btnLista, selFiltro,
          h('div', { class: 'conf-nav' }, botao('−', () => { zoomAuto = false; zoom = Math.max(0.5, zoom - 0.15); desenharPaginas(); }, { classe: 'btn-sec btn-peq', titulo: 'Diminuir' }),
            botao('+', () => { zoomAuto = false; zoom = Math.min(3, zoom + 0.15); desenharPaginas(); }, { classe: 'btn-sec btn-peq', titulo: 'Aumentar' })),
          chkSep,
          botao('PDF grifado', () => baixarGrifado(false), { classe: 'btn-sec btn-peq', icone: '⬇', titulo: 'Só as páginas deste item, grifadas' }),
          botao('Todos os usados', () => baixarGrifado(true), { classe: 'btn-pri btn-peq', icone: '⬇', titulo: 'Um PDF com as páginas de todos os itens que vão no e-mail/relatório' })))),
    corpo);
  document.body.append(dlg);
  dlg.showModal();

  selDiario.addEventListener('change', () => { aba = selDiario.value; carregarDiario(); });
  selProva.addEventListener('change', () => selecionar(provas.find((p) => p.id === selProva.value)));

  /* ---------------------------------------------------------------- dados */

  function visiveis() {
    const f = FILTROS.find((x) => x.id === filtro);
    return provas.filter((p) => f.ok(p) || p === atual);
  }

  function carregarDiario(idInicial) {
    const st = estados[aba];
    provas = montarProvas(aba, st.resultado, st.doc);
    chkSep.hidden = aba !== 'tcema';
    const inicial = provas.find((p) => p.id === idInicial) || provas.find((p) => p.estado === 'usado') || provas.find((p) => p.estado === 'conferir') || provas[0] || null;
    if (inicial && !FILTROS[0].ok(inicial)) { filtro = 'todos'; selFiltro.value = 'todos'; }
    preencherItens();
    selecionar(inicial);
  }

  function preencherItens() {
    const vs = visiveis();
    const grupos = new Map();
    for (const p of vs) { if (!grupos.has(p.grupo)) grupos.set(p.grupo, []); grupos.get(p.grupo).push(p); }
    trocar(selProva, vs.length ? [...grupos].map(([g, ps]) => h('optgroup', { label: g }, ps.map((p) => h('option', { value: p.id, selected: p === atual }, `${p.estado === 'usado' ? '● ' : p.estado === 'conferir' ? '◆ ' : '○ '}${p.rotulo}`))))
      : h('option', { value: '' }, 'Nada encontrado nesta edição'));
    trocar(lista, vs.length ? [...grupos].map(([g, ps]) => h('div', { class: 'conf-grupo' },
      h('div', { class: 'conf-grupo-tit' }, g, h('small', {}, ` ${ps.length}`)),
      ps.map((p) => itemLista(p)))) : h('p', { class: 'vazio' }, 'Nenhum achado nesta edição — nada a provar.'));
    atualizarContador();
  }

  function itemLista(p) {
    const temIncluir = p.ref && typeof p.ref.incluir === 'boolean';
    const el = h('div', { class: `conf-item est-${p.estado} ${p === atual ? 'ativo' : ''}`, role: 'option', 'aria-selected': String(p === atual), tabindex: 0, dataset: { id: p.id },
      onclick: (e) => { if (!e.target.closest('input')) selecionar(p); },
      onkeydown: (e) => { if (e.key === 'Enter') selecionar(p); } },
    temIncluir ? h('input', { type: 'checkbox', checked: p.ref.incluir, title: 'Vai no e-mail/relatório', onchange: (e) => alternarIncluir(p, e.target.checked) }) : h('span', { class: 'conf-bolinha' }),
    h('div', { class: 'conf-item-txt' }, h('span', {}, p.rotulo), h('small', {}, `p. ${p.p}${p.pFim !== p.p ? `–${p.pFim}` : ''} · ${ESTADOS[p.estado]?.rotulo || ''}`)));
    return el;
  }

  function atualizarContador() {
    const vs = visiveis();
    const k = vs.indexOf(atual);
    contador.textContent = vs.length ? `${k + 1} de ${vs.length}` : '0';
  }

  function passo(d) {
    const vs = visiveis();
    if (!vs.length) return;
    const k = vs.indexOf(atual);
    selecionar(vs[(k + d + vs.length) % vs.length]);
  }

  function selecionar(p) {
    atual = p || null;
    extras = [];
    selProva.value = p ? p.id : '';
    for (const el of lista.querySelectorAll('.conf-item')) {
      const on = el.dataset.id === p?.id;
      el.classList.toggle('ativo', on);
      el.setAttribute('aria-selected', String(on));
      if (on) el.scrollIntoView({ block: 'nearest' });
    }
    atualizarContador();
    desenharDetalhe();
    desenharPaginas();
    corpo.classList.remove('com-lista');
  }

  function marcarMudou() { mudou.add(aba); }

  function alternarIncluir(p, v) {
    p.ref.incluir = v;
    p.estado = v ? 'usado' : (p.tipo === 'entrada' ? 'fora' : 'fora');
    if (!v && !p.motivo) p.motivo = 'Desmarcado na conferência.';
    marcarMudou();
    preencherItens();
    if (p === atual) { desenharDetalhe(); desenharPaginas(); }
  }

  /* -------------------------------------------------------------- detalhe */

  function desenharDetalhe() {
    const p = atual;
    if (!p) { trocar(detalhe, h('p', { class: 'vazio' }, 'Nada a mostrar.')); return; }
    const est = ESTADOS[p.estado] || ESTADOS.neutro;
    const linhas = [
      h('div', { class: 'conf-det-cab' },
        h('span', { class: `conf-chip est-${p.estado}` }, est.rotulo),
        h('strong', {}, p.titulo || p.rotulo),
        h('small', {}, ` · p. ${p.p}${p.pFim !== p.p ? `–${p.pFim}` : ''}`)),
      p.detalhe ? h('div', { class: 'conf-det-sub' }, p.detalhe) : null,
      p.motivo && p.estado !== 'usado' ? h('div', { class: 'conf-det-motivo' }, p.motivo) : null,
    ];
    const acoes = [];
    if (p.ref && typeof p.ref.incluir === 'boolean') {
      acoes.push(h('label', { class: 'conf-chk' }, h('input', { type: 'checkbox', checked: p.ref.incluir, onchange: (e) => alternarIncluir(p, e.target.checked) }), p.aba === 'tcema' ? ' Entra no relatório' : ' Entra no e-mail'));
    }
    if (p.tipo === 'entrada') {
      acoes.push(botao('Editar', () => editarEntrada(p), { classe: 'btn-sec btn-peq', icone: '✎' }));
      acoes.push(botao('Remover do relatório', () => removerEntrada(p), { classe: 'btn-peq btn-perigo' }));
    } else if (p.editavel === 'ato') {
      acoes.push(botao('Editar', () => editarAto(p), { classe: 'btn-sec btn-peq', icone: '✎' }));
    } else if (p.tipo === 'publicacao' && aba === 'tcema') {
      const ent = estados.tcema.resultado.entradas.find((e) => e.bloco === p.ref.k);
      if (ent) acoes.push(botao('Ver a entrada do relatório', () => selecionar(provas.find((x) => x.id === `t-${ent.id}`)), { classe: 'btn-sec btn-peq' }));
      else acoes.push(botao('Adicionar ao relatório', () => adicionarPublicacao(p), { classe: 'btn-sec btn-peq', icone: '+' }));
    }
    if (acoes.length) linhas.push(h('div', { class: 'linha-botoes compacta' }, acoes));
    linhas.push(h('div', { class: 'conf-editor' }));
    trocar(detalhe, linhas);
  }

  function editarEntrada(p) {
    const e = p.ref;
    const caixaEd = detalhe.querySelector('.conf-editor');
    const ok = () => { marcarMudou(); p.titulo = e.titulo; toast('Entrada atualizada.'); };
    trocar(caixaEd,
      h('label', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Título'), textarea(e.titulo, (v) => { e.titulo = v; ok(); }, { linhas: 1 })),
      h('label', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Processo nº'), input(e.processo, (v) => { e.processo = v; ok(); })),
      h('label', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Situação'), textarea(e.situacao, (v) => { e.situacao = v; ok(); }, { linhas: 4 })),
      h('label', { class: 'campo' }, h('span', { class: 'rotulo' }, 'OBS. (sai em vermelho)'), textarea(e.obs || '', (v) => { e.obs = v; ok(); }, { linhas: 2 })),
      h('small', {}, 'Os outros campos estão na aba, no card do Relatório Diário.'));
  }

  function removerEntrada(p) {
    if (!confirmar('Remover esta entrada do relatório?')) return;
    const ents = estados.tcema.resultado.entradas;
    const k = ents.indexOf(p.ref);
    if (k >= 0) ents.splice(k, 1);
    marcarMudou();
    const id = p.id;
    provas = provas.filter((x) => x.id !== id);
    toast('Entrada removida.');
    preencherItens();
    selecionar(visiveis()[0] || null);
  }

  function editarAto(p) {
    const a = p.ref;
    const caixaEd = detalhe.querySelector('.conf-editor');
    trocar(caixaEd,
      h('label', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Título'), input(a.titulo, (v) => { a.titulo = v; p.titulo = v; marcarMudou(); })),
      h('label', { class: 'campo' }, h('span', { class: 'rotulo' }, 'Ementa (vai no "Destaco:")'), textarea(a.ementa, (v) => { a.ementa = v; marcarMudou(); }, { linhas: 3 })));
  }

  function adicionarPublicacao(p) {
    const r = estados.tcema.resultado;
    const pub = p.ref;
    const e = {
      id: `m${Date.now()}`, bloco: pub.k, p: pub.p, pFim: pub.pFim, inicio: pub.inicio, fim: pub.fim, iDecisorio: pub.iDecisorio,
      titulo: pub.entidade ? pub.entidade.toUpperCase() : 'ENTE A IDENTIFICAR', processo: pub.processo || '', natureza: pub.natureza || pub.tipo || '',
      responsavel: pub.responsavel || '', situacao: '', obs: '', exGestor: false, marcador: '', incluir: true, manual: true,
      decisorio: pub.numeroAto || '', tipoPublicacao: pub.tipo, orgao: pub.orgao, termos: [], anotacoes: ['adicionada na conferência'], portas: ['manual'],
      textoBloco: estados.tcema.doc.linhas.slice(pub.inicio, pub.fim + 1).map((l) => l.texto).join('\n'),
    };
    r.entradas.push(e);
    marcarMudou();
    provas = montarProvas('tcema', r, estados.tcema.doc);
    toast('Publicação adicionada ao fim do relatório. Complete a Situação.');
    preencherItens();
    selecionar(provas.find((x) => x.id === `t-${e.id}`));
  }

  /* -------------------------------------------------------------- páginas */

  async function desenharPaginas() {
    const minha = ++geracao;
    const st = estados[aba];
    const p = atual;
    if (!p) { trocar(paginasEl); return; }
    const doc = st.doc;
    const ps = [...new Set([...paginasDaProva(doc, p), ...extras])].sort((a, b) => a - b);
    trocar(paginasEl, h('div', { class: 'conf-carregando' }, 'Abrindo o diário…'));
    const leitor = await leitorDe(st);
    if (minha !== geracao) return;
    const larguraBase = Math.min(paginasEl.clientWidth || 800, 1100) - 4;
    const nodos = [];
    const antes = ps[0] > 1 ? botao(`‹ Página ${ps[0] - 1}`, () => { extras.push(ps[0] - 1); desenharPaginas(); }, { classe: 'btn-link btn-peq' }) : null;
    const total = doc.paginas.length;
    const depois = ps[ps.length - 1] < total ? botao(`Página ${ps[ps.length - 1] + 1} ›`, () => { extras.push(ps[ps.length - 1] + 1); desenharPaginas(); }, { classe: 'btn-link btn-peq' }) : null;
    trocar(paginasEl, antes ? h('div', { class: 'conf-vizinha' }, antes) : null);
    let primeiraMarca = null;
    for (const n of ps) {
      const caixaPg = h('div', { class: 'conf-pagina' }, h('div', { class: 'conf-pagina-num' }, `Página ${n} de ${total}`));
      paginasEl.append(caixaPg);
      nodos.push(caixaPg);
      try {
        const m = leitor.texto ? desenharTexto(caixaPg, doc, n, p) : await desenharPdf(caixaPg, leitor, doc, n, p, larguraBase * zoom, minha);
        if (minha !== geracao) return;
        if (!primeiraMarca && m) primeiraMarca = m;
      } catch (e) {
        console.error(e);
        caixaPg.append(h('div', { class: 'erro' }, `Não consegui desenhar a página ${n}: ${e.message}`));
      }
    }
    if (depois) paginasEl.append(h('div', { class: 'conf-vizinha' }, depois));
    if (primeiraMarca && !extras.length) mostrar(primeiraMarca);
  }

  /** Rola até o grifo: centraliza na vertical e encosta a borda esquerda da publicação no canto da tela. */
  function mostrar(el) {
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const cont = el.closest('.conf-principal');
    if (!cont) return;
    const r = el.getBoundingClientRect();
    const c = cont.getBoundingClientRect();
    if (r.left < c.left || r.right > c.right) cont.scrollLeft += r.left - c.left - 12;
  }

  /** Grifos e colchetes de uma página (coordenadas do PDF) para as provas a desenhar. */
  function camadasDaPagina(doc, n, p, caixaDe) {
    const desenhar = [p];
    const out = [];
    for (const pv of desenhar) {
      const g = geometriaNaPagina(doc, pv, marcasDaProva(doc, pv), n, caixaDe);
      out.push({ pv, ...g, principal: pv === p });
    }
    if (separacao && aba === 'tcema') {
      for (const pv of provas.filter((x) => x.tipo === 'publicacao' && x.p <= n && x.pFim >= n)) {
        const g = geometriaNaPagina(doc, { ...pv, chaves: [] }, [], n, caixaDe);
        out.push({ pv, realces: [], blocos: g.blocos, separacao: true });
      }
    }
    return out;
  }

  async function desenharPdf(caixaPg, leitor, doc, n, p, largura, minha) {
    const f = leitor.fontes.find((x) => n > x.inicio && n <= x.inicio + x.total);
    const page = await f.pdf.getPage(n - f.inicio);
    const vp1 = page.getViewport({ scale: 1 });
    if (!leitor.caixas.has(n)) leitor.caixas.set(n, await caixasDaPagina(page));
    const mapa = casarCaixas(doc, n, leitor.caixas.get(n));
    if (zoomAuto && largura < 700) {
      // tela estreita: amplia até a coluna da publicação ocupar a largura da tela (a página inteira fica ilegível)
      const { blocos } = geometriaNaPagina(doc, p, [], n, (i) => mapa.get(i));
      if (blocos.length) {
        const larg = Math.max(...blocos.map((b) => b.x1)) - Math.min(...blocos.map((b) => b.x0));
        largura *= Math.min(3, Math.max(1, vp1.width / (larg + 40)));
      }
    }
    const vp = page.getViewport({ scale: largura / vp1.width });
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const canvas = h('canvas', { class: 'conf-canvas', width: Math.floor(vp.width * dpr), height: Math.floor(vp.height * dpr) });
    canvas.style.width = `${Math.floor(vp.width)}px`;
    canvas.style.height = `${Math.floor(vp.height)}px`;
    const folha = h('div', { class: 'conf-folha', style: { width: `${Math.floor(vp.width)}px`, height: `${Math.floor(vp.height)}px` } }, canvas);
    const camada = h('div', { class: 'conf-camada' });
    folha.append(camada);
    caixaPg.append(folha);
    const rect = (r) => {
      const [a, b, c, d] = vp.convertToViewportRectangle([r.x0, r.y0, r.x1, r.y1]);
      return { left: Math.min(a, c), top: Math.min(b, d), width: Math.abs(c - a), height: Math.abs(d - b) };
    };
    const primeira = desenharCamadas(camada, camadasDaPagina(doc, n, p, (i) => mapa.get(i)), rect);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined }).promise;
    if (minha !== geracao) return null;
    return primeira;
  }

  function desenharCamadas(camada, camadas, rect) {
    let primeira = null;
    for (const c of camadas) {
      const cls = c.separacao ? 'sep' : `est-${c.pv.estado}`;
      c.blocos.forEach((b, k) => {
        const r = rect(b);
        const el = h('div', { class: `conf-bloco ${cls} ${c.principal ? 'principal' : ''}`, style: { left: `${r.left - 9}px`, top: `${r.top - 2}px`, width: `${r.width + 12}px`, height: `${r.height + 4}px` },
          title: c.pv.rotulo, onclick: c.separacao ? () => { const alvo = provas.find((x) => x.id === c.pv.id); if (alvo && alvo !== atual) { if (filtro !== 'todos') { filtro = 'todos'; selFiltro.value = 'todos'; preencherItens(); } selecionar(alvo); } } : null });
        if (k === 0 && c.separacao) {
          const num = (/^(\d+)\./.exec(c.pv.rotulo) || [])[1];
          if (num) el.append(h('span', { class: 'conf-num' }, num));
          el.append(h('span', { class: 'conf-etiqueta' }, c.pv.rotulo.replace(/^\d+\.\s*/, '').replace(/ · p\. \d+$/, '')));
        }
        camada.append(el);
        if (c.principal && !primeira) primeira = el;
      });
      for (const g of c.realces) {
        const r = rect(g);
        const el = h('div', { class: `conf-grifo ${g.tipo}`, style: { left: `${r.left - 1}px`, top: `${r.top}px`, width: `${r.width + 2}px`, height: `${r.height}px` } });
        camada.append(el);
        if (c.principal && !primeira) primeira = el;
      }
    }
    return primeira;
  }

  function desenharTexto(caixaPg, doc, n, p) {
    const folha = h('div', { class: 'conf-folha conf-folha-texto', style: { fontSize: `${Math.round(13 * zoom)}px` } });
    const marcas = marcasDaProva(doc, p);
    const porLinha = new Map();
    for (const m of marcas) { if (!porLinha.has(m.i)) porLinha.set(m.i, []); porLinha.get(m.i).push(m); }
    let primeira = null;
    for (const l of doc.linhas.filter((x) => x.p === n)) {
      const na = l.i >= p.ini && l.i <= p.fim;
      const el = h('div', { class: `conf-tl ${na ? `na-prova est-${p.estado}` : ''}` });
      const ms = (porLinha.get(l.i) || []).sort((a, b) => a.ini - b.ini);
      let k = 0;
      for (const m of ms) {
        if (m.ini < k) continue;
        el.append(l.texto.slice(k, m.ini), h('mark', { class: `conf-grifo-txt ${m.tipo}` }, l.texto.slice(m.ini, m.fim)));
        k = m.fim;
      }
      el.append(l.texto.slice(k) || ' ');
      folha.append(el);
      if ((na || ms.length) && !primeira) primeira = el;
    }
    caixaPg.append(folha);
    return primeira;
  }

  /* ----------------------------------------------------------- PDF grifado */

  async function baixarGrifado(todos) {
    const st = estados[aba];
    const leitor = await leitorDe(st);
    if (leitor.texto) { toast('O PDF grifado precisa do PDF original da edição (este diário foi lido de texto).', 'erro', 6000); return; }
    const sel = todos ? provas.filter((p) => p.estado === 'usado' && p.tipo !== 'publicacao') : [atual].filter(Boolean);
    if (!sel.length) { toast(todos ? 'Nenhum item marcado para o e-mail/relatório.' : 'Escolha um item.', 'erro'); return; }
    try {
      toast('Gerando o PDF grifado…', 'info');
      const bytes = await gerarPdfGrifado({ arquivos: leitor.arquivos, doc: st.doc, provas: sel });
      const nome = todos ? nomeGrifado(aba, aba === 'tcema' ? null : sel[0], st.resultado.data).replace(/\.pdf$/, aba === 'tcema' ? '_TODOS.pdf' : '.pdf') : nomeGrifado(aba, sel[0], st.resultado.data);
      const res = await salvarArquivo(nome, new Blob([bytes], { type: 'application/pdf' }), 'application/pdf');
      toast(`Baixado: ${res.nome}`);
    } catch (e) { toast(`Não consegui gerar: ${e.message}`, 'erro', 7000); }
  }

  carregarDiario(provaId);
  return dlg;
}
