/* =============================================================================
 * identificar.js — descobre sozinho qual diário é o arquivo
 *
 * Cada diário tem "assinaturas" que só ele usa (cabeçalho, ISSN, órgão que
 * publica, site). Somamos pontos por assinatura — com peso maior quando ela
 * está nas primeiras linhas, onde fica o cabeçalho — e pelo nome do arquivo.
 * Vence quem tiver mais pontos, com folga sobre o segundo colocado.
 * ========================================================================== */

import { norm } from '../core/texto.js';

export const TIPOS = {
  tcema: { rotulo: 'TCE/MA', nome: 'Diário Oficial Eletrônico do TCE/MA', escritorio: 'Adriana Matos Advocacia' },
  dou: { rotulo: 'DOU', nome: 'Diário Oficial da União', escritorio: 'Fanjas Advogados' },
  doema: { rotulo: 'DOE MA', nome: 'Diário Oficial do Estado do Maranhão', escritorio: 'Fanjas Advogados' },
  domslz: { rotulo: 'DOM SLZ', nome: 'Diário Oficial do Município de São Luís', escritorio: 'Fanjas Advogados' },
};

// [regex sobre texto normalizado (maiúsculas, sem acento), pontos no cabeçalho, pontos no resto, descrição]
const ASSINATURAS = {
  tcema: [
    [/DIARIO OFICIAL ELETRONICO/, 30, 6, 'cabeçalho "Diário Oficial Eletrônico"'],
    [/TRIBUNAL DE CONTAS DO ESTADO DO MARANHAO/, 35, 4, 'Tribunal de Contas do Estado do Maranhão'],
    [/\bTCE\s*\/\s*MA\b/, 10, 2, 'sigla TCE/MA'],
    [/PROCESSO N\W{0,3}\s*\d{3,5}\/\d{4}\s*-?\s*TCE/, 10, 3, 'processos "nnnn/aaaa-TCE"'],
    [/(ACORDAO|DECISAO|PARECER PREVIO)\s+(PL|CS|1C|2C)\s*-\s*TCE/, 10, 3, 'Acórdão/Decisão PL-TCE'],
    [/RELATOR\W+CONSELHEIRO/, 4, 1, 'relator conselheiro'],
  ],
  dou: [
    [/DIARIO OFICIAL DA UNIAO/, 45, 8, 'cabeçalho "Diário Oficial da União"'],
    [/ISSN\s*1677\s*-?\s*7042/, 45, 8, 'ISSN 1677-7042 (DOU)'],
    [/IMPRENSA NACIONAL/, 15, 3, 'Imprensa Nacional'],
    [/IN\.GOV\.BR/, 10, 2, 'in.gov.br'],
    [/\bSECAO\s*[123]\b/, 8, 1, 'Seção 1/2/3'],
    [/RECEITA FEDERAL DO BRASIL|CONSELHO ADMINISTRATIVO DE RECURSOS FISCAIS/, 3, 2, 'Receita Federal / CARF'],
    [/MINISTERIO D[AOE]S? /, 3, 1, 'ministérios federais'],
  ],
  doema: [
    [/DIARIOOFICIAL\.MA\.GOV\.BR/, 30, 6, 'site diariooficial.ma.gov.br'],
    [/ANO\s+C[XLVI]+\s+N\W{0,3}\s*\d+\s+SAO LUIS/, 40, 6, 'cabeçalho "ANO CXX Nº … SÃO LUÍS" (DOE MA)'],
    [/EDICAO DE HOJE\W+\d+\s+PAGINAS/, 25, 4, '"EDIÇÃO DE HOJE: nn PÁGINAS"'],
    [/GOVERNADOR DO ESTADO DO MARANHAO/, 20, 4, 'Governador do Estado do Maranhão'],
    [/\bPODER EXECUTIVO\b/, 12, 2, 'Poder Executivo'],
    [/SECRETARIA DE ESTADO DA FAZENDA|\bSEFAZ\b/, 8, 3, 'SEFAZ'],
    [/GABIN\b/, 3, 2, 'Portaria GABIN'],
    [/ESTADO DO MARANHAO/, 6, 1, 'Estado do Maranhão'],
  ],
  domslz: [
    [/DIARIO OFICIAL DO MUNICIPIO/, 35, 6, 'cabeçalho "Diário Oficial do Município"'],
    [/ISSN\s*2764\s*-?\s*8958/, 45, 8, 'ISSN 2764-8958 (DOM SLZ)'],
    [/SAO LUIS\s*\/\s*MA\s*\*/, 30, 5, 'cabeçalho "SÃO LUÍS/MA * …"'],
    [/ANO\s+X[XLVI]+\s*\*\s*N\.?\W{0,2}\s*\d+/, 25, 4, '"ANO XLVI * N.º" (DOM SLZ)'],
    [/DIARIOOFICIAL\.SAOLUIS/, 30, 6, 'site diariooficial.saoluis'],
    [/PREFEITURA (MUNICIPAL )?DE SAO LUIS|PREFEITO DE SAO LUIS|MUNICIPIO DE SAO LUIS/, 15, 3, 'Prefeitura/Município de São Luís'],
    [/\bSEMFAZ\b|SECRETARIA MUNICIPAL DE FAZENDA/, 10, 3, 'SEMFAZ'],
    [/SECRETARIA MUNICIPAL/, 4, 1, 'secretarias municipais'],
  ],
};

const NOME_ARQUIVO = [
  ['tcema', /\bTCE\b|TCE[ _-]?MA|TRIBUNAL DE CONTAS/, 35],
  ['dou', /\bDOU\b|DIARIO OFICIAL DA UNIAO/, 35],
  ['domslz', /\bDOM\b|\bSLZ\b|DOM[ _-]?SLZ|SAO ?LUIS|SAOLUIS/, 30],
  ['doema', /\bDOE\b|DOEMA|DOE[ _-]?MA\b/, 25],
];

const LINHAS_CABECALHO = 60;
const LIMITE_CORPO = 25; // ocorrências contadas no resto do texto, por assinatura

/**
 * @param {{linhas?:Array, texto?:string, paginas?:string[]}} doc  documento (montarDocumento) — ou só {texto}
 * @param {string} [nomeArquivo]
 * @returns {{tipo:string|null, confianca:'alta'|'media'|'baixa', pontos:Object, motivos:string[], ranking:Array}}
 */
export function identificarDiario(doc, nomeArquivo = '') {
  const linhas = doc?.linhas ? doc.linhas.map((l) => l.norm) : norm(doc?.texto || '').split('\n');
  const cab = linhas.slice(0, LINHAS_CABECALHO).join('\n');
  const resto = linhas.slice(LINHAS_CABECALHO).join('\n');
  const pontos = {};
  const motivos = {};
  for (const [tipo, assin] of Object.entries(ASSINATURAS)) {
    pontos[tipo] = 0; motivos[tipo] = [];
    for (const [re, noCab, noResto, desc] of assin) {
      const g = new RegExp(re.source, 'g');
      const emCab = re.test(cab);
      const qtd = Math.min(LIMITE_CORPO, (resto.match(g) || []).length);
      const p = (emCab ? noCab : 0) + Math.round(noResto * Math.sqrt(qtd));
      if (p > 0) { pontos[tipo] += p; motivos[tipo].push(emCab ? `${desc} no cabeçalho` : `${desc} (${qtd}×)`); }
    }
  }
  const nome = norm(String(nomeArquivo || '').replace(/[_.]+/g, ' '));
  if (nome) {
    for (const [tipo, re, p] of NOME_ARQUIVO) {
      if (re.test(nome)) {
        // "DOE" sozinho também é usado para o diário do TCE: só conta para o DOE MA se não houver TCE no nome
        if (tipo === 'doema' && /\bTCE\b/.test(nome)) continue;
        pontos[tipo] += p; motivos[tipo].push('nome do arquivo');
      }
    }
  }
  const ranking = Object.entries(pontos).sort((a, b) => b[1] - a[1]);
  const [[melhor, p1], [, p2]] = ranking;
  let confianca = 'baixa';
  if (p1 >= 45 && p1 >= p2 * 1.8) confianca = 'alta';
  else if (p1 >= 25 && p1 >= p2 * 1.3) confianca = 'media';
  return {
    tipo: p1 >= 15 ? melhor : null,
    confianca,
    pontos,
    motivos: motivos[melhor] || [],
    ranking: ranking.map(([t, p]) => ({ tipo: t, pontos: p, rotulo: TIPOS[t].rotulo })),
  };
}

export function rotuloTipo(tipo) { return TIPOS[tipo]?.rotulo || '?'; }
