/* =============================================================================
 * nucleo.mjs — o mesmo motor da tela, rodando em Node (Termux)
 *
 * Usa exatamente os módulos da extensão (js/…): leitura do PDF, identificação
 * do diário, analisadores, e-mail e .docx. A configuração é a mesma que a tela
 * do Termux grava: ~/.diarios/config.json.
 * ========================================================================== */

import './preparar-node.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PADROES } from '../js/config/defaults.js';
import { mesclarConfig } from '../js/core/storage.js';
import { extrairPaginasPdf } from '../js/core/pdf.js';
import { montarDocumento, documentoDeTexto } from '../js/core/texto.js';
import { hoje, formatar, lerData } from '../js/core/datas.js';
import { montarEml } from '../js/core/email.js';
import { identificarDiario, TIPOS } from '../js/diarios/identificar.js';
import { analisarTcema, nomeArquivoRelatorio } from '../js/diarios/tcema.js';
import { analisarDou, descreverMencoes } from '../js/diarios/dou.js';
import { analisarDoema } from '../js/diarios/doema.js';
import { analisarDomslz } from '../js/diarios/domslz.js';
import { gerarRelatorioDiario, ARQUIVOS_IMAGENS } from '../js/core/docx-tcema.js';
import { montarProvas, nomeGrifado } from '../js/core/grifos.js';
import { gerarPdfGrifado } from '../js/core/pdf-grifado.js';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIARIOS = ['tcema', 'dou', 'doema', 'domslz'];
export { TIPOS };

/* ------------------------------------------------------------- pastas */

export function pastaDownloads() {
  const cands = [process.env.DIARIOS_DOWNLOADS, path.join(os.homedir(), 'storage', 'downloads'), path.join(os.homedir(), 'Downloads'), '/sdcard/Download'];
  for (const c of cands) if (c && existeDir(c)) return path.resolve(c);
  return os.homedir();
}

export function pastaSaida() {
  const p = process.env.DIARIOS_SAIDA || path.join(pastaDownloads(), 'Diarios');
  fs.mkdirSync(p, { recursive: true });
  return path.resolve(p);
}

/** Cópia privada do que a tela gera: o navegador baixa daqui para a pasta Download. */
export function pastaGerados() {
  const p = path.join(path.dirname(arquivoConfig()), 'gerados');
  fs.mkdirSync(p, { recursive: true });
  return p;
}

/** Apaga cópias com mais de N dias (o arquivo de verdade ficou em Download). */
export function limparGerados(dias = 15) {
  const limite = Date.now() - dias * 86400000;
  let nomes = [];
  try { nomes = fs.readdirSync(pastaGerados()); } catch { return; }
  for (const n of nomes) {
    const c = path.join(pastaGerados(), n);
    try { if (fs.statSync(c).mtimeMs < limite) fs.rmSync(c, { recursive: true, force: true }); } catch { /* ignora */ }
  }
}

export function arquivoConfig() {
  const dir = process.env.DIARIOS_CONFIG_DIR || path.join(os.homedir(), '.diarios');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'config.json');
}

function existeDir(p) { try { return fs.statSync(p).isDirectory(); } catch { return false; } }

/* -------------------------------------------------------- configuração */

export function lerTudo() {
  try { return JSON.parse(fs.readFileSync(arquivoConfig(), 'utf8')); } catch { return {}; }
}

export function gravarChave(chave, valor) {
  const tudo = lerTudo();
  if (valor === null || valor === undefined) delete tudo[chave]; else tudo[chave] = valor;
  const arq = arquivoConfig();
  const tmp = `${arq}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(tudo, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, arq);
}

export function configDe(aba) {
  return mesclarConfig(PADROES[aba], lerTudo()[`cfg.${aba}`]);
}

/* ------------------------------------------------------------ leitura */

export async function lerDocumento(caminhos, { modo, onProgress } = {}) {
  const lista = Array.isArray(caminhos) ? caminhos : [caminhos];
  const paginas = [];
  const modoPdf = modo || configDe('global').pdf?.modo || 'colunas';
  for (const c of lista) {
    if (/\.pdf$/i.test(c)) paginas.push(...await extrairPaginasPdf(new Uint8Array(fs.readFileSync(c)), { modo: modoPdf, onProgress }));
    else { const t = fs.readFileSync(c, 'utf8').replace(/\r\n?/g, '\n'); paginas.push(...(t.includes('\f') ? t.split('\f') : [t])); }
  }
  const doc = montarDocumento(paginas, { nome: lista.map((c) => path.basename(c)).join(' + ') });
  if (!doc.texto.replace(/\s+/g, '').length) throw new Error('O arquivo não tem texto (PDF digitalizado?). Passe por OCR antes.');
  return doc;
}

/* ------------------------------------------------------------ análise */

const ANALISADORES = { tcema: analisarTcema, dou: analisarDou, doema: analisarDoema, domslz: analisarDomslz };

/**
 * Analisa um ou mais arquivos do mesmo diário.
 * @param {string|string[]} caminhos
 * @param {{tipo?:string, data?:string, situacao?:string, dataAcesso?:string, onProgress?:Function}} op
 */
export async function analisarArquivos(caminhos, op = {}) {
  const situacao = op.situacao || 'publicado';
  const doc = situacao === 'naoPublicado' ? documentoDeTexto('') : await lerDocumento(caminhos, op);
  const nome = (Array.isArray(caminhos) ? caminhos[0] : caminhos) || '';
  const ident = situacao === 'naoPublicado' ? { tipo: op.tipo, confianca: 'alta', motivos: [] } : identificarDiario(doc, path.basename(nome));
  const tipo = op.tipo || ident.tipo;
  if (!tipo) throw new Error('Não reconheci qual diário é este arquivo. Diga com --tipo tcema|dou|doema|domslz.');
  return { ...analisarDoc(doc, tipo, op), ident, caminhos: Array.isArray(caminhos) ? caminhos : [caminhos] };
}

/** Roda o analisador do diário escolhido sobre um documento já lido. */
export function analisarDoc(doc, tipo, op = {}) {
  const situacao = op.situacao || 'publicado';
  const data = op.data ? lerData(op.data) : (situacao === 'naoPublicado' ? hoje() : null);
  if (op.data && !data) throw new Error(`Data inválida: ${op.data} (use DD.MM.AAAA ou DD/MM/AAAA).`);
  const cfg = configDe(tipo);
  const fmt = tipo === 'dou' ? 'DD/MM/AAAA' : 'DD.MM.AAAA';
  const acesso = op.dataAcesso ? formatar(lerData(op.dataAcesso), fmt) : '';
  const r = ANALISADORES[tipo](doc, cfg, { data, situacao, dataAcesso: acesso, hoje: hoje() });
  return { tipo, doc, cfg, resultado: r, email: r.email };
}

/**
 * Lê vários arquivos, reconhece cada um e analisa por diário
 * (arquivos do mesmo diário viram uma edição só, como as seções do DOU).
 * @returns {{analises:Array, naoReconhecidos:Array<{caminho, motivo}>}}
 */
export async function analisarLote(caminhos, op = {}) {
  const grupos = new Map();
  const naoReconhecidos = [];
  for (const c of caminhos) {
    try {
      const doc = await lerDocumento([c], op);
      const ident = identificarDiario(doc, path.basename(c));
      const tipo = op.tipo || (ident.confianca !== 'baixa' ? ident.tipo : null);
      if (!tipo) { naoReconhecidos.push({ caminho: c, motivo: ident.tipo ? `parece ${TIPOS[ident.tipo].rotulo}, sem certeza` : 'cabeçalho não reconhecido' }); continue; }
      if (!grupos.has(tipo)) grupos.set(tipo, { caminhos: [], paginas: [], ident });
      const g = grupos.get(tipo);
      g.caminhos.push(c); g.paginas.push(...doc.paginas);
    } catch (e) { naoReconhecidos.push({ caminho: c, motivo: e.message }); }
  }
  const analises = [];
  for (const tipo of DIARIOS) {
    const g = grupos.get(tipo);
    if (!g) continue;
    const doc = montarDocumento(g.paginas, { nome: g.caminhos.map((c) => path.basename(c)).join(' + ') });
    analises.push({ ...analisarDoc(doc, tipo, op), ident: g.ident, caminhos: g.caminhos });
  }
  return { analises, naoReconhecidos };
}

/** Resumo curto do que importa, para a tela do terminal. */
export function resumo(tipo, r) {
  const L = [];
  if (r.situacao === 'naoPublicado') return ['Diário NÃO publicado — o corpo leva só o print da tela.'];
  if (tipo === 'tcema') {
    const ents = r.entradas.filter((e) => e.incluir);
    L.push(`${ents.length} publicação(ões) da carteira:`);
    for (const e of ents) L.push(`  • ${e.titulo} — Processo nº ${e.processo}${e.marcador ? '  ⚠ ' + e.marcador : ''}`);
    if (r.pauta) L.push(`Pauta da ${r.pauta.numero || '?'}ª Sessão ${r.pauta.tipo || ''} (${r.pauta.orgao || ''}): ${r.pauta.nossos.length} processo(s) da carteira${r.pauta.nossos.length ? ' → ' + r.pauta.nossos.map((x) => x.processo).join(', ') : ''}.`);
    if (r.foraDeBloco.length) L.push(`⚠ ${r.foraDeBloco.length} nome(s) da carteira fora de bloco de processo — conferir na tela.`);
  } else if (tipo === 'dou') {
    L.push(r.cliente.achados.length ? `⚠ MENÇÃO À CLIENTE: ${descreverMencoes(r).join('; ')}` : 'Sem menção à cliente.');
    L.push(`${r.pautas.length} pauta(s) de julgamento${r.pautas.length ? ': ' + r.pautas.map((p) => `${(p.orgao || '').replace('DELEGACIA DE JULGAMENTO DA RECEITA FEDERAL DO BRASIL', 'DRJ')}${p.turma ? ' ' + p.turma : ''} (${p.totalItens} itens)`).join('; ') : ''}.`);
  } else if (tipo === 'doema') {
    L.push(r.pautas.length ? `Pauta do TARF: ${r.pautas.map((p) => `nº ${p.numero} (${p.itens.length} processos)`).join(', ')}.` : 'Sem pauta do TARF.');
    const c = r.clientes.filter((x) => x.alertaImediato);
    L.push(c.length ? `⚠ CLIENTE: ${c.map((x) => x.nome + (x.naPauta ? ' (EM PAUTA)' : '')).join('; ')}` : 'Clientes não citadas.');
    if (r.atos.length) L.push(`${r.atos.length} ato(s) do Executivo para avaliar (marque na tela os que entram no "Destaco:").`);
  } else {
    L.push(r.pautas.length ? `Pauta do TARF: ${r.pautas.map((p) => `nº ${p.numero} (${p.itens.length} processos)`).join(', ')}.` : 'Sem pauta do TARF.');
    if (r.acordaos.length) L.push(`${r.acordaos.length} acórdão(s) do TARF.`);
    const c = r.clientes.filter((x) => x.naPauta);
    L.push(c.length ? `⚠ CLIENTE NA PAUTA: ${c.map((x) => x.nome).join('; ')}` : 'Nenhum cliente na pauta.');
  }
  return L;
}

/* ------------------------------------------------------------- saída */

export function nomeLivre(dir, nome) {
  const limpo = path.basename(String(nome)).replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'arquivo';
  let alvo = path.join(dir, limpo);
  const ext = path.extname(limpo);
  const base = limpo.slice(0, limpo.length - ext.length);
  for (let i = 2; fs.existsSync(alvo); i++) alvo = path.join(dir, `${base} (${i})${ext}`);
  return alvo;
}

export function carregarImagensNode() {
  const out = {};
  for (const [k, rel] of Object.entries(ARQUIVOS_IMAGENS)) {
    try { out[k] = new Uint8Array(fs.readFileSync(path.join(RAIZ, rel))); } catch { /* sem timbrado */ }
  }
  return out;
}

/**
 * Grava o que dá para gravar sem revisão humana:
 *   - Fanjas: PDF com o nome padrão + .eml (rascunho) com o PDF anexado
 *   - TCE/MA: rascunho do Relatório Diário .docx (Situação com o texto do diário — revisar!) + .eml
 */
export async function gravarSaidas(a, caminhos, dir = pastaSaida()) {
  const { tipo, resultado: r, email } = a;
  const out = [];
  const anexos = [];
  if (tipo === 'tcema') {
    const ents = r.entradas.filter((e) => e.incluir);
    const nome = nomeArquivoRelatorio(a.cfg, r.data || hoje());
    const bytes = await gerarRelatorioDiario({ data: formatar(r.data || hoje(), 'DD/MM/AAAA'), entradas: ents, jurisprudencias: [], escritorio: a.cfg.escritorio }, carregarImagensNode());
    const destino = nomeLivre(dir, nome.replace(/\.docx$/i, '_RASCUNHO.docx'));
    fs.writeFileSync(destino, bytes);
    out.push({ rotulo: 'Relatório (rascunho — revise a Situação na tela)', caminho: destino });
    anexos.push({ nome, mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', dados: bytes });
    // PDFs GRIFADO: um por publicação do relatório, como o escritório manda junto
    const pdfs = (Array.isArray(caminhos) ? caminhos : [caminhos]).filter((c) => /\.pdf$/i.test(c || ''));
    if (pdfs.length && a.doc) {
      try {
        const arquivos = pdfs.map((c) => new Uint8Array(fs.readFileSync(c)));
        const grupos = new Map();
        for (const pv of montarProvas('tcema', r, a.doc).filter((x) => x.estado === 'usado' && x.tipo === 'entrada')) {
          const n = nomeGrifado('tcema', pv, r.data);
          if (!grupos.has(n)) grupos.set(n, []);
          grupos.get(n).push(pv);
        }
        let k = 0;
        for (const [n, provas] of grupos) {
          const dados = await gerarPdfGrifado({ arquivos, doc: a.doc, provas });
          fs.writeFileSync(nomeLivre(dir, n), dados);
          anexos.push({ nome: n, mime: 'application/pdf', dados });
          k++;
        }
        if (k) out.push({ rotulo: `${k} PDF(s) GRIFADO (um por publicação)`, caminho: dir });
      } catch (e) {
        out.push({ rotulo: `PDF grifado não saiu: ${e.message}`, caminho: '' });
      }
    }
  } else if (r.situacao !== 'naoPublicado') {
    const pdfs = (Array.isArray(caminhos) ? caminhos : [caminhos]).filter((c) => /\.pdf$/i.test(c || ''));
    const base = (email.anexo || `${TIPOS[tipo].rotulo}.pdf`).replace(/\.pdf$/i, '');
    pdfs.forEach((c, i) => {
      const nome = pdfs.length > 1 ? `${base} - parte ${i + 1}.pdf` : `${base}.pdf`;
      const dados = new Uint8Array(fs.readFileSync(c));
      const destino = nomeLivre(dir, nome);
      fs.writeFileSync(destino, dados);
      out.push({ rotulo: 'PDF com o nome padrão', caminho: destino });
      anexos.push({ nome, mime: 'application/pdf', dados });
    });
  }
  const nomeEml = `${(tipo === 'tcema' ? email.assunto : (email.anexo || email.assunto)).replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.eml`;
  const eml = nomeLivre(dir, nomeEml);
  fs.writeFileSync(eml, montarEml({ ...email, anexos }));
  out.push({ rotulo: anexos.length ? 'E-mail (.eml com anexo)' : 'E-mail (.eml)', caminho: eml });
  return out;
}
