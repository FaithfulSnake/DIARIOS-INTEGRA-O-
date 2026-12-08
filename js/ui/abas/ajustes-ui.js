/* ajustes-ui.js — aba Ajustes: IA (opcional), leitura de PDF, tema, backup e informações */

import { h, card, campo, botao, input, caixa, seletor, toast, trocar, confirmar } from '../dom.js';
import { P } from '../plataforma.js';
import { modoArmazenamento } from '../../core/storage.js';
import { baixarArquivo } from '../../core/email.js';
import { MODELOS, ESFORCOS, perguntar, mensagemDeErro } from '../../core/ia.js';

const ROT_ESFORCO = { low: 'Baixo (rápido)', medium: 'Médio (padrão)', high: 'Alto', xhigh: 'Muito alto', max: 'Máximo (lento)' };

/**
 * ctx: { global, salvarGlobal(), exportarTudo(), importarTudo(obj), aplicarTema(), versao }
 */
export function renderAjustes(ctx) {
  const { global } = ctx;
  const g = global;
  const salvar = async () => { const ok = await ctx.salvarGlobal(); if (!ok) toast('Não consegui salvar os ajustes.', 'erro'); };

  /* ------------------------------------------------------------ IA */
  const statusIa = h('div', { class: 'status-ia' });
  const chave = input(g.ia.chave, (v) => { g.ia.chave = v.trim(); salvar(); }, { tipo: 'password', placeholder: 'sk-ant-…' });
  chave.autocomplete = 'off';
  const mostrar = botao('Mostrar', () => { chave.type = chave.type === 'password' ? 'text' : 'password'; mostrar.lastChild.textContent = chave.type === 'password' ? 'Mostrar' : 'Ocultar'; }, { classe: 'btn-peq btn-link' });
  const testar = botao('Testar a chave', async () => {
    if (!g.ia.chave) { toast('Cole a chave primeiro.', 'erro'); return; }
    testar.disabled = true;
    trocar(statusIa, h('span', { class: 'ajuda' }, 'Testando…'));
    try {
      const t = await perguntar({ chave: g.ia.chave, modelo: g.ia.modelo, esforco: 'low', sistema: 'Responda só com a palavra OK.', mensagem: 'Teste de conexão.' });
      trocar(statusIa, h('span', { class: 'ok' }, `✔ Funcionando (${g.ia.modelo}): ${t.trim().slice(0, 40)}`));
    } catch (e) { trocar(statusIa, h('span', { class: 'erro' }, mensagemDeErro(e))); }
    testar.disabled = false;
  }, { classe: 'btn-sec' });

  const cardIa = card('Inteligência artificial (opcional)', {},
    h('p', { class: 'ajuda' }, 'Tudo funciona sem IA: a busca, as regras de cada diário, os documentos e os e-mails são feitos aqui no aparelho. A IA só ajuda a redigir a Situação/OBS. das entradas do TCE/MA e responde perguntas sobre a edição. Quando usada, o trecho do diário é enviado à API da Anthropic com a SUA chave, que fica guardada só neste aparelho.'),
    caixa(g.ia.ativa, (v) => { g.ia.ativa = v; salvar(); }, 'Usar IA'),
    campo('Chave da API da Anthropic', h('div', { class: 'linha-link' }, chave, mostrar), 'Crie em console.anthropic.com → API Keys. Cobrança por uso na sua conta.'),
    h('div', { class: 'grade-2' },
      campo('Modelo', seletor(g.ia.modelo, MODELOS.map((m) => ({ valor: m.id, rotulo: m.rotulo })), (v) => { g.ia.modelo = v; salvar(); })),
      campo('Esforço de raciocínio', seletor(g.ia.esforco, ESFORCOS.map((e) => ({ valor: e, rotulo: ROT_ESFORCO[e] || e })), (v) => { g.ia.esforco = v; salvar(); }))),
    h('div', { class: 'linha-botoes' }, testar), statusIa);

  /* ----------------------------------------------------------- PDF */
  const cardPdf = card('Leitura do PDF', {},
    campo('Ordem do texto', seletor(g.pdf.modo, [
      { valor: 'colunas', rotulo: 'Por colunas (recomendado — DOE MA, DOM SLZ, DOU)' },
      { valor: 'bruto', rotulo: 'Ordem interna do arquivo (use se o texto sair embaralhado)' },
    ], (v) => { g.pdf.modo = v; salvar(); toast('Vale para a próxima edição carregada.'); }),
    'PDF digitalizado (imagem) não tem texto: passe por OCR antes.'));

  /* ---------------------------------------------------------- tela */
  const cardTela = card('Aparência', {},
    campo('Tema', seletor(g.tema || 'auto', [{ valor: 'auto', rotulo: 'Igual ao aparelho' }, { valor: 'claro', rotulo: 'Claro' }, { valor: 'escuro', rotulo: 'Escuro' }],
      (v) => { g.tema = v; salvar(); ctx.aplicarTema(); })));

  /* -------------------------------------------------------- backup */
  const arquivo = h('input', { type: 'file', accept: '.json,application/json', class: 'oculto' });
  arquivo.addEventListener('change', async () => {
    const f = arquivo.files[0];
    if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (!j || typeof j !== 'object' || !j.configs) throw new Error('Arquivo não é um backup dos Diários.');
      if (!confirmar('Substituir TODAS as configurações deste aparelho pelas do backup?')) return;
      await ctx.importarTudo(j);
      toast('Backup restaurado.');
    } catch (e) { toast(e.message || 'Arquivo inválido.', 'erro'); }
    arquivo.value = '';
  });
  const cardBackup = card('Backup das configurações', {},
    h('p', { class: 'ajuda' }, 'Leve as buscas, carteiras, clientes, assuntos e destinatários de um aparelho para outro (extensão ⇄ Termux). A chave da IA não vai no backup.'),
    h('div', { class: 'linha-botoes' },
      botao('Exportar tudo', async () => baixarArquivo(`diarios-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(await ctx.exportarTudo(), null, 2), 'application/json'), { classe: 'btn-sec', icone: '⬇' }),
      botao('Importar backup', () => arquivo.click(), { classe: 'btn-sec', icone: '⬆' }), arquivo));

  /* ---------------------------------------------------------- sobre */
  const modo = { extensao: 'Extensão do navegador', termux: 'Termux (servidor local no celular)', web: 'Página web' }[P.modo];
  const arm = { servidor: 'arquivo ~/.diarios/config.json (compartilhado com o comando "diarios")', chrome: 'armazenamento da extensão (só este navegador)', local: 'armazenamento local do navegador' }[modoArmazenamento()];
  const cardSobre = card('Sobre', {},
    h('dl', { class: 'sobre' },
      h('dt', {}, 'Versão'), h('dd', {}, ctx.versao),
      h('dt', {}, 'Rodando como'), h('dd', {}, modo),
      h('dt', {}, 'Configurações em'), h('dd', {}, arm),
      P.info?.saida ? [h('dt', {}, 'Arquivos gerados em'), h('dd', {}, h('code', {}, P.info.saida))] : null,
      h('dt', {}, 'Privacidade'), h('dd', {}, 'Os PDFs são lidos no próprio aparelho. Nada é enviado a lugar nenhum, a não ser o que você mandar para a IA (se ligada).')));

  return h('div', { class: 'ajustes' }, cardIa, cardPdf, cardTela, cardBackup, cardSobre);
}
