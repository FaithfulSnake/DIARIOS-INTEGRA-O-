/* =============================================================================
 * config-ui.js — "Configurar buscas" de cada aba
 *
 * Editor genérico guiado por esquema: cada aba diz quais listas tem (clientes,
 * municípios, gestores, termos, assuntos, destinatários…) e o editor monta os
 * formulários. No topo, sempre, o formulário "Nova busca" para acrescentar
 * qualquer coisa nova a procurar dentro dos diários.
 * ========================================================================== */

import { h, card, campo, botao, input, textarea, caixa, seletor, toast, confirmar, debounce, trocar } from './dom.js';
import { baixarArquivo } from '../core/email.js';
import { norm } from '../core/texto.js';

const MODOS = [
  { valor: 'literal', rotulo: 'Texto (ignora acentos e maiúsculas)' },
  { valor: 'achatado', rotulo: 'Texto colado (ignora também espaços e pontuação — nomes quebrados, CNPJ)' },
  { valor: 'regex', rotulo: 'Expressão regular (avançado)' },
];
const ALERTAS = [{ valor: 'normal', rotulo: 'Normal' }, { valor: 'alto', rotulo: 'Alta — destacar em vermelho' }];
const SITUACOES_GESTOR = [{ valor: 'atual', rotulo: 'Gestor atual' }, { valor: 'ex', rotulo: 'Ex-gestor' }, { valor: 'acompanhamento', rotulo: 'Só acompanhamento' }];
const TRATAMENTOS = [{ valor: 'Dra.', rotulo: 'Dra.' }, { valor: 'Dr.', rotulo: 'Dr.' }, { valor: '', rotulo: '(nenhum)' }];

const lista = (chave, rotulo, ajuda) => ({ chave, rotulo, tipo: 'lista', ajuda });
const texto = (chave, rotulo, ajuda) => ({ chave, rotulo, tipo: 'texto', ajuda });
const longo = (chave, rotulo, ajuda) => ({ chave, rotulo, tipo: 'textoLongo', ajuda });
const bool = (chave, rotulo) => ({ chave, rotulo, tipo: 'bool' });
const opcoes = (chave, rotulo, ops) => ({ chave, rotulo, tipo: 'opcoes', opcoes: ops });

export const ESQUEMAS = {
  tcema: [
    { sec: 'buscas', categoria: true },
    { sec: 'tabela', chave: 'municipios', titulo: 'Municípios da carteira', ajuda: 'Toda publicação de Prefeitura, Câmara, Fundo ou Secretaria destes municípios ENTRA no relatório, mesmo se o responsável não estiver na lista.', resumo: (r) => r.nome,
      campos: [texto('nome', 'Município'), lista('variantes', 'Outras grafias', 'Separe por vírgula. Ex.: Senador La Roque')] },
    { sec: 'tabela', chave: 'gestores', titulo: 'Gestores e ex-gestores', ajuda: 'Nome do gestor entra sozinho. Marque se é atual ou ex — o relatório indica isso.', resumo: (r) => `${r.nome} — ${r.ente || ''} (${r.situacao === 'ex' ? 'ex' : r.situacao === 'acompanhamento' ? 'acomp.' : 'atual'})`,
      campos: [texto('nome', 'Nome completo'), lista('variantes', 'Outras grafias', 'Como o diário costuma escrever. Ex.: Seltom Miranda de Melo'), texto('ente', 'Ente (PM/CM …)'), texto('cargo', 'Cargo'), texto('mandatos', 'Mandatos'), opcoes('situacao', 'Situação', SITUACOES_GESTOR)] },
    { sec: 'tabela', chave: 'advogados', titulo: 'Advogados do escritório', ajuda: 'Processo com um destes como procurador entra no relatório, com marcador vermelho se o responsável não estiver na lista.', resumo: (r) => `${r.nome} ${r.oab ? '— ' + r.oab : ''}`,
      campos: [texto('nome', 'Nome'), texto('oab', 'OAB / CNPJ'), opcoes('tratamento', 'Tratamento', TRATAMENTOS), lista('variantes', 'Outras formas de busca', 'Ex.: OAB/MA 18.101')] },
    { sec: 'tabela', chave: 'responsaveisPorAdvogado', titulo: 'Responsáveis fora da lista com advogado do escritório', resumo: (r) => `${r.nome} — ${r.ente || ''}`,
      campos: [texto('nome', 'Nome'), texto('ente', 'Ente'), texto('cargo', 'Cargo'), opcoes('situacao', 'Situação', SITUACOES_GESTOR), texto('obs', 'Observação')] },
    { sec: 'tabela', chave: 'processos', titulo: 'Processos monitorados por número', ajuda: 'Só entram no relatório se saírem. Número sem ano casa com qualquer ano (confira o contexto).', resumo: (r) => `${r.numero} ${r.ente ? '— ' + r.ente : ''}`,
      campos: [texto('numero', 'Número (0000/0000)'), texto('ente', 'Ente / responsável'), texto('obs', 'Observação'), bool('permanente', 'Monitoramento permanente')] },
    { sec: 'tabela', chave: 'armadilhas', titulo: 'Armadilhas (quase-acertos que NÃO são nossos)', resumo: (r) => `${r.aparece} ≠ ${r.naoConfundir}`,
      campos: [texto('aparece', 'Aparece no diário'), texto('naoConfundir', 'Não confundir com')] },
    { sec: 'tabela', chave: 'sinalizar', titulo: 'Só sinalizar (não entram no relatório)', resumo: (r) => r.nome,
      campos: [texto('nome', 'Nome'), texto('obs', 'Observação')] },
    { sec: 'listaSimples', chave: 'sobrenomesComuns', titulo: 'Sobrenomes comuns (fora da 2ª passada por sobrenome raro)' },
    { sec: 'objeto', chave: 'email', titulo: 'E-mail de envio', campos: [texto('assunto', 'Assunto', '{DATA} vira a data da edição'), longo('corpo', 'Corpo', '{OBS} vira a OBS. em caixa alta, quando houver'), lista('destinatarios', 'Destinatários')] },
    { sec: 'objeto', chave: 'escritorio', titulo: 'Assinatura dos documentos', campos: [texto('nome', 'Escritório'), texto('subtitulo', 'Subtítulo')] },
    { sec: 'objeto', chave: 'nomeArquivo', titulo: 'Nomes dos arquivos', campos: [texto('relatorio', 'Relatório Diário'), texto('pauta', 'Informativo de Pauta')] },
  ],
  dou: [
    { sec: 'buscas' },
    { sec: 'tabela', chave: 'clientes', titulo: 'Clientes monitoradas', ajuda: 'Busca "colada" (sem espaços nem acentos): pega nomes quebrados pelo PDF. Inclua a raiz do CNPJ só com números.', resumo: (r) => `${r.nome}${r.cnpj ? ' — ' + r.cnpj : ''}`,
      campos: [texto('nome', 'Razão social'), texto('cnpj', 'CNPJ'), lista('variantes', 'Outras formas de busca'), bool('alertaImediato', 'Avisar com destaque se aparecer')] },
    { sec: 'tabela', chave: 'homonimos', titulo: 'Homônimos (parecidos que NÃO são a cliente)', resumo: (r) => `${r.nome} — ${r.cnpj}`, campos: [texto('nome', 'Empresa'), texto('cnpj', 'CNPJ')] },
    { sec: 'tabela', chave: 'alvosFracos', titulo: 'Buscas fracas (só listar para conferir)', resumo: (r) => r.rotulo, campos: [texto('rotulo', 'Nome'), texto('regex', 'Expressão regular')] },
    { sec: 'objeto', chave: 'assuntos', titulo: 'Assuntos padronizados', ajuda: '{DATA} = data da edição (DD.MM.AAAA). Repare no traço: antes ou depois da data, conforme o padrão do escritório.',
      campos: [texto('pautaComMencao', 'Com pauta e COM menção'), texto('pautaSemMencao', 'Com pauta e SEM menção'), texto('semPauta', 'Sem pauta'), texto('naoPublicado', 'Não publicado'), texto('emAtraso', 'Publicado em atraso')] },
    { sec: 'objeto', chave: 'linhas', titulo: 'Frases do corpo', campos: [longo('semMencao', 'Sem menção'), longo('comMencao', 'Com menção ({ONDE} = onde apareceu)'), longo('naoPublicado', 'Não publicado')] },
    { sec: 'listaSimples', chave: 'destinatarios', titulo: 'Destinatários' },
    { sec: 'objeto', chave: 'fonte', titulo: 'Fonte e arquivo', campos: [texto('url', 'Site do diário'), texto('nomeArquivo', 'Nome do arquivo')] },
    { sec: 'raiz', titulo: 'Opções', campos: [bool('transcreverPautas', 'Transcrever as pautas inteiras no corpo do e-mail')] },
  ],
  doema: [
    { sec: 'buscas' },
    { sec: 'tabela', chave: 'clientes', titulo: 'Clientes monitoradas', ajuda: 'Se aparecerem em pauta: urgência — avisar pelo canal direto.', resumo: (r) => r.nome,
      campos: [texto('nome', 'Razão social'), texto('cnpj', 'CNPJ'), lista('variantes', 'Outras formas de busca'), bool('alertaImediato', 'Avisar com destaque se aparecer')] },
    { sec: 'tabela', chave: 'termosFiscais', titulo: 'Termos fiscais monitorados', resumo: (r) => `${r.rotulo} (${r.alerta === 'alto' ? 'alta' : 'normal'})`,
      campos: [texto('rotulo', 'Nome'), texto('termo', 'O que procurar'), opcoes('alerta', 'Importância', ALERTAS)] },
    { sec: 'tabela', chave: 'termosPauta', titulo: 'Sinais de pauta do TARF', resumo: (r) => r.rotulo, campos: [texto('rotulo', 'Nome'), texto('termo', 'O que procurar')] },
    { sec: 'tabela', chave: 'atos', titulo: 'Títulos de atos do Executivo (MP, Lei, Decreto, Portaria GABIN)', resumo: (r) => r.rotulo, campos: [texto('rotulo', 'Nome'), texto('regex', 'Expressão regular do título')] },
    { sec: 'objeto', chave: 'assuntos', titulo: 'Assuntos padronizados', ajuda: '"Matéria relevante" = pauta de julgamento, e só.', campos: [texto('comPauta', 'Com pauta'), texto('semPauta', 'Sem pauta'), texto('naoPublicado', 'Não publicado'), texto('emAtraso', 'Publicado em atraso')] },
    { sec: 'objeto', chave: 'linhas', titulo: 'Frases do corpo', campos: [texto('comPauta', 'Houve pauta'), texto('semPauta', 'Sem pauta'), longo('clientesNao', 'Clientes não listadas'), longo('clientesSim', 'Clientes listadas ({CLIENTES})'), texto('semSefaz', 'Sem atos da SEFAZ'), longo('atraso', 'Atraso ({EDICAO}, {DATA_EXTENSO}, {DATA_ACESSO})'), longo('naoPublicado', 'Não publicado')] },
    { sec: 'listaSimples', chave: 'destinatarios', titulo: 'Destinatários' },
    { sec: 'objeto', chave: 'fonte', titulo: 'Fonte e arquivo', campos: [texto('url', 'Site do diário'), texto('caminho', 'Caminho no site'), texto('nomeArquivo', 'Nome do arquivo')] },
    { sec: 'raiz', titulo: 'Opções', campos: [longo('avisoImediato', 'Aviso quando cliente aparece')] },
  ],
  domslz: [
    { sec: 'buscas' },
    { sec: 'tabela', chave: 'clientes', titulo: 'Clientes do escritório', ajuda: 'Complete razão social, CNPJ e inscrição municipal de cada cliente com processo no TARF/SEMFAZ.', resumo: (r) => r.nome,
      campos: [texto('nome', 'Razão social'), texto('cnpj', 'CNPJ'), texto('inscricaoMunicipal', 'Inscrição municipal'), lista('variantes', 'Outras formas de busca'), bool('alertaImediato', 'Avisar com destaque se aparecer'), texto('obs', 'Observação')] },
    { sec: 'tabela', chave: 'termosTarf', titulo: 'Sinais de matéria do TARF', resumo: (r) => r.rotulo, campos: [texto('rotulo', 'Nome'), texto('termo', 'O que procurar')] },
    { sec: 'objeto', chave: 'assuntos', titulo: 'Assuntos padronizados', ajuda: 'Acórdão sem pauta NÃO torna o diário "com matéria relevante".', campos: [texto('comPauta', 'Com pauta'), texto('semPauta', 'Sem pauta'), texto('naoPublicado', 'Não publicado'), texto('emAtraso', 'Publicado em atraso')] },
    { sec: 'objeto', chave: 'linhas', titulo: 'Frases do corpo', campos: [texto('semMateria', 'Sem matéria do TARF'), texto('clientesNao', 'Nenhum cliente na pauta'), longo('clientesSim', 'Cliente na pauta ({CLIENTES})'), longo('naoPublicado', 'Não publicado')] },
    { sec: 'listaSimples', chave: 'destinatarios', titulo: 'Destinatários' },
    { sec: 'objeto', chave: 'fonte', titulo: 'Fonte e arquivo', campos: [texto('url', 'Site do diário'), texto('nomeArquivo', 'Nome do arquivo')] },
    { sec: 'raiz', titulo: 'Opções', campos: [longo('avisoImediato', 'Aviso quando cliente aparece')] },
  ],
};

/* ------------------------------------------------------------- campos */

function editorCampo(obj, c, mudou) {
  const v = obj[c.chave];
  switch (c.tipo) {
    case 'lista': {
      const el = input(Array.isArray(v) ? v.join(', ') : (v || ''), (s) => { obj[c.chave] = s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean); mudou(); });
      return campo(c.rotulo, el, c.ajuda);
    }
    case 'textoLongo': return campo(c.rotulo, textarea(v || '', (s) => { obj[c.chave] = s; mudou(); }, { linhas: 2 }), c.ajuda);
    case 'bool': return caixa(!!v, (b) => { obj[c.chave] = b; mudou(); }, c.rotulo);
    case 'opcoes': return campo(c.rotulo, seletor(v ?? c.opcoes[0].valor, c.opcoes, (s) => { obj[c.chave] = s; mudou(); }), c.ajuda);
    default: return campo(c.rotulo, input(v ?? '', (s) => { obj[c.chave] = s; mudou(); }), c.ajuda);
  }
}

function novoItem(sec) {
  const o = {};
  for (const c of sec.campos) o[c.chave] = c.tipo === 'lista' ? [] : c.tipo === 'bool' ? false : c.tipo === 'opcoes' ? c.opcoes[0].valor : '';
  return o;
}

function secaoTabela(cfg, sec, mudou) {
  if (!Array.isArray(cfg[sec.chave])) cfg[sec.chave] = [];
  const arr = cfg[sec.chave];
  const caixaLista = h('div', { class: 'cfg-lista' });
  let filtro = '';
  const contador = h('span', { class: 'contador' });
  const desenhar = (abrirUltimo = false) => {
    const f = norm(filtro);
    const itens = arr.map((r, i) => ({ r, i })).filter(({ r }) => !f || norm(JSON.stringify(r)).includes(f));
    contador.textContent = `(${arr.length})`;
    trocar(caixaLista, itens.map(({ r, i }) => {
      const det = h('details', { class: 'cfg-item', open: abrirUltimo && i === arr.length - 1 },
        h('summary', {}, h('span', { class: 'resumo' }, (sec.resumo ? sec.resumo(r) : JSON.stringify(r)) || '(novo item — toque para preencher)')),
        h('div', { class: 'cfg-campos' }, sec.campos.map((c) => editorCampo(r, c, () => { mudou(); det.querySelector('.resumo').textContent = (sec.resumo ? sec.resumo(r) : '') || '(novo item)'; }))),
        h('div', { class: 'cfg-acoes' }, botao('Remover', () => { if (confirmar('Remover este item?')) { arr.splice(i, 1); mudou(); desenhar(); } }, { classe: 'btn-perigo btn-peq' })));
      return det;
    }));
    if (!itens.length) caixaLista.append(h('p', { class: 'vazio' }, filtro ? 'Nada com esse filtro.' : 'Lista vazia.'));
  };
  desenhar();
  const filtroEl = input('', (s) => { filtro = s; desenhar(); }, { placeholder: 'Filtrar…', classe: 'filtro' });
  return h('details', { class: 'cfg-sec', open: sec.abrir },
    h('summary', {}, h('strong', {}, sec.titulo), ' ', contador),
    sec.ajuda ? h('p', { class: 'ajuda' }, sec.ajuda) : null,
    h('div', { class: 'cfg-barra' }, arr.length > 6 ? filtroEl : null,
      botao('Adicionar', () => { arr.push(novoItem(sec)); mudou(); filtro = ''; filtroEl.value = ''; desenhar(true); }, { classe: 'btn-sec btn-peq', icone: '+' })),
    caixaLista);
}

function secaoListaSimples(cfg, sec, mudou) {
  if (!Array.isArray(cfg[sec.chave])) cfg[sec.chave] = [];
  const ta = textarea(cfg[sec.chave].join('\n'), (s) => { cfg[sec.chave] = s.split(/\n|,|;/).map((x) => x.trim()).filter(Boolean); mudou(); }, { linhas: 4 });
  return h('details', { class: 'cfg-sec' }, h('summary', {}, h('strong', {}, sec.titulo), ` (${cfg[sec.chave].length})`), h('p', { class: 'ajuda' }, 'Um por linha.'), ta);
}

function secaoObjeto(cfg, sec, mudou) {
  const alvo = sec.sec === 'raiz' ? cfg : (cfg[sec.chave] = cfg[sec.chave] || {});
  return h('details', { class: 'cfg-sec' }, h('summary', {}, h('strong', {}, sec.titulo)),
    sec.ajuda ? h('p', { class: 'ajuda' }, sec.ajuda) : null,
    h('div', { class: 'cfg-campos' }, sec.campos.map((c) => editorCampo(alvo, c, mudou))));
}

/* -------------------------------------------------------- buscas novas */

function secaoBuscas(cfg, sec, mudou, { testar }) {
  if (!Array.isArray(cfg.buscas)) cfg.buscas = [];
  const nova = { termo: '', rotulo: '', modo: 'literal', alerta: 'normal', categoria: 'personalizada', ativo: true };
  const resultadoTeste = h('div', { class: 'teste-busca' });
  const listaEl = h('div', { class: 'cfg-lista' });
  const desenharLista = () => {
    trocar(listaEl, cfg.buscas.length ? cfg.buscas.map((b, i) => h('div', { class: `busca-item ${b.ativo === false ? 'inativa' : ''}` },
      caixa(b.ativo !== false, (v) => { b.ativo = v; mudou(); desenharLista(); }, ''),
      h('div', { class: 'busca-txt' }, h('strong', {}, b.rotulo || b.termo), h('small', {}, ` ${MODOS.find((m) => m.valor === b.modo)?.rotulo.split(' (')[0] || ''} · "${b.termo}"${b.alerta === 'alto' ? ' · alta' : ''}${b.categoria === 'carteira' ? ' · vira entrada' : ''}`)),
      testar ? botao('Testar', () => mostrarTeste(b), { classe: 'btn-peq btn-sec' }) : null,
      botao('×', () => { cfg.buscas.splice(i, 1); mudou(); desenharLista(); }, { classe: 'btn-peq btn-perigo', titulo: 'Remover' }))) : h('p', { class: 'vazio' }, 'Nenhuma busca sua ainda. Use o formulário acima.'));
  };
  const mostrarTeste = (b) => {
    const r = testar(b);
    if (r === null) { trocar(resultadoTeste, h('p', { class: 'ajuda' }, 'Carregue uma edição na aba para testar.')); return; }
    trocar(resultadoTeste, h('p', {}, h('strong', {}, `${r.length} ocorrência(s)`), ` para "${b.rotulo || b.termo}"`),
      r.slice(0, 5).map((x) => h('blockquote', {}, h('small', {}, `p. ${x.p} — `), x.trecho.slice(0, 260))));
  };
  const termo = input('', (s) => { nova.termo = s; }, { placeholder: 'Ex.: ICMS ECOLÓGICO, nome de empresa, CNPJ, nº de processo…' });
  const rotulo = input('', (s) => { nova.rotulo = s; }, { placeholder: 'Opcional — como aparece no resultado' });
  const form = h('div', { class: 'nova-busca' },
    campo('O que procurar', termo),
    campo('Nome', rotulo),
    campo('Como procurar', seletor(nova.modo, MODOS, (s) => { nova.modo = s; })),
    campo('Importância', seletor(nova.alerta, ALERTAS, (s) => { nova.alerta = s; })),
    sec.categoria ? campo('O que fazer quando achar', seletor(nova.categoria, [{ valor: 'personalizada', rotulo: 'Só listar para eu conferir' }, { valor: 'carteira', rotulo: 'Tratar como da carteira (vira entrada do relatório)' }], (s) => { nova.categoria = s; })) : null,
    h('div', { class: 'linha-botoes' },
      testar ? botao('Testar na edição carregada', () => { if (nova.termo.trim()) mostrarTeste({ ...nova }); }, { classe: 'btn-sec' }) : null,
      botao('Adicionar busca', () => {
        if (!nova.termo.trim()) { toast('Escreva o que procurar.', 'erro'); return; }
        if (nova.modo === 'regex') { try { new RegExp(nova.termo); } catch { toast('Expressão regular inválida.', 'erro'); return; } }
        cfg.buscas.push({ ...nova, termo: nova.termo.trim(), rotulo: nova.rotulo.trim() || nova.termo.trim() });
        nova.termo = ''; nova.rotulo = ''; termo.value = ''; rotulo.value = '';
        mudou(); desenharLista(); toast('Busca adicionada. Vale para as próximas análises desta aba.');
      }, { classe: 'btn-pri', icone: '+' })),
    resultadoTeste);
  desenharLista();
  return h('div', { class: 'cfg-buscas' },
    h('h3', {}, 'Acrescentar uma busca nova'),
    h('p', { class: 'ajuda' }, 'Tudo que você acrescentar aqui passa a ser procurado nesta aba, em toda edição, junto com as buscas da rotina.'),
    form, h('h3', {}, 'Suas buscas'), listaEl);
}

/* --------------------------------------------------------------- tela */

/**
 * Monta o configurador de uma aba.
 * @param {string} aba
 * @param {object} cfg   objeto de configuração (editado no lugar)
 * @param {{onSalvar:(cfg)=>Promise<boolean>, onRestaurar:()=>Promise<void>, testar?:(busca)=>Array|null}} op
 */
export function montarConfigurador(aba, cfg, op) {
  const estado = h('span', { class: 'estado-salvo' }, 'Tudo salvo');
  const salvarJa = debounce(async () => {
    estado.textContent = 'Salvando…';
    const ok = await op.onSalvar(cfg);
    estado.textContent = ok ? 'Tudo salvo' : 'Erro ao salvar';
  }, 500);
  const mudou = () => { estado.textContent = 'Alterado…'; salvarJa(); };
  const secoes = ESQUEMAS[aba].map((sec) => {
    if (sec.sec === 'buscas') return secaoBuscas(cfg, sec, mudou, op);
    if (sec.sec === 'tabela') return secaoTabela(cfg, sec, mudou);
    if (sec.sec === 'listaSimples') return secaoListaSimples(cfg, sec, mudou);
    return secaoObjeto(cfg, sec, mudou);
  });
  const arquivoImport = h('input', { type: 'file', accept: '.json,application/json', class: 'oculto' });
  arquivoImport.addEventListener('change', async () => {
    const f = arquivoImport.files[0];
    if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      const dados = j && j.aba === aba && j.config ? j.config : j;
      if (!dados || typeof dados !== 'object') throw new Error();
      for (const k of Object.keys(cfg)) delete cfg[k];
      Object.assign(cfg, dados);
      await op.onSalvar(cfg);
      toast('Configuração importada.');
      op.onRecarregar?.();
    } catch { toast('Arquivo inválido.', 'erro'); }
  });
  return card('Configurar buscas', {
    extra: estado,
  },
  secoes,
  h('div', { class: 'linha-botoes rodape-cfg' },
    botao('Exportar', () => baixarArquivo(`diarios-config-${aba}.json`, JSON.stringify({ aba, config: cfg }, null, 2), 'application/json'), { classe: 'btn-sec' }),
    botao('Importar', () => arquivoImport.click(), { classe: 'btn-sec' }),
    botao('Restaurar padrão', async () => { if (confirmar('Voltar esta aba para a configuração padrão? Suas buscas e alterações desta aba serão perdidas.')) { await op.onRestaurar(); } }, { classe: 'btn-perigo' }),
    arquivoImport));
}
