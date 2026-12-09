/* tcema-ui.js — aba TCE/MA: Relatório Diário, Informativo de Pauta e Informativo individual */

import { h, card, campo, botao, input, textarea, caixa, seletor, toast, trocar, confirmar } from '../dom.js';
import { blocoAvisos, listaOcorrencias, resumoSelos, linhaSalvo, dataTexto } from '../comum-ui.js';
import { salvarArquivo } from '../plataforma.js';
import { gerarRelatorioDiario, gerarInformativoPauta, gerarInformativoIndividual, carregarImagensNavegador } from '../../core/docx-tcema.js';
import { nomeArquivoRelatorio, nomeArquivoPauta } from '../../diarios/tcema.js';
import { formatar } from '../../core/datas.js';
import { redigirEntradaTcema, mensagemDeErro } from '../../core/ia.js';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MARC_MUNICIPIO = '(MUNICÍPIO DA CARTEIRA — RESPONSÁVEL INDICADO NÃO CONSTA DA NOSSA LISTA: VERIFICAR)';
const MARC_ADVOGADO = '(NÃO ESTÁ NA LISTA, MAS POSSUI O NOME DA DRA. ADRIANA SANTOS MATOS COMO PROCURADORA CONSTITUÍDA)';
const MODELOS_INFORMATIVO = [
  { arquivo: 'pedreiras.json', rotulo: 'Despesa com pessoal — faixa de alerta (Pedreiras)' },
  { arquivo: 'lagoa_grande.json', rotulo: 'Despesa com pessoal — faixa de alerta (Lagoa Grande)' },
  { arquivo: 'pinheiro.json', rotulo: 'Despesa com pessoal — alerta, timbrado Adriana (Pinheiro)' },
  { arquivo: 'esperantinopolis.json', rotulo: 'Despesa com pessoal — limite prudencial (Esperantinópolis)' },
];

let imagensCache = null;
async function imagens() { if (!imagensCache) imagensCache = await carregarImagensNavegador(''); return imagensCache; }

function iaPronta(global) { return !!(global?.ia?.ativa && global.ia.chave); }

function novaEntradaManual(dados = {}) {
  return { id: `m${Date.now()}`, titulo: dados.titulo || 'MUNICÍPIO DE …/MA', processo: dados.processo || '', natureza: '', responsavel: '', situacao: '', obs: '', exGestor: false, marcador: '', incluir: true, manual: true, textoBloco: dados.trecho || '', anotacoes: [] };
}

/* ------------------------------------------------------------ entrada */

function editorEntrada(e, i, ctx, redesenhar) {
  const { st, global } = ctx;
  const ents = st.resultado.entradas;
  const statusIa = h('div', { class: 'status-ia' });
  const situacao = textarea(e.situacao, (v) => { e.situacao = v; }, { linhas: 4 });
  const obs = textarea(e.obs, (v) => { e.obs = v; }, { linhas: 2, placeholder: 'Só se houver multa, prazo, alerta ou ressalva. Sai em vermelho: (OBS.: …)' });
  const natureza = textarea(e.natureza, (v) => { e.natureza = v; }, { linhas: 1 });
  const responsavel = textarea(e.responsavel, (v) => { e.responsavel = v; }, { linhas: 1 });
  const marcador = input(e.marcador, (v) => { e.marcador = v; }, { placeholder: 'Marcador vermelho ao lado do título (opcional)' });
  const mover = (d) => { const j = i + d; if (j < 0 || j >= ents.length) return; [ents[i], ents[j]] = [ents[j], ents[i]]; redesenhar(); };
  const redigir = async () => {
    trocar(statusIa, h('span', { class: 'ajuda' }, 'A IA está redigindo…'));
    try {
      const out = await redigirEntradaTcema({ chave: global.ia.chave, modelo: global.ia.modelo, esforco: global.ia.esforco, entrada: e, carteira: e.obsInterna,
        onTexto: (t) => { statusIa.textContent = `Recebendo… ${t.length} caracteres`; } });
      e.natureza = out.natureza; e.responsavel = out.responsavel; e.situacao = out.situacao; e.obs = out.obs;
      natureza.value = e.natureza; responsavel.value = e.responsavel; situacao.value = e.situacao; obs.value = e.obs;
      for (const el of [natureza, responsavel, situacao, obs]) el.dispatchEvent(new Event('input'));
      if (out.jurisprudencia_tese && out.jurisprudencia_tese.trim()) {
        st.jurisprudencias = st.jurisprudencias || [];
        if (!st.jurisprudencias.some((j) => j.processo === e.processo)) st.jurisprudencias.push({ processo: e.processo, tese: out.jurisprudencia_tese, decisorio: out.jurisprudencia_decisorio });
        ctx.redesenharJuris?.();
      }
      trocar(statusIa, h('span', { class: 'ok' }, '✔ Redigido. Confira valores, prazos e nomes antes de gerar.'));
    } catch (err) { trocar(statusIa, h('span', { class: 'erro' }, mensagemDeErro(err))); }
  };
  e._redigir = redigir;
  return h('div', { class: `entrada ${e.incluir ? '' : 'excluida'}` },
    h('div', { class: 'entrada-cab' },
      caixa(e.incluir, (v) => { e.incluir = v; redesenhar(); }, ''),
      h('span', { class: 'num' }, `${i + 1}.`),
      textarea(e.titulo, (v) => { e.titulo = v; }, { linhas: 1, classe: 'entrada-titulo' }),
      botao('↑', () => mover(-1), { classe: 'btn-peq btn-link', titulo: 'Subir' }),
      botao('↓', () => mover(1), { classe: 'btn-peq btn-link', titulo: 'Descer' })),
    e.portas?.length ? h('div', { class: 'portas' }, 'Entrou por: ', e.portas.join(', '), e.anotacoes?.length ? ` · ${e.anotacoes.join('; ')}` : '', ` · p. ${e.p ?? '—'}`) : null,
    !e.incluir && e.motivoFora ? h('div', { class: 'motivo-fora' }, 'Fora do relatório: ', e.motivoFora) : null,
    e.obsInterna ? h('div', { class: 'aviso' }, e.obsInterna) : null,
    h('div', { class: 'linha-marcador' }, marcador,
      botao('Município', () => { e.marcador = MARC_MUNICIPIO; marcador.value = e.marcador; }, { classe: 'btn-peq btn-sec' }),
      botao('Advogado', () => { e.marcador = e.marcador && /PROCURADOR/.test(e.marcador) ? e.marcador : MARC_ADVOGADO; marcador.value = e.marcador; }, { classe: 'btn-peq btn-sec' }),
      botao('Limpar', () => { e.marcador = ''; marcador.value = ''; }, { classe: 'btn-peq btn-link' })),
    h('div', { class: 'grade-2' },
      campo('Processo nº', input(e.processo, (v) => { e.processo = v; })),
      caixa(e.exGestor, (v) => { e.exGestor = v; }, 'Responsável é ex-gestor (sai "(ex-gestor)" em vermelho)')),
    campo('Natureza', natureza),
    campo('Responsável', responsavel, 'Nome (cargo) — Exercício. Marque se é Prefeito atual ou ex-Prefeito.'),
    campo('Situação', situacao, 'Comece pelo decisório em caixa alta. **negrito** só no resultado. Termine com "Sem prazo." quando não houver.'),
    campo('OBS.', obs),
    e.textoBloco ? h('details', { class: 'bloco-texto' }, h('summary', {}, 'Texto publicado no diário'), h('pre', {}, e.textoBloco),
      botao('Usar como Situação', () => { e.situacao = e.situacaoOriginal || e.textoBloco; situacao.value = e.situacao; situacao.dispatchEvent(new Event('input')); }, { classe: 'btn-peq btn-sec' })) : null,
    h('div', { class: 'linha-botoes compacta' },
      e.inicio != null && ctx.verNoDiario ? botao('Ver no diário', () => ctx.verNoDiario(`t-${e.id}`), { classe: 'btn-sec btn-peq', icone: '◧', titulo: 'Abre a página do diário com a publicação grifada' }) : null,
      iaPronta(global) && e.textoBloco ? botao('Redigir com IA', redigir, { classe: 'btn-sec btn-peq', icone: '✦' }) : null,
      botao('Remover', () => { if (confirmar('Remover esta entrada?')) { ents.splice(i, 1); redesenhar(); } }, { classe: 'btn-peq btn-perigo' })),
    statusIa);
}

/* ------------------------------------------------------ relatório */

function cardRelatorio(ctx) {
  const { st, cfg, global } = ctx;
  const r = st.resultado;
  st.jurisprudencias = st.jurisprudencias || [];
  const lista = h('div', { class: 'entradas' });
  const redesenhar = () => trocar(lista, r.entradas.length ? r.entradas.map((e, i) => editorEntrada(e, i, ctx, redesenhar)) : h('p', { class: 'vazio' }, 'Nenhuma publicação da carteira nesta edição. Confira a seção "Para conferir" abaixo antes de concluir.'));
  ctx.redesenharEntradas = redesenhar;
  redesenhar();

  const listaJur = h('div', { class: 'juris' });
  const redesenharJuris = () => trocar(listaJur, st.jurisprudencias.map((j, i) => h('div', { class: 'juri' },
    h('div', { class: 'grade-2' }, campo('Processo', input(j.processo, (v) => { j.processo = v; })), campo('Decisório', input(j.decisorio, (v) => { j.decisorio = v; }, { placeholder: 'Acórdão PL-TCE nº 000/2026' }))),
    campo('Tese', textarea(j.tese, (v) => { j.tese = v; }, { linhas: 2 })),
    botao('Remover', () => { st.jurisprudencias.splice(i, 1); redesenharJuris(); }, { classe: 'btn-peq btn-perigo' }))));
  ctx.redesenharJuris = redesenharJuris;
  redesenharJuris();

  const resultadoGerar = h('div', {});
  const gerar = async () => {
    const entradas = r.entradas.filter((e) => e.incluir);
    if (!entradas.length && !confirmar('Nenhuma entrada marcada. Gerar o relatório mesmo assim?')) return;
    const longas = entradas.filter((e) => (e.situacao || '').length > 900 || /\[continua no texto publicado\]/.test(e.situacao || ''));
    if (longas.length && !confirmar(`${longas.length} entrada(s) ainda estão com o texto bruto do diário na Situação. Gerar mesmo assim?`)) return;
    try {
      const blob = await gerarRelatorioDiario({ data: dataTexto(st.data), retificacao: st.retificacao, entradas, jurisprudencias: st.jurisprudencias, escritorio: cfg.escritorio }, await imagens());
      const nome = nomeArquivoRelatorio(cfg, st.data || { d: 1, m: 1, a: 2026 });
      const res = await salvarArquivo(nome, blob, DOCX);
      st.relatorioDocx = { nome, blob };
      trocar(resultadoGerar, linhaSalvo(res, 'Relatório Diário'));
      ctx.refazerEmail?.();
      toast('Relatório Diário gerado — já vai anexado no .eml do passo 4.');
    } catch (e) { toast(`Erro ao gerar: ${e.message}`, 'erro', 6000); }
  };
  const redigirTodas = async () => {
    for (const e of r.entradas.filter((x) => x.incluir && x._redigir && x.textoBloco)) await e._redigir();
    toast('Entradas redigidas. Confira antes de gerar.');
  };
  return card('Relatório Diário – TCE/MA', { passo: '3', extra: h('span', { class: 'ajuda' }, `Edição de ${dataTexto(st.data)}`) },
    h('p', { class: 'ajuda' }, 'Só os 4 campos (Processo nº, Natureza, Responsável, Situação). Nunca relate ausência. Município da carteira sempre entra; se o responsável não bate, marque para verificar.'),
    campo('OBS. de retificação (opcional, sai em vermelho antes da 1ª entrada)', textarea(st.retificacao || '', (v) => { st.retificacao = v; }, { linhas: 2, placeholder: 'Ex.: processo autuado sob órgão estadual, sem o nome do gestor nos campos do sistema…' })),
    h('div', { class: 'linha-botoes compacta' },
      botao('Adicionar entrada', () => { r.entradas.push(novaEntradaManual()); redesenhar(); }, { classe: 'btn-sec btn-peq', icone: '+' }),
      iaPronta(global) ? botao('Redigir todas com IA', redigirTodas, { classe: 'btn-sec btn-peq', icone: '✦' }) : null),
    lista,
    h('h3', {}, 'Jurisprudências'),
    h('p', { class: 'ajuda' }, 'Teses dos processos da carteira desta edição que servem de precedente para a defesa.'),
    listaJur,
    botao('Adicionar jurisprudência', () => { st.jurisprudencias.push({ processo: '', tese: '', decisorio: '' }); redesenharJuris(); }, { classe: 'btn-sec btn-peq', icone: '+' }),
    h('div', { class: 'linha-botoes' }, botao('Gerar Relatório Diário (.docx)', gerar, { classe: 'btn-pri btn-grande', icone: '⬇' })),
    caixa(st.anexarGrifados !== false, (v) => { st.anexarGrifados = v; ctx.refazerEmail?.(); }, 'Anexar ao .eml um PDF grifado de cada publicação marcada (como o escritório envia)'),
    resultadoGerar);
}

/* ----------------------------------------------------- para conferir */

function cardConferir(ctx) {
  const { st } = ctx;
  const r = st.resultado;
  const criar = (x) => botao('Criar entrada', () => {
    r.entradas.push(novaEntradaManual({ processo: x.processo || '', trecho: x.trecho, titulo: x.categoria === 'municipio' ? `MUNICÍPIO DE ${String(x.rotulo).toUpperCase()}/MA` : undefined }));
    ctx.redesenharEntradas?.(); toast('Entrada criada no fim do relatório.');
  }, { classe: 'btn-peq btn-sec' });
  const municipiosFracos = r.ocorrencias.filter((o) => o.categoria === 'municipio' && !o.forte && !o.armadilha);
  const armadilhas = r.ocorrencias.filter((o) => o.armadilha);
  const semAno = r.ocorrencias.filter((o) => o.categoria === 'processoSemAno');
  const pers = r.ocorrencias.filter((o) => o.categoria === 'personalizada');
  const quase = r.quaseAcertos.filter((q) => !q.comum && q.hits.length);
  const nada = !r.foraDeBloco.length && !municipiosFracos.length && !armadilhas.length && !semAno.length && !pers.length && !quase.length && !r.sinalizar.length;
  return card('Para conferir', { classe: 'card-conferir' },
    nada ? h('p', { class: 'vazio' }, 'Nada pendente de conferência.') : h('p', { class: 'ajuda' }, 'Ocorrências que não viraram entrada sozinhas. Município da carteira no diário é sempre alerta: abra o PDF na página indicada e decida.'),
    r.sinalizar.length ? listaOcorrencias('Advogados fora do parâmetro (só sinalizar)', r.sinalizar.flatMap((s) => s.hits.map((x) => ({ ...x, rotulo: s.nome })))) : null,
    listaOcorrencias('Nomes da carteira fora de bloco de processo', r.foraDeBloco, { aberto: true, alto: true, acao: criar }),
    listaOcorrencias('Municípios citados sem indicação de ente', municipiosFracos, { acao: criar }),
    quase.length ? h('details', { class: 'ocorrencias' }, h('summary', {}, h('strong', {}, '2ª passada — sobrenome raro (variação de grafia)'), ` (${quase.reduce((s, q) => s + q.hits.length, 0)})`),
      quase.map((q) => listaOcorrencias(`${q.gestor} · "${q.token}"`, q.hits, { acao: criar }))) : null,
    listaOcorrencias('Armadilhas conhecidas (NÃO são nossas)', armadilhas),
    listaOcorrencias('Processos sem ano — conferir o contexto', semAno, { acao: criar }),
    listaOcorrencias('Suas buscas', pers, { aberto: pers.some((x) => x.alerta === 'alto'), alto: pers.some((x) => x.alerta === 'alto') }));
}

/* --------------------------------------------- publicações separadas */

function cardPublicacoes(ctx) {
  const r = ctx.st.resultado;
  if (!r.publicacoes?.length) return null;
  const secoes = (r.secoes || []).filter((x) => x.total);
  return card(`Edição separada em ${r.publicacoes.length} publicações`, { classe: 'card-fino' },
    h('p', { class: 'ajuda' }, 'O diário foi cortado publicação por publicação (processo, acórdão, edital, portaria…), seção por seção. Na conferência dá para ver cada corte desenhado na página.'),
    h('div', { class: 'selos' }, secoes.map((x) => h('span', { class: 'selo selo-neutro' }, `${x.orgao ? `${x.orgao} · ` : ''}${x.tipo}: ${x.total}`))),
    ctx.verNoDiario ? h('div', { class: 'linha-botoes compacta' }, botao('Ver a separação no diário', () => ctx.verNoDiario(`t-pub-${r.publicacoes[0].k}`), { classe: 'btn-sec btn-peq', icone: '◧' })) : null);
}

/* --------------------------------------------------- informativo pauta */

function cardPauta(ctx) {
  const { st, cfg } = ctx;
  const pt = st.resultado.pauta;
  if (!pt) return null;
  st.pautaDoc = st.pautaDoc || {
    numero: pt.numero, tipo: pt.tipo || 'ORDINÁRIA', orgao: pt.orgao || 'PLENO', data: pt.data ? formatar(pt.data, 'DD/MM/AAAA') : '', comObjeto: true,
    processos: pt.nossos.map((x) => ({ titulo: x.titulo || '', processo: x.processo, natureza: x.natureza, exercicio: x.exercicio, responsavel: x.responsavel, relator: x.relator, objeto: x.objeto, obs: '', marcador: x.marcador || '' })),
  };
  const d = st.pautaDoc;
  const res = h('div', {});
  const lista = h('div', {});
  const redesenhar = () => trocar(lista, d.processos.map((x, i) => h('div', { class: 'entrada' },
    h('div', { class: 'entrada-cab' }, h('span', { class: 'num' }, `${i + 1}.`), textarea(x.titulo, (v) => { x.titulo = v; }, { linhas: 1, classe: 'entrada-titulo' }),
      botao('Remover', () => { d.processos.splice(i, 1); redesenhar(); }, { classe: 'btn-peq btn-perigo' })),
    h('div', { class: 'grade-2' }, campo('Processo nº', input(x.processo, (v) => { x.processo = v; })), campo('Exercício', input(x.exercicio, (v) => { x.exercicio = v; }))),
    campo('Natureza', input(x.natureza, (v) => { x.natureza = v; })),
    campo('Responsável', input(x.responsavel, (v) => { x.responsavel = v; })),
    campo('Relator', input(x.relator, (v) => { x.relator = v; })),
    campo('Objeto', textarea(x.objeto, (v) => { x.objeto = v; }, { linhas: 2 })),
    campo('OBS. (vermelho)', textarea(x.obs, (v) => { x.obs = v; }, { linhas: 1 }))))
    .concat(d.processos.length ? [] : [h('p', { class: 'vazio' }, 'Nenhum processo da carteira na pauta — então não existe informativo. Não precisa avisar que não saiu.')]));
  redesenhar();
  return card(`Informativo de Pauta — ${pt.numero || 'N'}ª Sessão ${pt.tipo || ''} ${pt.orgao ? 'do ' + pt.orgao : ''}`, { classe: 'card-pauta' },
    h('p', { class: 'ajuda' }, `A edição publicou pauta (p. ${pt.p}) com ${pt.totalProcessos} processo(s); ${pt.nossos.length} da carteira.`,
      ctx.verNoDiario ? botao('Ver no diário', () => ctx.verNoDiario(`t-pauta-${st.resultado.pautas.indexOf(pt)}`), { classe: 'btn-link btn-peq', icone: '◧' }) : null),
    h('div', { class: 'grade-3' }, campo('Nº da sessão', input(d.numero, (v) => { d.numero = v; })), campo('Tipo', input(d.tipo, (v) => { d.tipo = v; })), campo('Órgão', input(d.orgao, (v) => { d.orgao = v; }))),
    h('div', { class: 'grade-2' }, campo('Data da sessão', input(d.data, (v) => { d.data = v; }, { placeholder: 'DD/MM/AAAA' })), caixa(d.comObjeto, (v) => { d.comObjeto = v; }, 'Incluir o campo Objeto')),
    lista,
    botao('Adicionar processo', () => { d.processos.push({ titulo: '', processo: '', natureza: '', exercicio: '', responsavel: '', relator: '', objeto: '', obs: '' }); redesenhar(); }, { classe: 'btn-sec btn-peq', icone: '+' }),
    h('div', { class: 'linha-botoes' }, botao('Gerar Informativo de Pauta (.docx)', async () => {
      if (!d.processos.length) { toast('Sem processo da carteira na pauta.', 'erro'); return; }
      try {
        const blob = await gerarInformativoPauta({ ...d, escritorio: cfg.escritorio }, await imagens());
        trocar(res, linhaSalvo(await salvarArquivo(nomeArquivoPauta(cfg, st.data || { d: 1, m: 1, a: 2026 }, d.numero), blob, DOCX), 'Informativo de Pauta'));
      } catch (e) { toast(`Erro: ${e.message}`, 'erro', 6000); }
    }, { classe: 'btn-pri', icone: '⬇' })),
    res);
}

/* --------------------------------------------- informativo individual */

function cardInformativoIndividual(ctx) {
  const { st } = ctx;
  const res = h('div', {});
  const ta = textarea(st.informativoJson || '', (v) => { st.informativoJson = v; }, { linhas: 10, classe: 'json' });
  const carregarModelo = async (arq) => {
    if (!arq) return;
    try {
      const j = await (await fetch(`modelos/informativos/${arq}`)).json();
      delete j.saida;
      st.informativoJson = JSON.stringify(j, null, 1);
      ta.value = st.informativoJson; ta.dispatchEvent(new Event('input'));
    } catch { toast('Não consegui carregar o modelo.', 'erro'); }
  };
  return h('details', { class: 'card card-recolhido' },
    h('summary', { class: 'card-cab' }, h('h2', {}, 'Informativo individual ao gestor (1 página)')),
    h('div', { class: 'card-corpo' },
      h('p', { class: 'ajuda' }, 'Material separado, dirigido a um gestor, a partir de algo encontrado no diário (alerta de despesa com pessoal, citação, multa, débito, transparência). Uma página, corpo mínimo 11 pt, títulos em pergunta, consequências modeladas para aquele gestor. Timbrado duplo BFB + Adriana (Pinheiro: só Adriana).'),
      campo('Começar de um modelo', seletor('', [{ valor: '', rotulo: 'Escolha…' }, ...MODELOS_INFORMATIVO.map((m) => ({ valor: m.arquivo, rotulo: m.rotulo }))], carregarModelo)),
      campo('Conteúdo (JSON — mesmos campos do gerador do escritório)', ta, 'timbrado ("duplo" ou "adriana"), titulo, municipio, gestor, fonte, perg1, trata, perg2, num, numL2, numL3, patamares, perg4, acoes, perg5, consequencias, rodape.'),
      h('div', { class: 'linha-botoes' }, botao('Gerar informativo (.docx)', async () => {
        let D;
        try { D = JSON.parse(st.informativoJson || ''); } catch { toast('O JSON tem erro de formatação.', 'erro'); return; }
        try {
          const blob = await gerarInformativoIndividual(D, await imagens());
          const nome = `INFORMATIVO_${String(D.municipio || 'GESTOR').replace(/^Munic[íi]pio de /i, '').replace(/\/MA$/i, '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').toUpperCase()}_${String(D.titulo || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').toUpperCase().slice(0, 40)}.docx`;
          trocar(res, linhaSalvo(await salvarArquivo(nome, blob, DOCX), 'Informativo'), h('p', { class: 'ajuda' }, 'Confira se coube em UMA página. Se não coube, corte texto — nunca reduza a fonte.'));
        } catch (e) { toast(`Erro: ${e.message}`, 'erro', 6000); }
      }, { classe: 'btn-pri', icone: '⬇' })),
      res));
}

/* ---------------------------------------------------------------- aba */

export function renderTcema(ctx) {
  const { st } = ctx;
  const r = st.resultado;
  if (!r) return cardInformativoIndividual(ctx);
  return h('div', {},
    card('Resultado', { passo: '2' },
      resumoSelos([[`Entradas: ${r.entradas.filter((e) => !e.naPauta).length}`, r.entradas.length ? 'info' : 'neutro'],
        r.pauta ? [`Pauta: ${r.pauta.nossos.length} da carteira`, r.pauta.nossos.length ? 'alto' : 'neutro'] : ['Sem pauta nesta edição', 'neutro'],
        [`Publicações: ${r.publicacoes?.length ?? 0}`, 'neutro'], r.edicao ? [`Edição nº ${r.edicao}`, 'neutro'] : null,
        r.resumo.armadilhas ? [`Armadilhas: ${r.resumo.armadilhas}`, 'aviso'] : null]),
      blocoAvisos(r.avisos),
      !(r.publicacoes || []).some((x) => x.processo) ? h('div', { class: 'aviso' }, '⚠ Nenhum cabeçalho "Processo nº 0000/0000" reconhecido. Se o PDF é imagem (digitalizado), ele não tem texto: rode OCR antes.') : null),
    cardRelatorio(ctx),
    cardConferir(ctx),
    cardPublicacoes(ctx),
    cardPauta(ctx),
    cardInformativoIndividual(ctx));
}
