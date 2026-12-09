/* comum-ui.js — blocos de tela usados por todas as abas */

import { h, card, campo, botao, input, textarea, seletor, toast, trocar, selo } from './dom.js';
import {
  P, ehTermux, salvarArquivo, abrirNoAparelho, abrirUrlNoAparelho, listarRecentes, lerRecente, baixarDoLink,
  temPastaLocal, estadoPasta, escolherPasta, liberarPasta, usarPasta,
} from './plataforma.js';
import { montarEml, mailtoUrl, textoParaHtml, textoPuro, copiar, copiarHtml } from '../core/email.js';
import { paraISO, deISO, formatar } from '../core/datas.js';
import { SITUACOES, preencher, varsData } from '../diarios/comum.js';
import { perguntarSobreDiario, mensagemDeErro } from '../core/ia.js';

/* ----------------------------------------------------- arquivos recentes */

/**
 * Bloco "Arquivos recentes": pasta Download do Termux ou, na extensão, a pasta ligada pelo usuário.
 * desenhar(arqs, rotuloPasta) devolve o conteúdo (lista com checkbox no Início, botões na aba).
 */
export function blocoRecentes(desenhar) {
  const caixa = h('div', { class: 'recentes' });
  const erro = (e) => { if (e?.name !== 'AbortError') toast(e?.message || String(e), 'erro'); };
  const atualizar = async () => {
    if (ehTermux()) {
      const arqs = await listarRecentes();
      if (arqs.length) trocar(caixa, desenhar(arqs, 'pasta Download'));
      return;
    }
    if (!temPastaLocal()) return;
    const est = await estadoPasta();
    if (!est.handle) {
      trocar(caixa, h('div', { class: 'pasta-local' },
        botao('Ligar a pasta Download', () => escolherPasta().then(atualizar, erro), { classe: 'btn-sec btn-peq', icone: '📁' }),
        h('small', {}, 'Lista aqui os PDFs mais recentes da pasta, como no Termux. Só leitura; nada sai do computador.')));
      return;
    }
    if (est.permissao !== 'granted') {
      trocar(caixa, h('div', { class: 'pasta-local' },
        botao(`Mostrar os recentes de "${est.nome}"`, () => liberarPasta().then((ok) => (ok ? atualizar() : toast('O Chrome não liberou a pasta.', 'erro'))), { classe: 'btn-sec btn-peq', icone: '📁' }),
        h('small', {}, 'O Chrome pede um toque a cada vez que o navegador abre.')));
      return;
    }
    const arqs = await listarRecentes();
    const trocarPasta = botao('trocar pasta', () => escolherPasta().then(atualizar, erro), { classe: 'btn-link btn-peq' });
    const esquecer = botao('desligar', () => usarPasta(null).then(atualizar), { classe: 'btn-link btn-peq' });
    trocar(caixa, arqs.length
      ? [desenhar(arqs, `pasta ${est.nome}`), h('div', { class: 'pasta-acoes' }, trocarPasta, esquecer)]
      : h('div', { class: 'pasta-local' }, h('small', {}, `Nenhum PDF na pasta "${est.nome}".`), trocarPasta, esquecer));
  };
  atualizar().catch(erro);
  return caixa;
}

/* ------------------------------------------------------------- edição */

/**
 * Passo 1: carregar a edição.
 * st: estado da aba; info: {nome, siteUrl, siteRotulo, nomeArquivo(data)}; onAnalisar()
 */
export function cardEdicao(st, info, onAnalisar) {
  const nomeArq = h('div', { class: 'arquivo-atual' }, st.arquivo ? `📄 ${st.arquivo.name}` : 'Nenhum arquivo carregado');
  const escolher = h('input', { type: 'file', accept: '.pdf,.txt,.md,application/pdf,text/plain', class: 'oculto' });
  const definir = (f) => { if (!f) return; st.arquivo = f; st.doc = null; nomeArq.textContent = `📄 ${f.name}`; zona.classList.add('carregado'); info.onArquivo?.(f); };
  escolher.addEventListener('change', () => definir(escolher.files[0]));
  const zona = h('div', { class: `zona ${st.arquivo ? 'carregado' : ''}`, tabindex: 0, role: 'button', onclick: () => escolher.click(),
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') escolher.click(); } },
  h('div', { class: 'zona-ico', 'aria-hidden': 'true' }, '⇪'),
  h('div', {}, h('strong', {}, 'Toque para escolher o PDF da edição'), h('br'), h('small', {}, 'ou arraste o arquivo aqui · PDF, TXT ou MD')),
  nomeArq);
  zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('arrastando'); });
  zona.addEventListener('dragleave', () => zona.classList.remove('arrastando'));
  zona.addEventListener('drop', (e) => { e.preventDefault(); zona.classList.remove('arrastando'); definir(e.dataTransfer.files[0]); });

  // arquivos recentes: pasta Download (Termux) ou a pasta ligada na extensão
  const recentes = blocoRecentes((arqs, pasta) => h('details', { open: !st.arquivo }, h('summary', {}, `Arquivos recentes na ${pasta} (${arqs.length})`),
    h('div', { class: 'lista-recentes' }, arqs.slice(0, 12).map((a) => botao(`${a.nome}`, async () => {
      try { definir(await lerRecente(a.caminho)); toast('Arquivo carregado.'); } catch (e) { toast(e.message, 'erro'); }
    }, { classe: 'btn-recente', titulo: `${a.caminho} · ${a.quando}` })))));

  const link = input(st.link || '', (v) => { st.link = v; }, { tipo: 'url', placeholder: 'https://… link direto do PDF (opcional)' });
  const baixar = botao('Baixar', async () => {
    if (!st.link) return;
    try { toast('Baixando…', 'info'); definir(await baixarDoLink(st.link)); toast('PDF baixado.'); } catch (e) { toast(e.message, 'erro', 6000); }
  }, { classe: 'btn-sec' });

  const data = input(st.data ? paraISO(st.data) : '', (v) => { st.data = deISO(v); st.dataManual = !!v; info.onMudou?.('data'); }, { tipo: 'date' });
  const dataAcesso = input(st.dataAcesso ? paraISO(st.dataAcesso) : '', (v) => { st.dataAcesso = deISO(v); info.onMudou?.('dataAcesso'); }, { tipo: 'date' });
  const campoAcesso = campo('Disponibilizado em (atraso)', dataAcesso);
  campoAcesso.hidden = st.situacao !== 'emAtraso';
  const sit = seletor(st.situacao || 'publicado', SITUACOES, (v) => {
    st.situacao = v; campoAcesso.hidden = v !== 'emAtraso'; zona.hidden = v === 'naoPublicado'; recentes.hidden = v === 'naoPublicado';
    btnAnalisar.lastChild.textContent = v === 'naoPublicado' ? 'Gerar e-mail' : 'Analisar edição';
    info.onMudou?.('situacao');
  });
  zona.hidden = st.situacao === 'naoPublicado';

  const progresso = h('div', { class: 'progresso', hidden: true }, h('div', { class: 'barra' }), h('span', { class: 'prog-txt' }));
  st._progresso = (n, total, txt) => {
    progresso.hidden = !total;
    progresso.querySelector('.barra').style.width = total ? `${Math.round((n / total) * 100)}%` : '0';
    progresso.querySelector('.prog-txt').textContent = txt || (total ? `Lendo página ${n} de ${total}…` : '');
  };

  const btnAnalisar = botao(st.situacao === 'naoPublicado' ? 'Gerar e-mail' : 'Analisar edição', onAnalisar, { classe: 'btn-pri btn-grande', icone: '▶' });
  const nomePadrao = info.nomeArquivo ? h('p', { class: 'ajuda' }, 'Nome do arquivo para arquivar: ', h('code', {}, info.nomeArquivo(st.data) || '—')) : null;

  return card('Edição', { passo: '1', extra: info.siteUrl ? botao(info.siteRotulo || 'Abrir site do diário', () => abrirUrlNoAparelho(info.siteUrl), { classe: 'btn-link btn-peq', icone: '↗' }) : null },
    h('div', { class: 'grade-2' }, info.semSituacao ? null : campo('Situação da edição', sit), campo('Data da edição', data, 'Se ficar em branco, é lida do próprio diário.')),
    info.banner || null,
    campoAcesso,
    zona, escolher, recentes,
    h('div', { class: 'linha-link' }, link, baixar),
    nomePadrao,
    progresso,
    h('div', { class: 'linha-botoes' }, btnAnalisar));
}

/* ------------------------------------------------------------ e-mail */

/**
 * Passo final: e-mail pronto para disparo.
 * em: {para[], assunto, corpo, anexo}; op: {titulo, aviso, onRefazer, onEditar, extraBotoes}
 */
export function cardEmail(st, op = {}) {
  const em = st.email;
  if (!em) return null;
  const para = input((em.para || []).join(', '), (v) => { em.para = v.split(/[,;\s]+/).filter(Boolean); });
  const assunto = input(em.assunto, (v) => { em.assunto = v; });
  assunto.classList.add('assunto');
  const corpo = textarea(em.corpo, (v) => { em.corpo = v; st.corpoEditado = true; }, { linhas: 10, classe: 'corpo-email' });
  const arquivosSalvos = h('div', { class: 'salvos' });
  const baseNome = (em.anexo || `${em.assunto.slice(0, 40)}`).replace(/\.(pdf|docx)$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim();
  const linhas = new Map();
  const mostrarSalvo = (r, rotulo) => {
    const l = linhaSalvo(r, rotulo);
    if (!l) return;
    linhas.get(rotulo)?.remove();
    linhas.set(rotulo, l);
    arquivosSalvos.append(l);
  };
  const avisoAnexo = op.aviso || (em.anexo ? (op.anexos ? `O .eml já sai com o anexo "${em.anexo}". No "Copiar corpo"/app de e-mail, anexe à mão.` : `Anexe à mão: ${em.anexo}`) : null);
  const baixarEml = async () => {
    let anexos = [];
    try { anexos = op.anexos ? (await op.anexos()) || [] : []; } catch (e) { toast(`Anexo não incluído: ${e.message}`, 'erro', 5000); }
    mostrarSalvo(await salvarArquivo(`${baseNome}.eml`, montarEml({ ...em, anexos }), 'message/rfc822'), anexos.length ? `E-mail com ${anexos.length} anexo(s)` : 'E-mail');
  };
  return card(op.titulo || 'E-mail pronto', { passo: op.passo || '3', classe: 'card-email' },
    avisoAnexo ? h('p', { class: 'aviso-anexo' }, '📎 ', avisoAnexo) : null,
    campo('Para', para),
    campo('Assunto', assunto),
    h('div', { class: 'linha-botoes compacta' },
      botao('Copiar assunto', async () => toast(await copiar(em.assunto) ? 'Assunto copiado.' : 'Não consegui copiar.', 'ok'), { classe: 'btn-sec btn-peq' })),
    campo('Corpo', corpo, 'Pode editar à vontade. **texto** vira negrito no e-mail.'),
    h('div', { class: 'linha-botoes' },
      botao('Copiar corpo', async () => toast(await copiarHtml(textoParaHtml(em.corpo), textoPuro(em.corpo)) ? 'Corpo copiado (cola formatado no Outlook).' : 'Não consegui copiar.'), { classe: 'btn-pri', icone: '⧉' }),
      botao('Abrir no app de e-mail', () => abrirUrlNoAparelho(mailtoUrl(em)), { classe: 'btn-sec', icone: '✉' }),
      botao(op.anexos ? 'Baixar .eml com anexo (rascunho Outlook)' : 'Baixar .eml (rascunho Outlook)', baixarEml, { classe: 'btn-sec', icone: '⬇' }),
      op.onRefazer ? botao('Refazer corpo pela análise', () => { st.corpoEditado = false; op.onRefazer(); }, { classe: 'btn-link' }) : null,
      ...(op.extraBotoes || []).map((b) => botao(b.texto, async () => { const r = await b.acao(); if (r) mostrarSalvo(r, b.rotuloSalvo || b.texto); }, { classe: b.classe || 'btn-sec', icone: b.icone }))),
    arquivosSalvos);
}

/** Linha "✔ baixado" com Baixar de novo (e, no Termux, Abrir/Compartilhar). */
export function linhaSalvo(r, rotulo) {
  if (!r) return null;
  const nome = r.nome || String(r.caminho || '').split(/[\\/]/).pop();
  const abrir = async (compartilhar) => {
    if (!(await abrirNoAparelho(r.caminho, { compartilhar }))) toast('Não consegui abrir aqui. Use o arquivo baixado na pasta Download.', 'erro', 5000);
  };
  return h('div', { class: 'salvo' },
    h('div', { class: 'salvo-tit' }, h('span', { class: 'salvo-ok' }, '✔'), h('span', {}, `${rotulo} baixado`), h('code', {}, nome)),
    h('div', { class: 'salvo-botoes' },
      r.baixar ? botao('Baixar de novo', () => r.baixar(), { classe: 'btn-peq btn-sec', icone: '⬇' }) : null,
      r.salvoNoServidor ? botao('Abrir', () => abrir(false), { classe: 'btn-peq btn-sec' }) : null,
      r.salvoNoServidor ? botao('Compartilhar', () => abrir(true), { classe: 'btn-peq btn-sec' }) : null),
    h('p', { class: 'ajuda' }, ehTermux()
      ? 'Vai para a pasta Download do celular (veja a notificação de download). Se não aparecer, toque em "Baixar de novo".'
      : 'Vai para a pasta de downloads do navegador. Se não aparecer, clique em "Baixar de novo".'));
}

/* ------------------------------------------------------- ocorrências */

export function blocoAvisos(avisos) {
  if (!avisos?.length) return null;
  return h('div', { class: 'avisos' }, avisos.map((a) => h('div', { class: /CLIENTE|ATENÇÃO|URG/i.test(a) ? 'aviso aviso-alto' : 'aviso' }, '⚠ ', a)));
}

/** Lista recolhível de ocorrências {p, trecho, rotulo?, armadilha?} */
export function listaOcorrencias(titulo, hits, { aberto = false, alto = false, vazio = null, acao } = {}) {
  if (!hits?.length) return vazio ? h('p', { class: 'vazio' }, vazio) : null;
  return h('details', { class: `ocorrencias ${alto ? 'alto' : ''}`, open: aberto },
    h('summary', {}, h('strong', {}, titulo), ` (${hits.length})`),
    h('ul', {}, hits.slice(0, 200).map((x) => h('li', {},
      h('span', { class: 'pag' }, `p. ${x.p}`),
      x.rotulo && x.rotulo !== titulo ? h('strong', {}, ` ${x.rotulo}: `) : ' ',
      h('span', { class: 'trecho' }, (x.trecho || x.linha || '').slice(0, 420)),
      x.armadilha ? h('div', { class: 'armadilha' }, `Armadilha conhecida — não confundir com ${x.armadilha}`) : null,
      acao ? acao(x) : null))));
}

export function resumoSelos(itens) {
  return h('div', { class: 'selos' }, itens.filter(Boolean).map(([txt, tipo]) => selo(txt, tipo)));
}

/** Bloco de texto longo com botão copiar. */
export function blocoTexto(titulo, texto, { aberto = false } = {}) {
  return h('details', { class: 'bloco-texto', open: aberto }, h('summary', {}, titulo),
    h('pre', {}, texto),
    botao('Copiar', async () => toast(await copiar(texto) ? 'Copiado.' : 'Não consegui copiar.'), { classe: 'btn-peq btn-sec' }));
}

/* ----------------------------------------------------------------- IA */

export function cardPerguntaIA(st, global, nomeDiario) {
  if (!global?.ia?.ativa || !global.ia.chave || !st.doc) return null;
  const pergunta = textarea('', null, { linhas: 2, placeholder: 'Ex.: Saiu alguma coisa sobre ICMS ou parcelamento? Quais processos citam a Prefeitura de Pedreiras?' });
  const saida = h('div', { class: 'resposta-ia' });
  const ir = botao('Perguntar', async () => {
    const q = pergunta.value.trim();
    if (!q) return;
    ir.disabled = true;
    trocar(saida, h('p', { class: 'ajuda' }, 'Lendo a edição…'));
    try {
      const txt = await perguntarSobreDiario({ chave: global.ia.chave, modelo: global.ia.modelo, esforco: global.ia.esforco, nomeDiario, texto: st.doc.texto, pergunta: q,
        onTexto: (parcial) => trocar(saida, h('pre', { class: 'ia-texto' }, parcial)) });
      trocar(saida, h('pre', { class: 'ia-texto' }, txt), botao('Copiar resposta', async () => toast(await copiar(txt) ? 'Copiado.' : 'Falhou.'), { classe: 'btn-peq btn-sec' }));
    } catch (e) { trocar(saida, h('p', { class: 'erro' }, mensagemDeErro(e))); }
    ir.disabled = false;
  }, { classe: 'btn-pri' });
  return card('Perguntar à IA sobre esta edição', { classe: 'card-ia' },
    h('p', { class: 'ajuda' }, 'A edição inteira é enviada à API da Anthropic com a sua chave. Confira sempre a resposta no PDF.'),
    pergunta, h('div', { class: 'linha-botoes' }, ir), saida);
}

export function nomeArquivoPadrao(cfg, data, padrao) {
  return data ? preencher(cfg.fonte?.nomeArquivo || padrao, varsData(data)) : '';
}

export function dataTexto(d) { return d ? formatar(d, 'DD/MM/AAAA') : '—'; }

export { P };
