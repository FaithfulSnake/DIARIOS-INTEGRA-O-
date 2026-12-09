/* =============================================================================
 * app.js — Grifo (diários oficiais lidos, grifados e prontos para enviar)
 *
 * Uma tela só, usada pela extensão do navegador e pela versão Termux:
 *   Início   → jogue um ou vários PDFs; cada um é reconhecido (TCE/MA, DOU,
 *              DOE MA, DOM SLZ), vai para a sua aba e já sai analisado
 *   4 abas   → Analisar (edição → resultado editável → documentos → e-mail)
 *              Configurar buscas (o que procurar naquele diário + buscas novas)
 *   Ajustes  → IA opcional, leitura do PDF, tema, backup
 * ========================================================================== */

import { h, card, campo, botao, input, seletor, selo, toast, trocar, confirmar } from './dom.js';
import { P, detectarPlataforma, ehTermux, salvarArquivo, lerRecente, baixarDoLink, abrirUrlNoAparelho, usarPasta } from './plataforma.js';
import { carregar, salvar, mesclarConfig, estruturar } from '../core/storage.js';
import { PADROES } from '../config/defaults.js';
import { extrairPaginasArquivo } from '../core/pdf.js';
import { montarDocumento, documentoDeTexto, executarBusca } from '../core/texto.js';
import { hoje, formatar } from '../core/datas.js';
import { montarEml, copiar, copiarHtml, textoParaHtml, textoPuro } from '../core/email.js';
import { identificarDiario, TIPOS } from '../diarios/identificar.js';
import { analisarTcema, montarEmailTcema, nomeArquivoRelatorio } from '../diarios/tcema.js';
import { analisarDou, montarEmailDou } from '../diarios/dou.js';
import { analisarDoema, montarEmailDoema } from '../diarios/doema.js';
import { analisarDomslz, montarEmailDomslz } from '../diarios/domslz.js';
import { cardEdicao, cardEmail, cardPerguntaIA, nomeArquivoPadrao, dataTexto, linhaSalvo, blocoRecentes } from './comum-ui.js';
import { montarConfigurador } from './config-ui.js';
import { renderTcema } from './abas/tcema-ui.js';
import { renderDou, renderDoema, renderDomslz } from './abas/fanjas-ui.js';
import { renderAjustes } from './abas/ajustes-ui.js';
import { abrirConferencia } from './conferencia.js';
import { montarProvas, nomeGrifado } from '../core/grifos.js';
import { gerarPdfGrifado } from '../core/pdf-grifado.js';

export const VERSAO = '2.0.0';
const DIARIOS = ['tcema', 'dou', 'doema', 'domslz'];
const ABAS = [
  { id: 'inicio', rotulo: 'Início' },
  ...DIARIOS.map((id) => ({ id, rotulo: TIPOS[id].rotulo })),
  { id: 'ajustes', rotulo: 'Ajustes' },
];
const ANALISADORES = { tcema: analisarTcema, dou: analisarDou, doema: analisarDoema, domslz: analisarDomslz };
const RENDER = { tcema: renderTcema, dou: renderDou, doema: renderDoema, domslz: renderDomslz };
const ARQUIVO_PADRAO = { dou: '{AAAA.MM.DD} DOU.pdf', doema: '{AAAA.MM.DD} DOE MA.pdf', domslz: '{AAAA.MM.DD} DOM SLZ.pdf' };

const cfgs = {};
let global = estruturar(PADROES.global);
const estados = Object.fromEntries(DIARIOS.map((d) => [d, novoEstado()]));
const modos = Object.fromEntries(DIARIOS.map((d) => [d, 'analisar']));
const fila = []; // arquivos jogados no Início
let abaAtual = 'inicio';
let linkPendente = null; // { url, aba } — PDF que veio do menu da extensão e precisa de um toque para autorizar o site
let raiz;
let navEl;

function novoEstado() {
  return {
    arquivo: null, extras: [], doc: null, data: null, dataManual: false, situacao: 'publicado', dataAcesso: null, link: '',
    resultado: null, email: null, corpoEditado: false, destaquesExtras: [], obsEmail: '', jurisprudencias: [], retificacao: '',
    pautaDoc: null, informativoJson: '', relatorioDocx: null, ident: null,
  };
}

/* ========================================================= configurações */

async function carregarConfigs() {
  for (const k of DIARIOS) cfgs[k] = mesclarConfig(PADROES[k], await carregar(`cfg.${k}`, null));
  global = mesclarConfig(PADROES.global, await carregar('cfg.global', null));
}

const salvarCfg = (aba) => salvar(`cfg.${aba}`, cfgs[aba]);
const salvarGlobal = () => salvar('cfg.global', global);

async function exportarTudo() {
  return { app: 'grifo', versao: VERSAO, exportadoEm: new Date().toISOString(), configs: Object.fromEntries(DIARIOS.map((k) => [k, cfgs[k]])), global: { ...global, ia: { ...global.ia, chave: '' } } };
}

async function importarTudo(j) {
  for (const k of DIARIOS) {
    if (!j.configs?.[k]) continue;
    cfgs[k] = mesclarConfig(PADROES[k], j.configs[k]);
    await salvarCfg(k);
  }
  if (j.global) {
    const chave = global.ia.chave;
    global = mesclarConfig(PADROES.global, j.global);
    global.ia.chave = chave;
    await salvarGlobal();
  }
  aplicarTema();
  render();
}

function aplicarTema() {
  const t = global.tema;
  if (t === 'claro') document.documentElement.dataset.theme = 'light';
  else if (t === 'escuro') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
}

/* ============================================================== análise */

/** Lê o PDF/TXT da aba (uma vez só, mesmo que peçam duas vezes ao mesmo tempo). */
function garantirDoc(st, onProgress) {
  if (st.doc) return Promise.resolve(st.doc);
  if (st._lendo && st._lendoArq === st.arquivo) return st._lendo;
  const arquivos = [st.arquivo, ...(st.extras || [])].filter(Boolean);
  if (!arquivos.length) return Promise.reject(new Error('Carregue o PDF da edição primeiro.'));
  const alvo = st.arquivo;
  st._lendoArq = alvo;
  st._lendo = (async () => {
    const paginas = [];
    for (const [i, f] of arquivos.entries()) {
      const pg = await extrairPaginasArquivo(f, { modo: global.pdf.modo, onProgress: (n, t) => onProgress?.(n, t, arquivos.length > 1 ? `Arquivo ${i + 1}/${arquivos.length} — página ${n} de ${t}…` : null) });
      paginas.push(...pg);
    }
    const doc = montarDocumento(paginas, { nome: arquivos.map((f) => f.name).join(' + ') });
    if (!doc.texto.replace(/\s+/g, '').length) throw new Error('O PDF não tem texto (parece digitalizado/imagem). Passe por OCR e tente de novo.');
    if (st.arquivo === alvo) st.doc = doc;
    return doc;
  })();
  st._lendo.finally(() => { if (st._lendoArq === alvo) st._lendo = null; }).catch(() => {});
  return st._lendo;
}

function opcoesAnalise(aba) {
  const st = estados[aba];
  const fmt = aba === 'dou' ? 'DD/MM/AAAA' : 'DD.MM.AAAA';
  const usarData = st.dataManual || st.situacao === 'naoPublicado';
  return {
    data: usarData ? (st.data || hoje()) : null,
    situacao: st.situacao,
    dataAcesso: st.dataAcesso ? formatar(st.dataAcesso, fmt) : '',
    hoje: hoje(),
    obs: st.obsEmail,
    destaquesExtras: st.destaquesExtras,
  };
}

async function analisar(aba) {
  const st = estados[aba];
  if (aba === 'tcema') st.situacao = 'publicado';
  let doc;
  if (st.situacao === 'naoPublicado') doc = documentoDeTexto('');
  else {
    doc = await garantirDoc(st, (n, t, txt) => st._progresso?.(n, t, txt));
    st._progresso?.(0, 0);
  }
  const r = ANALISADORES[aba](doc, cfgs[aba], opcoesAnalise(aba));
  if (!r.data) r.avisos.unshift('Não consegui ler a data da edição no PDF: informe a data no passo 1 (o assunto e o nome do arquivo dependem dela).');
  if (!st.dataManual && r.data) st.data = r.data;
  st.resultado = r;
  st.jurisprudencias = [];
  st.pautaDoc = null;
  st.destaquesExtras = [];
  st.relatorioDocx = null;
  st.corpoEditado = false;
  st.email = montarEmail(aba);
  return r;
}

function montarEmail(aba) {
  const st = estados[aba];
  const r = st.resultado;
  const cfg = cfgs[aba];
  if (st.dataManual && st.data) r.data = st.data;
  if (aba === 'tcema') {
    const e = montarEmailTcema(cfg, r.data || hoje(), st.obsEmail);
    return { ...e, anexo: st.relatorioDocx?.nome || nomeArquivoRelatorio(cfg, r.data || hoje()) };
  }
  r.situacao = st.situacao;
  const opt = opcoesAnalise(aba);
  if (aba === 'dou') return montarEmailDou(cfg, r, opt);
  if (aba === 'doema') return montarEmailDoema(cfg, r, opt);
  return montarEmailDomslz(cfg, r, opt);
}

function refazerEmail(aba, { forcar = false } = {}) {
  const st = estados[aba];
  if (!st.resultado) return;
  const novo = montarEmail(aba);
  if (st.corpoEditado && !forcar && st.email) {
    st.email.assunto = novo.assunto;
    st.email.anexo = novo.anexo;
    if (!st._avisouEdicao) { toast('O corpo foi editado à mão e foi mantido. Use "Refazer corpo pela análise" para atualizar.', 'info', 5000); st._avisouEdicao = true; }
  } else {
    st.email = { ...novo, para: st.email?.para?.length ? st.email.para : novo.para };
  }
  desenharEmail(aba);
  atualizarNav();
}

/** Anexos que vão dentro do .eml: o PDF da edição (nome padrão) ou o Relatório Diário. */
function anexosDe(aba) {
  const st = estados[aba];
  if (aba === 'tcema') {
    const grifar = st.anexarGrifados !== false && pdfsDaEdicao(st).length > 0;
    if (!st.relatorioDocx && !grifar) return null;
    return async () => {
      const anexos = [];
      if (st.relatorioDocx) anexos.push({ nome: st.relatorioDocx.nome, mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', dados: new Uint8Array(await st.relatorioDocx.blob.arrayBuffer()) });
      if (grifar) anexos.push(...await grifadosTcema(st));
      return anexos;
    };
  }
  if (st.situacao === 'naoPublicado') return null;
  const pdfs = [st.arquivo, ...(st.extras || [])].filter((f) => f && /\.pdf$/i.test(f.name || ''));
  if (!pdfs.length) return null;
  return async () => {
    const base = (st.email?.anexo || `${TIPOS[aba].rotulo}.pdf`).replace(/\.pdf$/i, '');
    return Promise.all(pdfs.map(async (f, i) => ({ nome: pdfs.length > 1 ? `${base} - parte ${i + 1}.pdf` : `${base}.pdf`, mime: 'application/pdf', dados: new Uint8Array(await f.arrayBuffer()) })));
  };
}

const pdfsDaEdicao = (st) => {
  const arqs = [st.arquivo, ...(st.extras || [])].filter(Boolean);
  return arqs.length && arqs.every((f) => /\.pdf$/i.test(f.name || '') || f.type === 'application/pdf') ? arqs : [];
};

/** Um PDF grifado por publicação do relatório (como o escritório manda), juntando as repetidas. */
async function grifadosTcema(st) {
  const r = st.resultado;
  if (!r || !st.doc) return [];
  const provas = montarProvas('tcema', r, st.doc).filter((p) => p.tipo === 'entrada' && p.estado === 'usado');
  const porNome = new Map();
  for (const p of provas) {
    const nome = nomeGrifado('tcema', p, r.data);
    if (!porNome.has(nome)) porNome.set(nome, []);
    porNome.get(nome).push(p);
  }
  const out = [];
  for (const [nome, ps] of porNome) {
    try {
      out.push({ nome, mime: 'application/pdf', dados: await gerarPdfGrifado({ arquivos: pdfsDaEdicao(st), doc: st.doc, provas: ps }) });
    } catch (e) { toast(`Grifado não gerado (${nome}): ${e.message}`, 'erro', 6000); }
  }
  return out;
}

/** Abre a tela de conferência (grifos no próprio diário). */
function conferir(aba, provaId) {
  abrirConferencia({
    estados, aba, provaId,
    nomes: Object.fromEntries(DIARIOS.map((d) => [d, TIPOS[d].rotulo])),
    onMudou: (a) => {
      refazerEmail(a);
      if (abaAtual === a && modos[a] === 'analisar') estados[a]._desenharResultado?.();
      atualizarNav();
    },
  });
}

function barraConferir(aba, st) {
  const r = st.resultado;
  if (!r || r.situacao === 'naoPublicado' || !st.doc) return null;
  const n = montarProvas(aba, r, st.doc).filter((p) => p.estado === 'usado' && p.tipo !== 'publicacao').length;
  return h('div', { class: 'barra-conferir' },
    h('div', {}, h('strong', {}, 'Prova da análise'), h('small', {}, n ? ` · ${n} item(ns) usados, cada um grifado na página de onde saiu` : ' · veja no diário o que foi encontrado e o que ficou de fora')),
    botao('Conferir no diário', () => conferir(aba), { classe: 'btn-pri', icone: '◧' }));
}

/* ========================================================= tela de aba */

function cardEmailAba(aba) {
  const st = estados[aba];
  if (!st.email) return null;
  const cfg = cfgs[aba];
  const extra = [];
  if (aba !== 'tcema' && st.situacao !== 'naoPublicado' && st.arquivo && /\.pdf$/i.test(st.arquivo.name)) {
    extra.push({ texto: 'Salvar PDF com o nome padrão', icone: '⬇', rotuloSalvo: 'PDF', acao: () => salvarArquivo(st.email.anexo, st.arquivo, 'application/pdf') });
  }
  for (const p of cfg.fonte?.pastas || []) extra.push({ texto: p.rotulo, icone: '↗', classe: 'btn-link', acao: () => { abrirUrlNoAparelho(p.url); } });
  const aviso = st.situacao === 'naoPublicado' ? 'Anexe o print da tela com a data e a hora do acesso — e nada mais no corpo.'
    : aba === 'tcema' && !st.relatorioDocx ? `Gere o Relatório Diário (passo 3) para ele ir anexado no .eml (${st.email.anexo})${st.anexarGrifados !== false && pdfsDaEdicao(st).length ? ', junto com os PDFs grifados de cada publicação' : ''}.`
    : aba === 'tcema' && st.anexarGrifados !== false && pdfsDaEdicao(st).length ? `O .eml sai com o relatório (${st.email.anexo}) e um PDF grifado de cada publicação marcada.` : null;
  const em = cardEmail(st, {
    titulo: aba === 'tcema' ? 'E-mail de envio do relatório' : 'E-mail pronto para disparo',
    passo: aba === 'tcema' ? '4' : '3',
    aviso,
    anexos: anexosDe(aba),
    onRefazer: () => refazerEmail(aba, { forcar: true }),
    extraBotoes: extra,
  });
  return em;
}

function cardObsTcema(st) {
  if (!st.resultado) return null;
  const obs = input(st.obsEmail, (v) => { st.obsEmail = v; refazerEmail('tcema'); }, { placeholder: 'Ex.: retificação do processo 1234/2025 — sai em caixa alta no início do corpo' });
  return card('OBS. no e-mail (opcional)', { classe: 'card-fino' }, campo('OBS.', obs));
}

function desenharEmail(aba) {
  const st = estados[aba];
  if (st._caixaEmail) trocar(st._caixaEmail, cardEmailAba(aba));
}

function bannerIdent(aba, st) {
  const el = h('div', { class: 'banner-ident' });
  st._banner = el;
  mostrarIdent(aba, st);
  return el;
}

function mostrarIdent(aba, st) {
  const el = st._banner;
  if (!el) return;
  const id = st.ident;
  if (!id || !st.arquivo) { trocar(el); return; }
  if (id.tipo === aba) { trocar(el, h('div', { class: 'ident ok' }, `✔ Reconhecido como ${TIPOS[aba].nome}`)); return; }
  if (!id.tipo) { trocar(el, h('div', { class: 'ident aviso' }, '⚠ Não reconheci o cabeçalho deste arquivo. Confira se é mesmo o diário desta aba.')); return; }
  trocar(el, h('div', { class: 'ident alto' },
    h('div', {}, `⚠ Este arquivo parece ser do ${TIPOS[id.tipo].nome} (${id.motivos.slice(0, 2).join('; ')}).`),
    h('div', { class: 'linha-botoes compacta' },
      botao(`Levar para a aba ${TIPOS[id.tipo].rotulo} e analisar`, () => moverPara(aba, id.tipo), { classe: 'btn-pri btn-peq' }),
      botao('Continuar aqui', () => { st.ident = { ...id, tipo: aba }; mostrarIdent(aba, st); }, { classe: 'btn-link btn-peq' }))));
}

async function conferirArquivo(aba, st) {
  try {
    const doc = await garantirDoc(st, (n, t, txt) => st._progresso?.(n, t, txt || `Lendo página ${n} de ${t}…`));
    st._progresso?.(0, 0);
    st.ident = identificarDiario(doc, st.arquivo?.name);
    mostrarIdent(aba, st);
  } catch (e) { st._progresso?.(0, 0); toast(e.message, 'erro', 6000); }
}

async function moverPara(origem, destino) {
  const de = estados[origem];
  const para = estados[destino];
  Object.assign(para, novoEstado(), { arquivo: de.arquivo, extras: de.extras, doc: de.doc, ident: de.ident });
  Object.assign(de, novoEstado());
  irPara(destino);
  await analisarNaTela(destino);
}

/** Dispara a análise da aba visível, com barra de progresso e mensagens. */
async function analisarNaTela(aba) {
  const st = estados[aba];
  try {
    await analisar(aba);
    // redesenha a aba inteira: a data lida do diário e o nome padrão do arquivo aparecem no passo 1
    if (abaAtual === aba && modos[aba] === 'analisar') { render(); st._resultadoEl?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    atualizarNav();
    toast(st.situacao === 'naoPublicado' ? 'E-mail de diário não publicado pronto.' : 'Edição analisada.');
  } catch (e) {
    st._progresso?.(0, 0);
    toast(e.message || String(e), 'erro', 7000);
  }
}

function telaDiario(aba) {
  const st = estados[aba];
  const cfg = cfgs[aba];
  const ctx = { aba, st, cfg, global, refazerEmail: () => refazerEmail(aba), verNoDiario: (id) => conferir(aba, id) };
  const info = {
    nomeArquivo: aba === 'tcema' ? null : (d) => nomeArquivoPadrao(cfg, d, ARQUIVO_PADRAO[aba]),
    siteUrl: aba === 'tcema' ? cfg.escritorio?.fonteUrl : cfg.fonte?.url,
    siteRotulo: `Site do ${TIPOS[aba].rotulo}`,
    semSituacao: aba === 'tcema',
    banner: bannerIdent(aba, st),
    onArquivo: () => { st.ident = null; st.extras = []; mostrarIdent(aba, st); conferirArquivo(aba, st); },
    onMudou: (o) => {
      if (!st.resultado) return;
      if (o === 'situacao' && (st.situacao === 'naoPublicado' || st.resultado.situacao === 'naoPublicado')) {
        if (st.situacao !== 'naoPublicado' && !st.arquivo) { st.resultado = null; st.email = null; st._desenharResultado(); atualizarNav(); return; }
        analisarNaTela(aba); return;
      }
      if (o === 'data' && st.data) st.resultado.data = st.data;
      refazerEmail(aba);
    },
  };
  const resultadoEl = h('div', { class: 'resultado' });
  const emailEl = h('div', { class: 'email' });
  const iaEl = h('div', {});
  const obsEl = h('div', {});
  st._caixaEmail = emailEl;
  st._resultadoEl = resultadoEl;
  st._desenharResultado = () => {
    trocar(resultadoEl, barraConferir(aba, st), RENDER[aba](ctx));
    if (aba === 'tcema') trocar(obsEl, cardObsTcema(st));
    desenharEmail(aba);
    trocar(iaEl, cardPerguntaIA(st, global, TIPOS[aba].nome));
  };
  st._desenharResultado();
  return h('div', { class: 'tela-diario' },
    cardEdicao(st, info, () => analisarNaTela(aba)),
    resultadoEl, obsEl, emailEl, iaEl);
}

function telaConfigurar(aba) {
  const st = estados[aba];
  return montarConfigurador(aba, cfgs[aba], {
    onSalvar: () => salvarCfg(aba),
    onRestaurar: async () => { cfgs[aba] = estruturar(PADROES[aba]); await salvarCfg(aba); toast('Configuração padrão restaurada.'); render(); },
    onRecarregar: () => render(),
    testar: (busca) => (st.doc ? executarBusca(st.doc, { ...busca, ativo: true }) : null),
  });
}

function cabecalhoAba(aba) {
  const t = TIPOS[aba];
  const st = estados[aba];
  const alternar = (m) => {
    if (modos[aba] === m) return;
    modos[aba] = m;
    // ao voltar das buscas com uma edição já analisada, reanalisa com as buscas novas
    if (m === 'analisar' && st.resultado && st.situacao !== 'naoPublicado' && st.doc) analisar(aba).then(() => render()).catch(() => render());
    else render();
  };
  return h('div', { class: 'cab-aba' },
    h('div', { class: 'cab-aba-tit' }, h('h1', {}, t.nome), h('small', {}, t.escritorio)),
    h('div', { class: 'segmentado', role: 'tablist' },
      h('button', { type: 'button', role: 'tab', class: modos[aba] === 'analisar' ? 'ativo' : '', 'aria-selected': String(modos[aba] === 'analisar'), onclick: () => alternar('analisar') }, 'Analisar'),
      h('button', { type: 'button', role: 'tab', class: modos[aba] === 'configurar' ? 'ativo' : '', 'aria-selected': String(modos[aba] === 'configurar'), onclick: () => alternar('configurar') }, 'Configurar buscas')));
}

/* ================================================================ Início */

function resumoAba(aba) {
  const st = estados[aba];
  const r = st.resultado;
  if (!r) return [];
  if (r.situacao === 'naoPublicado') return [['Diário NÃO publicado', 'aviso']];
  if (aba === 'tcema') {
    const ent = r.entradas.filter((e) => e.incluir).length;
    return [[`${ent} entrada(s) no relatório`, ent ? 'info' : 'neutro'], r.pauta ? [`Pauta: ${r.pauta.nossos.length} da carteira`, r.pauta.nossos.length ? 'alto' : 'neutro'] : null,
      r.foraDeBloco.length ? [`${r.foraDeBloco.length} p/ conferir`, 'aviso'] : null];
  }
  if (aba === 'dou') {
    const m = r.cliente.achados.length > 0;
    return [[m ? 'MENÇÃO À CLIENTE' : 'Sem menção à cliente', m ? 'alto' : 'ok'], [`${r.pautas.length} pauta(s)`, r.pautas.length ? 'info' : 'aviso']];
  }
  if (aba === 'doema') {
    const c = r.clientes.filter((x) => x.alertaImediato);
    return [[r.pautas.length ? 'Pauta do TARF' : 'Sem pauta do TARF', r.pautas.length ? 'info' : 'neutro'], [c.length ? `CLIENTE: ${c.map((x) => x.nome.split(' ')[0]).join(', ')}` : 'Clientes não citadas', c.length ? 'alto' : 'ok'],
      r.atos.some((a) => a.incluir) ? [`${r.atos.filter((a) => a.incluir).length} ato(s) no "Destaco"`, 'info'] : null];
  }
  const naPauta = r.clientes.filter((c) => c.naPauta);
  return [[r.pautas.length ? 'Pauta do TARF' : 'Sem pauta do TARF', r.pautas.length ? 'info' : 'neutro'], r.acordaos.length ? [`${r.acordaos.length} acórdão(s)`, 'info'] : null,
    [naPauta.length ? 'CLIENTE NA PAUTA' : 'Nenhum cliente na pauta', naPauta.length ? 'alto' : 'ok']];
}

function nivelAlerta(aba) {
  const sel = resumoAba(aba).filter(Boolean);
  if (sel.some(([, t]) => t === 'alto')) return 'alto';
  if (estados[aba].resultado) return 'ok';
  return '';
}

function linhaPainel(aba) {
  const st = estados[aba];
  const t = TIPOS[aba];
  const r = st.resultado;
  const abrir = botao('Abrir', () => irPara(aba), { classe: 'btn-sec btn-peq' });
  if (!r) {
    return h('div', { class: 'painel-linha vazio-linha' },
      h('div', { class: 'painel-tit' }, h('strong', {}, t.rotulo), h('small', {}, ` · ${t.escritorio}`)),
      h('div', { class: 'painel-info' }, st.arquivo ? `📄 ${st.arquivo.name} (não analisado)` : 'Nenhuma edição carregada'),
      h('div', { class: 'linha-botoes compacta' }, abrir,
        aba !== 'tcema' ? botao('Diário não publicado', async () => { st.situacao = 'naoPublicado'; st.data = st.data || hoje(); await analisarNaTela(aba); render(); }, { classe: 'btn-link btn-peq' }) : null));
  }
  const em = st.email;
  return h('div', { class: `painel-linha ${nivelAlerta(aba) === 'alto' ? 'linha-alta' : ''}` },
    h('div', { class: 'painel-tit' }, h('strong', {}, t.rotulo), h('small', {}, ` · ${t.escritorio} · edição de ${dataTexto(r.data)}`)),
    h('div', { class: 'selos' }, resumoAba(aba).filter(Boolean).map(([txt, tipo]) => selo(txt, tipo))),
    em ? h('div', { class: 'painel-assunto' }, h('span', { class: 'rotulo' }, 'Assunto: '), em.assunto) : null,
    (r.avisos || []).filter((a) => /CLIENTE|ATENÇÃO|URG/i.test(a)).slice(0, 2).map((a) => h('div', { class: 'aviso aviso-alto' }, '⚠ ', a)),
    h('div', { class: 'linha-botoes compacta' }, abrir,
      r.situacao !== 'naoPublicado' && st.doc ? botao('Conferir', () => conferir(aba), { classe: 'btn-sec btn-peq', titulo: 'Ver no diário, grifado, de onde saiu cada item' }) : null,
      em ? botao('Copiar assunto', async () => toast(await copiar(em.assunto) ? 'Assunto copiado.' : 'Não consegui copiar.'), { classe: 'btn-sec btn-peq' }) : null,
      em ? botao('Copiar corpo', async () => toast(await copiarHtml(textoParaHtml(em.corpo), textoPuro(em.corpo)) ? 'Corpo copiado.' : 'Não consegui copiar.'), { classe: 'btn-sec btn-peq' }) : null,
      em ? botao('.eml', async () => {
        const fn = anexosDe(aba);
        const anexos = fn ? await fn() : [];
        const nome = `${(em.anexo || em.assunto).replace(/\.(pdf|docx)$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.eml`;
        const res = await salvarArquivo(nome, montarEml({ ...em, anexos }), 'message/rfc822');
        toast(`Baixado: ${res.nome}`);
      }, { classe: 'btn-sec btn-peq', titulo: 'Rascunho do Outlook, com o anexo quando houver' }) : null));
}

function itemFila(item) {
  const tipoSel = item.ident?.tipo || '';
  const escolher = seletor(tipoSel, [{ valor: '', rotulo: 'Qual diário é?' }, ...DIARIOS.map((d) => ({ valor: d, rotulo: TIPOS[d].nome }))], () => {});
  let corpo;
  if (item.status === 'lendo') corpo = h('div', { class: 'progresso' }, h('div', { class: 'barra', style: { width: `${Math.round((item.prog || 0) * 100)}%` } }), h('span', { class: 'prog-txt' }, item.txt || 'Lendo…'));
  else if (item.status === 'erro') corpo = h('div', { class: 'erro' }, `✖ ${item.erro}`);
  else if (item.status === 'ok') corpo = h('div', { class: 'ok' }, `✔ ${TIPOS[item.tipo].nome}${item.ident?.confianca === 'media' ? ' (confira)' : ''} — analisado`, ' ', botao('Abrir', () => irPara(item.tipo), { classe: 'btn-link btn-peq' }));
  else {
    corpo = h('div', {}, h('div', { class: 'aviso' }, item.ident?.tipo ? `Parece ${TIPOS[item.ident.tipo].rotulo}, mas sem certeza.` : 'Não reconheci o cabeçalho.'),
      h('div', { class: 'linha-link' }, escolher, botao('Analisar como este', async () => {
        if (!escolher.value) { toast('Escolha o diário.', 'erro'); return; }
        await mandarParaAba(item, escolher.value);
      }, { classe: 'btn-pri btn-peq' })));
  }
  return h('div', { class: `fila-item st-${item.status}` }, h('div', { class: 'fila-nome' }, `📄 ${item.nomes.join(' + ')}`), corpo);
}

let filaEl = null;
let painelEl = null;
function desenharFila() { if (filaEl) trocar(filaEl, fila.length ? fila.map(itemFila) : null); }
function desenharPainel() { if (painelEl) trocar(painelEl, DIARIOS.map(linhaPainel)); }

async function mandarParaAba(item, tipo) {
  const st = estados[tipo];
  Object.assign(st, novoEstado(), { arquivo: item.arquivos[0], extras: item.arquivos.slice(1), doc: item.doc, ident: { ...(item.ident || {}), tipo } });
  item.tipo = tipo;
  try {
    await analisar(tipo);
    item.status = 'ok';
  } catch (e) { item.status = 'erro'; item.erro = e.message; }
  desenharFila(); desenharPainel(); atualizarNav();
}

/** Lê, reconhece e analisa um lote de arquivos. Arquivos do mesmo diário no mesmo lote viram uma edição só. */
async function processarArquivos(arquivos) {
  arquivos = [...arquivos].filter((f) => /\.(pdf|txt|md)$/i.test(f.name || '') || /pdf|text/.test(f.type || ''));
  if (!arquivos.length) { toast('Mande arquivos PDF, TXT ou MD.', 'erro'); return; }
  const lidos = [];
  for (const f of arquivos) {
    const item = { nomes: [f.name], arquivos: [f], status: 'lendo', prog: 0 };
    fila.unshift(item); desenharFila();
    try {
      const paginas = await extrairPaginasArquivo(f, { modo: global.pdf.modo, onProgress: (n, t) => { item.prog = n / t; item.txt = `Lendo página ${n} de ${t}…`; desenharFila(); } });
      const doc = montarDocumento(paginas, { nome: f.name });
      if (!doc.texto.replace(/\s+/g, '').length) throw new Error('PDF sem texto (digitalizado). Passe por OCR.');
      item.doc = doc;
      item.ident = identificarDiario(doc, f.name);
      item.paginas = paginas;
      lidos.push(item);
    } catch (e) { item.status = 'erro'; item.erro = e.message; }
    desenharFila();
  }
  // junta partes do mesmo diário (ex.: seções do DOU baixadas separadas)
  const porTipo = new Map();
  for (const it of lidos) {
    if (it.ident.tipo && it.ident.confianca !== 'baixa') {
      if (!porTipo.has(it.ident.tipo)) porTipo.set(it.ident.tipo, []);
      porTipo.get(it.ident.tipo).push(it);
    } else { it.status = 'indefinido'; }
  }
  for (const [tipo, itens] of porTipo) {
    let alvo = itens[0];
    if (itens.length > 1) {
      for (const it of itens.slice(1)) { fila.splice(fila.indexOf(it), 1); alvo.nomes.push(...it.nomes); alvo.arquivos.push(...it.arquivos); alvo.paginas.push(...it.paginas); }
      alvo.doc = montarDocumento(alvo.paginas, { nome: alvo.nomes.join(' + ') });
    }
    await mandarParaAba(alvo, tipo);
  }
  desenharFila(); desenharPainel(); atualizarNav();
  const ok = [...porTipo.keys()];
  if (ok.length) toast(`Pronto: ${ok.map((t) => TIPOS[t].rotulo).join(', ')}.`);
}

function telaInicio() {
  const escolher = h('input', { type: 'file', accept: '.pdf,.txt,.md,application/pdf,text/plain', multiple: true, class: 'oculto' });
  escolher.addEventListener('change', () => { processarArquivos(escolher.files); escolher.value = ''; });
  const zona = h('div', { class: 'zona zona-grande', tabindex: 0, role: 'button', onclick: () => escolher.click(), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') escolher.click(); } },
    h('div', { class: 'zona-ico', 'aria-hidden': 'true' }, '⇪'),
    h('div', {}, h('strong', {}, 'Jogue aqui os diários do dia'), h('br'),
      h('small', {}, 'Um ou vários PDFs de uma vez — TCE/MA, DOU, DOE MA, DOM SLZ. Cada um é reconhecido pelo cabeçalho, vai para a sua aba e já sai analisado.')));
  zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('arrastando'); });
  zona.addEventListener('dragleave', () => zona.classList.remove('arrastando'));
  zona.addEventListener('drop', (e) => { e.preventDefault(); zona.classList.remove('arrastando'); processarArquivos(e.dataTransfer.files); });

  let link = '';
  const campoLink = input('', (v) => { link = v; }, { tipo: 'url', placeholder: 'ou cole o link direto do PDF' });
  const baixar = botao('Baixar e analisar', async () => {
    if (!link) return;
    try { toast('Baixando…', 'info'); await processarArquivos([await baixarDoLink(link)]); } catch (e) { toast(e.message, 'erro', 6000); }
  }, { classe: 'btn-sec' });

  const recentes = blocoRecentes((arqs, pasta) => {
    const marcados = new Set();
    return h('details', { open: true }, h('summary', {}, `Arquivos recentes na ${pasta} (${arqs.length})`),
      h('div', { class: 'lista-recentes' }, arqs.slice(0, 15).map((a) => {
        const cb = h('input', { type: 'checkbox' });
        cb.addEventListener('change', () => (cb.checked ? marcados.add(a.caminho) : marcados.delete(a.caminho)));
        return h('label', { class: 'recente' }, cb, h('span', {}, a.nome), h('small', {}, a.quando));
      })),
      botao('Analisar os marcados', async () => {
        if (!marcados.size) { toast('Marque um ou mais arquivos.', 'erro'); return; }
        try { await processarArquivos(await Promise.all([...marcados].map(lerRecente))); } catch (e) { toast(e.message, 'erro'); }
      }, { classe: 'btn-pri' }));
  });

  filaEl = h('div', { class: 'fila' });
  painelEl = h('div', { class: 'painel' });
  desenharFila(); desenharPainel();
  const pendente = linkPendente ? card('PDF recebido do navegador', { classe: 'card-pendente' },
    h('p', { class: 'ajuda' }, 'Toque para autorizar o acesso a este site (só na primeira vez) e baixar o PDF.'),
    h('code', {}, linkPendente.url),
    h('div', { class: 'linha-botoes' }, botao('Baixar e analisar', async () => {
      const { url, aba } = linkPendente;
      try {
        const f = await baixarDoLink(url);
        linkPendente = null;
        if (DIARIOS.includes(aba)) { Object.assign(estados[aba], novoEstado(), { arquivo: f }); irPara(aba); await analisarNaTela(aba); } else { render(); await processarArquivos([f]); }
      } catch (e) { toast(e.message, 'erro', 7000); }
    }, { classe: 'btn-pri btn-grande', icone: '⬇' }),
    botao('Descartar', () => { linkPendente = null; render(); }, { classe: 'btn-link' }))) : null;
  return h('div', { class: 'tela-inicio' },
    pendente,
    card('Diários do dia', { classe: 'card-entrada' }, zona, escolher, recentes, h('div', { class: 'linha-link' }, campoLink, baixar), filaEl),
    card('Painel', { extra: h('span', { class: 'ajuda' }, formatar(hoje(), 'extenso')) },
      h('p', { class: 'ajuda' }, 'O que saiu em cada diário. Tudo é editável dentro da aba: entradas, textos, assunto, corpo e destinatários.'),
      painelEl));
}

/* ============================================================ navegação */

function atualizarNav() {
  if (!navEl) return;
  for (const b of navEl.querySelectorAll('button[data-aba]')) {
    const a = b.dataset.aba;
    b.classList.toggle('ativo', a === abaAtual);
    b.setAttribute('aria-current', a === abaAtual ? 'page' : 'false');
    const ponto = b.querySelector('.ponto');
    if (ponto) ponto.className = `ponto ${DIARIOS.includes(a) ? nivelAlerta(a) : ''}`;
  }
  if (abaAtual === 'inicio') desenharPainel();
}

function irPara(aba) {
  if (!ABAS.some((a) => a.id === aba)) aba = 'inicio';
  abaAtual = aba;
  const alvo = `#${aba}`;
  if (location.hash !== alvo) history.replaceState(null, '', alvo);
  render();
  window.scrollTo({ top: 0 });
}

function render() {
  atualizarNav();
  let tela;
  if (abaAtual === 'inicio') tela = telaInicio();
  else if (abaAtual === 'ajustes') tela = renderAjustes({ global, salvarGlobal, exportarTudo, importarTudo, aplicarTema, versao: VERSAO });
  else tela = h('div', {}, cabecalhoAba(abaAtual), modos[abaAtual] === 'configurar' ? telaConfigurar(abaAtual) : telaDiario(abaAtual));
  trocar(raiz, tela);
}

function montarCasca() {
  navEl = h('nav', { class: 'abas', 'aria-label': 'Diários' },
    ABAS.map((a) => h('button', { type: 'button', 'data-aba': a.id, onclick: () => irPara(a.id) },
      h('span', {}, a.rotulo), DIARIOS.includes(a.id) ? h('span', { class: 'ponto', 'aria-hidden': 'true' }) : null)));
  raiz = h('main', { id: 'conteudo' });
  const modo = { extensao: 'extensão', termux: 'Termux', web: 'web' }[P.modo];
  document.body.append(
    h('header', { class: 'topo' },
      h('div', { class: 'marca' }, h('img', { src: 'assets/icons/icon48.png', alt: '', width: 28, height: 28 }),
        h('div', {}, h('strong', {}, 'Grifo'), h('small', {}, `Diários oficiais lidos e grifados · TCE/MA · DOU · DOE MA · DOM SLZ — ${modo}`))),
      navEl),
    raiz);
}

/* ============================================================= partida */

async function partida() {
  await detectarPlataforma();
  await carregarConfigs();
  aplicarTema();
  document.body.classList.add(`modo-${P.modo}`);
  montarCasca();
  // #aba  ou  #aba?url=https://…  (menu de contexto da extensão / atalho do Termux)
  const [aba, qs] = location.hash.replace(/^#/, '').split('?');
  abaAtual = ABAS.some((a) => a.id === aba) ? aba : 'inicio';
  render();
  const url = new URLSearchParams(qs || '').get('url');
  if (url) {
    history.replaceState(null, '', `#${abaAtual}`);
    const aba = abaAtual;
    try {
      // a extensão só pode pedir permissão para um site novo depois de um toque do usuário
      const origem = (() => { try { const u = new URL(url); return `${u.protocol}//${u.host}/*`; } catch { return null; } })();
      if (P.modo === 'extensao' && origem && !(await chrome.permissions.contains({ origins: [origem] }))) throw Object.assign(new Error('permissão'), { pendente: true });
      toast('Baixando o PDF…', 'info');
      const f = await baixarDoLink(url);
      if (DIARIOS.includes(aba)) { Object.assign(estados[aba], novoEstado(), { arquivo: f }); render(); await analisarNaTela(aba); }
      else { irPara('inicio'); await processarArquivos([f]); }
    } catch (e) {
      linkPendente = { url, aba };
      irPara('inicio');
      if (!e.pendente) toast(`${e.message} — toque em "Baixar e analisar" para tentar de novo.`, 'erro', 7000);
    }
  }
  window.addEventListener('hashchange', () => {
    const a = location.hash.replace(/^#/, '').split('?')[0];
    if (a && a !== abaAtual) irPara(a);
  });
  // soltar arquivo em qualquer lugar fora de uma zona → vai para o Início
  document.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
  document.addEventListener('drop', (e) => {
    if (e.defaultPrevented || !e.dataTransfer?.files?.length) return;
    e.preventDefault();
    if (abaAtual !== 'inicio') irPara('inicio');
    processarArquivos(e.dataTransfer.files);
  });
}

partida().catch((e) => {
  console.error(e);
  document.body.append(h('div', { class: 'erro-fatal' }, `Falha ao abrir: ${e.message}`));
});

// para testes e depuração
if (typeof window !== 'undefined') window.__diarios = { estados, cfgs, get global() { return global; }, processarArquivos, irPara, linhaSalvo, conferir, grifadosTcema, usarPasta };
