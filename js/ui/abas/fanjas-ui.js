/* fanjas-ui.js — resultado das abas DOU, DOE MA e DOM SLZ (Fanjas Advogados) */

import { h, card, botao, caixa, textarea, input, campo } from '../dom.js';
import { blocoAvisos, listaOcorrencias, resumoSelos, blocoTexto } from '../comum-ui.js';
import { transcreverPauta, descreverMencoes } from '../../diarios/dou.js';

const sim = (b) => (b ? 'SIM' : 'NÃO');
const ver = (ctx, id, rotulo = 'Ver no diário') => (ctx.verNoDiario ? botao(rotulo, () => ctx.verNoDiario(id), { classe: 'btn-link btn-peq', icone: '◧', titulo: 'Abre a página do diário com o trecho grifado' }) : null);

function cardPersonalizadas(r) {
  if (!r.personalizadas?.length) return null;
  const porRotulo = new Map();
  for (const x of r.personalizadas) { if (!porRotulo.has(x.rotulo)) porRotulo.set(x.rotulo, []); porRotulo.get(x.rotulo).push(x); }
  return card('Suas buscas', {}, [...porRotulo.entries()].map(([rot, hits]) => listaOcorrencias(rot, hits, { alto: hits[0].alerta === 'alto', aberto: hits[0].alerta === 'alto' })));
}

/* ---------------------------------------------------------------- DOU */

export function renderDou(ctx) {
  const { st } = ctx;
  const r = st.resultado;
  if (!r) return null;
  if (r.situacao === 'naoPublicado') return card('Resultado', { passo: '2' }, h('p', {}, 'Diário não publicado: o corpo do e-mail leva só o print da tela com data e hora do acesso. Repita todo dia enquanto durar a falta de publicação.'));
  const mencao = r.cliente.achados.length > 0;
  const itens = r.pautas.reduce((s, p) => s + p.totalItens, 0);
  return h('div', {},
    card('Resultado', { passo: '2' },
      resumoSelos([[`Menção à cliente: ${sim(mencao)}`, mencao ? 'alto' : 'ok'], [`Pautas: ${r.pautas.length}`, r.pautas.length ? 'info' : 'neutro'], [`Itens de pauta: ${itens}`, 'neutro'],
        r.cliente.possiveis.length ? [`"G5" solto: ${r.cliente.possiveis.length} p/ conferir`, 'aviso'] : null, r.cliente.homonimos.length ? ['Homônimo na edição', 'aviso'] : null]),
      blocoAvisos(r.avisos),
      mencao ? h('div', { class: 'destaque-alto' }, h('strong', {}, 'Onde a cliente aparece: '), descreverMencoes(r).join('; '), ' ', ver(ctx, 'd-mencao-0')) : null,
      listaOcorrencias('Menções à cliente (conferir o CNPJ no PDF)', r.cliente.achados.map((a) => ({ ...a, rotulo: a.termo })), { aberto: mencao, alto: true }),
      listaOcorrencias('"G5" solto — conferir manualmente', r.cliente.possiveis),
      r.cliente.homonimos.length ? listaOcorrencias('Homônimos (NÃO são a cliente)', r.cliente.homonimos.flatMap((x) => x.hits.map((hh) => ({ ...hh, rotulo: `${x.nome} (${x.cnpj})` })))) : null),
    r.pautas.length ? card('Pautas de julgamento', {}, h('p', { class: 'ajuda' }, 'Cabeçalhos e lista de processos são confiáveis. A ordem foi refeita pelo número do item; se houver aviso de item faltando, confira no HTML do in.gov.br.'),
      r.pautas.map((p, k) => h('div', { class: 'pauta' },
        h('div', { class: 'pauta-cab' }, h('strong', {}, (p.orgao || '(órgão?)').replace('DELEGACIA DE JULGAMENTO DA RECEITA FEDERAL DO BRASIL', 'DRJ')), p.turma ? ` — ${p.turma}` : '', h('small', {}, ` · ${p.periodo || ''} · ${p.totalItens} itens`),
          p.itensFaltando.length ? h('span', { class: 'selo selo-aviso' }, `faltando: ${p.itensFaltando.join(', ')}`) : null, ' ', ver(ctx, `d-pauta-${k}`)),
        blocoTexto('Ver transcrição', transcreverPauta(p))))) : null,
    cardPersonalizadas(r));
}

/* ------------------------------------------------------------- DOE MA */

export function renderDoema(ctx) {
  const { st, refazerEmail } = ctx;
  const r = st.resultado;
  if (!r) return null;
  if (r.situacao === 'naoPublicado') return card('Resultado', { passo: '2' }, h('p', {}, 'Diário não publicado: o corpo leva só o print do Acervo do DOEMA (filtro EXECUTIVO/mês/ano, tabela vazia e relógio do sistema). Repita todo dia.'));
  const clientesAlerta = r.clientes.filter((c) => c.alertaImediato);
  const altos = r.termos.filter((t) => t.alerta === 'alto');
  const extras = textarea((st.destaquesExtras || []).join('\n\n'), (v) => { st.destaquesExtras = v.split(/\n{2,}/); refazerEmail(); }, { linhas: 3, placeholder: 'Outro trecho para o "Destaco:" (ex.: artigo que fixa prazo). Separe blocos com linha em branco.' });
  return h('div', {},
    card('Resultado', { passo: '2' },
      resumoSelos([[`Pauta do TARF: ${sim(r.pautas.length)}`, r.pautas.length ? 'info' : 'neutro'], [`Clientes: ${sim(clientesAlerta.length)}`, clientesAlerta.length ? 'alto' : 'ok'],
        [`Termos fiscais: ${r.termos.reduce((s, t) => s + t.total, 0)}`, altos.length ? 'aviso' : 'neutro'], [`Atos do Executivo: ${r.atos.length}`, 'neutro'], r.edicao ? [`Edição nº ${r.edicao}`, 'neutro'] : null]),
      blocoAvisos(r.avisos),
      r.clientes.map((c) => listaOcorrencias(`${c.nome}${c.naPauta ? ' — EM PAUTA' : ''}`, c.hits, { aberto: true, alto: c.alertaImediato }))),
    r.pautas.length ? card('Pauta de julgamento do TARF — transcrição integral', {},
      r.pautas.map((p, k) => h('div', { class: 'pauta' },
        h('div', { class: 'pauta-cab' }, h('strong', {}, `PAUTA Nº ${p.numero} – TARF`), h('small', {}, ` · ${p.camara || ''} · ${p.dataSessao || ''} ${p.hora || ''} · ${p.itens.length} processos · p. ${p.p}`), ' ', ver(ctx, `e-pauta-${k}`)),
        h('table', { class: 'tabela' }, h('thead', {}, h('tr', {}, ['Recorrente', 'Processo', 'Recurso', 'Relator'].map((x) => h('th', {}, x)))),
          h('tbody', {}, p.itens.map((it) => h('tr', { class: r.clientes.some((c) => it.recorrente && c.hits.some((hh) => hh.trecho.includes(it.recorrente.slice(0, 12)))) ? 'linha-alta' : '' },
            h('td', {}, it.recorrente), h('td', {}, it.processos.join(' / ')), h('td', {}, it.recurso), h('td', {}, it.relator))))),
        blocoTexto('Ver texto que vai no e-mail', p.texto)))) : null,
    card('Atos do Executivo e termos fiscais', {},
      h('p', { class: 'ajuda' }, 'Marque os atos com repercussão tributária para entrarem no "Destaco:" (título + ementa). Ato apenas CITADO dentro de outro não é ato publicado. Ato sem pauta não muda o assunto.'),
      r.atos.length ? h('div', { class: 'atos' }, r.atos.map((a, k) => h('div', { class: `ato ${a.incluir ? 'marcado' : ''}` },
        caixa(a.incluir, (v) => { a.incluir = v; refazerEmail(); }, ''),
        h('div', { class: 'ato-txt' },
          input(a.titulo, (v) => { a.titulo = v; refazerEmail(); }, { classe: 'ato-titulo' }),
          textarea(a.ementa, (v) => { a.ementa = v; refazerEmail(); }, { linhas: 2 }),
          h('small', {}, `p. ${a.p}${a.citado ? ' · parece citação dentro de outro ato' : ''}`, ' ', ver(ctx, `e-ato-${k}`, 'ver')))))) : h('p', { class: 'vazio' }, 'Nenhum título de MP, Lei, Decreto ou Portaria GABIN reconhecido.'),
      campo('Outros destaques', extras),
      altos.map((t) => listaOcorrencias(t.rotulo, t.hits, { alto: true, aberto: true })),
      r.termos.filter((t) => t.alerta !== 'alto').map((t) => listaOcorrencias(t.rotulo, t.hits)),
      r.sinaisPauta.length ? h('details', {}, h('summary', {}, 'Sinais de pauta encontrados'), r.sinaisPauta.map((s) => listaOcorrencias(s.rotulo, s.hits))) : null),
    cardPersonalizadas(r));
}

/* ------------------------------------------------------------ DOM SLZ */

export function renderDomslz(ctx) {
  const { st, refazerEmail } = ctx;
  const r = st.resultado;
  if (!r) return null;
  if (r.situacao === 'naoPublicado') return card('Resultado', { passo: '2' }, h('p', {}, 'Diário não publicado: o corpo leva só o print da tela com data e hora do acesso. Repita todo dia.'));
  const naPauta = r.clientes.filter((c) => c.naPauta);
  return h('div', {},
    card('Resultado', { passo: '2' },
      resumoSelos([[`Pauta do TARF: ${sim(r.pautas.length)}`, r.pautas.length ? 'info' : 'neutro'], [`Acórdãos: ${r.acordaos.length}`, r.acordaos.length ? 'info' : 'neutro'],
        [`Cliente na pauta: ${sim(naPauta.length)}`, naPauta.length ? 'alto' : 'ok'], r.clientes.length ? [`Clientes citados: ${r.clientes.length}`, 'aviso'] : null, r.edicao ? [`Edição n.º ${r.edicao}`, 'neutro'] : null]),
      blocoAvisos(r.avisos),
      r.clientes.map((c) => listaOcorrencias(`${c.nome}${c.naPauta ? ' — NA PAUTA' : c.emAcordao ? ' — em acórdão' : c.emEdital ? ' — em edital' : ''}`, c.hits, { aberto: true, alto: c.alertaImediato }))),
    (r.pautas.length || r.acordaos.length || r.editais.length) ? card('Matéria do TARF/SEMFAZ', {},
      h('p', { class: 'ajuda' }, 'Transcrição na ordem da edição. Acórdão sem pauta entra no "Destaco:", mas o assunto continua "sem matéria relevante".'),
      r.pautas.map((p, k) => h('div', {}, blocoTexto(`PAUTA DE JULGAMENTO N.º ${p.numero} · p. ${p.p} · ${p.itens.length} processo(s)`, p.texto, { aberto: true }), ver(ctx, `m-pauta-${k}`))),
      r.acordaos.map((a, k) => h('div', {}, blocoTexto(`ACÓRDÃO N.º ${a.numero} · p. ${a.p}${a.recorrente ? ' · ' + a.recorrente : ''}`, a.texto), ver(ctx, `m-acordao-${k}`))),
      r.editais.length ? h('div', { class: 'atos' }, h('h3', {}, 'Editais de notificação SAF/SEMFAZ'), r.editais.map((e, k) => h('div', { class: `ato ${e.incluir ? 'marcado' : ''}` },
        caixa(e.incluir, (v) => { e.incluir = v; refazerEmail(); }, ''), h('div', { class: 'ato-txt' }, h('strong', {}, e.titulo), h('small', {}, ` · p. ${e.p}${e.incluir ? ' · envolve cliente' : ''}`), ' ', ver(ctx, `m-edital-${k}`, 'ver'), blocoTexto('Ver texto', e.texto))))) : null) : null,
    r.sinais.length ? card('Sinais de matéria do TARF', {}, r.sinais.map((s) => listaOcorrencias(s.rotulo, s.hits))) : null,
    cardPersonalizadas(r));
}
