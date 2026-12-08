/* =============================================================================
 * ia.js — análise com IA (opcional) via API da Anthropic
 *
 * Desligada por padrão. Só funciona com uma chave de API colada em Ajustes,
 * que fica guardada apenas neste aparelho. Usada para:
 *   - redigir Natureza / Responsável / Situação / OBS. de uma entrada do
 *     Relatório Diário TCE/MA a partir do texto integral do bloco,
 *     seguindo as regras de redação do escritório;
 *   - responder perguntas livres sobre a edição carregada.
 *
 * Modelo padrão: claude-opus-5-5, com fallback automático do servidor
 * (fallbacks: "default") caso o pedido seja recusado pelo modelo principal.
 * ========================================================================== */

import { Anthropic } from '../../vendor/anthropic-sdk.mjs';

export const MODELOS = [
  { id: 'claude-opus-5-5', rotulo: 'Claude Opus 5.5 (padrão)' },
  { id: 'claude-sonnet-5-5', rotulo: 'Claude Sonnet 5.5 (mais rápido e barato)' },
  { id: 'claude-haiku-5-5', rotulo: 'Claude Haiku 5.5 (o mais barato)' },
];
export const ESFORCOS = ['low', 'medium', 'high', 'xhigh', 'max'];

const BETA_FALLBACK = 'server-side-fallback-2026-07-01';

function cliente(chave) {
  if (!chave) throw new Error('Cole a sua chave da API da Anthropic em Ajustes para usar a IA.');
  return new Anthropic({ apiKey: chave, dangerouslyAllowBrowser: true, maxRetries: 2 });
}

export function mensagemDeErro(e) {
  if (e instanceof Anthropic.AuthenticationError) return 'Chave da API inválida. Confira em Ajustes.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'A chave não tem permissão para este modelo.';
  if (e instanceof Anthropic.RateLimitError) return 'Limite de uso da API atingido. Tente de novo em instantes.';
  if (e instanceof Anthropic.BadRequestError) return `Pedido recusado pela API: ${e.message}`;
  if (e instanceof Anthropic.APIConnectionError) return 'Sem conexão com a API da Anthropic.';
  if (e instanceof Anthropic.APIError) return `Erro da API (${e.status ?? '?'}): ${e.message}`;
  return e?.message || String(e);
}

/**
 * Chamada em streaming. onTexto(parcial) recebe o texto acumulado.
 * @returns {Promise<string>} texto final
 */
export async function perguntar({ chave, modelo = 'claude-opus-5-5', esforco = 'medium', sistema, mensagem, formato, onTexto, sinal }) {
  const c = cliente(chave);
  const params = {
    model: modelo,
    max_tokens: 64000,
    betas: [BETA_FALLBACK],
    fallbacks: 'default',
    output_config: { effort: esforco, ...(formato ? { format: formato } : {}) },
    system: sistema,
    messages: [{ role: 'user', content: mensagem }],
  };
  const stream = c.beta.messages.stream(params, sinal ? { signal: sinal } : undefined);
  let acumulado = '';
  stream.on('text', (delta) => { acumulado += delta; onTexto?.(acumulado); });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('A IA não atendeu a este pedido (recusa). Edite o texto manualmente.');
  if (msg.stop_reason === 'max_tokens') throw new Error('A resposta da IA foi cortada por tamanho. Tente um trecho menor.');
  return msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}

/* --------------------------------------------------------------- TCE/MA */

export const REGRAS_REDACAO_TCEMA = `Você redige entradas do RELATÓRIO DIÁRIO – TCE/MA do escritório Adriana Matos Advocacia, a partir do texto publicado no Diário Oficial Eletrônico do TCE/MA. O relatório é lido pelo gestor, não pelo Tribunal.

Fidelidade é inegociável: número de processo, número do decisório, valor, percentual, prazo, artigo de lei e nome de pessoa saem exatamente como na publicação. Nunca arredonde valor nem suavize resultado. Se a publicação diz "irregular", não escreva "com falhas". Nunca invente prazo: decisão de mero apensamento ou conhecimento não fixa prazo.

Clareza: uma ideia por frase; comece pelo que aconteceu, depois o porquê; nunca abra com "Considerando que"; cite só o fundamento que muda a consequência prática; corte "no uso das atribuições", "nos termos do relatório e voto do Relator" (salvo divergência), lista de conselheiros, endereço do Tribunal e transcrição de artigo já identificado pelo número.

Campos:
- natureza: espécie processual + objeto resumido (ex.: "Representação — irregularidade no Portal da Transparência — Ministério Público do Estado do Maranhão").
- responsavel: nome, cargo entre parênteses e exercício; vários responsáveis separados por vírgula; marque "Prefeito atual" ou "ex-Prefeito" conforme a carteira informada.
- situacao: começa pelo tipo e número do decisório em caixa alta (ex.: "ACÓRDÃO PL-TCE Nº 173/2026:"), depois o resultado, o fundamento, o parecer do MPC e o desfecho. Use **negrito** (dois asteriscos) só no resultado. Termine com "Sem prazo." quando não houver prazo. Até ~6 linhas.
- obs: só quando houver multa, prazo, alerta ou ressalva que o gestor precise saber — o que muda para ele e o que fazer, sem repetir a Situação, até ~4 linhas, sem o prefixo "OBS.:". Entrada favorável e sem pendência (aprovação pura, arquivamento, prescrição) fica com obs vazia.
- jurisprudencia: a tese que serve de precedente para a defesa, em uma frase, e o número do decisório; vazio se não houver tese útil.

Teste final: o gestor entende, numa leitura só, o que aconteceu, o que muda para ele e o que precisa fazer?`;

const ESQUEMA_ENTRADA = {
  type: 'json_schema',
  schema: {
    type: 'object',
    properties: {
      natureza: { type: 'string' },
      responsavel: { type: 'string' },
      situacao: { type: 'string' },
      obs: { type: 'string' },
      jurisprudencia_tese: { type: 'string' },
      jurisprudencia_decisorio: { type: 'string' },
    },
    required: ['natureza', 'responsavel', 'situacao', 'obs', 'jurisprudencia_tese', 'jurisprudencia_decisorio'],
    additionalProperties: false,
  },
};

/** Redige uma entrada do relatório a partir do bloco publicado. */
export async function redigirEntradaTcema({ chave, modelo, esforco, entrada, carteira, onTexto }) {
  const mensagem = [
    `Título da entrada: ${entrada.titulo}`,
    `Processo nº: ${entrada.processo}`,
    entrada.anotacoes?.length ? `Situação na carteira do escritório: ${entrada.anotacoes.join('; ')}` : 'Responsável indicado não consta da carteira do escritório.',
    carteira ? `Observação interna: ${carteira}` : '',
    '',
    'Texto integral publicado no diário:',
    '<<<',
    entrada.textoBloco || entrada.situacaoOriginal || '',
    '>>>',
  ].filter((x) => x !== '').join('\n');
  const txt = await perguntar({ chave, modelo, esforco, sistema: REGRAS_REDACAO_TCEMA, mensagem, formato: ESQUEMA_ENTRADA, onTexto });
  try { return JSON.parse(txt); } catch { throw new Error('A IA devolveu um formato inesperado. Tente de novo.'); }
}

/** Pergunta livre sobre a edição carregada. */
export async function perguntarSobreDiario({ chave, modelo, esforco, nomeDiario, texto, pergunta, onTexto }) {
  const sistema = `Você ajuda um escritório de advocacia a ler o ${nomeDiario}. Responda em português, com base apenas no texto da edição fornecida. Cite a página ("p. N") de cada informação. Se a resposta não estiver na edição, diga isso claramente. Transcreva números, nomes e valores exatamente como publicados.`;
  const paginas = String(texto).split('\f').map((p, i) => `--- p. ${i + 1} ---\n${p}`).join('\n');
  return perguntar({ chave, modelo, esforco, sistema, mensagem: `Edição:\n${paginas}\n\nPergunta: ${pergunta}`, onTexto });
}
