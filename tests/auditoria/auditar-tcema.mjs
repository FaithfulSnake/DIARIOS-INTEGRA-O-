#!/usr/bin/env node
/* =============================================================================
 * Auditoria do TCE/MA com edições reais (os diários NÃO ficam no repositório).
 *
 *   node tests/auditoria/auditar-tcema.mjs <pasta-com-PDFs> [--verdade gabarito.json] [--saida pasta] [--so 3060]
 *
 * Para cada edição: lê o PDF, reconhece o diário, analisa, monta as provas da
 * conferência, confere se cada linha do texto casa com a sua caixa no PDF, se cada
 * item usado tem grifo e colchete na página e gera os PDFs GRIFADO (um por publicação,
 * como o escritório manda). Com --verdade, compara com o que foi de fato relatado:
 *   { "3060": ["1062/2024", "PORTARIA TCE/MA Nº 100"], ... }  (número da edição → processos/atos)
 * Sai com código 1 se algo quebrar (leitura, grifo, PDF) — não por divergência de conteúdo.
 * ========================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../../termux/preparar-node.mjs';
import { lerDocumento, analisarDoc } from '../../termux/nucleo.mjs';
import { identificarDiario } from '../../js/diarios/identificar.js';
import { achatar } from '../../js/core/texto.js';
import { caixasPdf } from '../../js/core/pdf.js';
import { montarProvas, marcasDaProva, casarCaixas, geometriaNaPagina, paginasDaProva, nomeGrifado } from '../../js/core/grifos.js';
import { gerarPdfGrifado } from '../../js/core/pdf-grifado.js';

const args = process.argv.slice(2);
const opt = (n) => { const k = args.indexOf(n); return k >= 0 ? args[k + 1] : null; };
const pasta = args.find((a, k) => !a.startsWith('--') && !['--verdade', '--saida', '--so'].includes(args[k - 1]));
if (!pasta) { console.error('Uso: node tests/auditoria/auditar-tcema.mjs <pasta-com-PDFs> [--verdade gabarito.json] [--saida pasta] [--so 3060]'); process.exit(2); }
const verdade = opt('--verdade') ? JSON.parse(fs.readFileSync(opt('--verdade'), 'utf8')) : null;
const saida = opt('--saida');
if (saida) fs.mkdirSync(saida, { recursive: true });
const so = opt('--so');

const arqs = fs.readdirSync(pasta).filter((f) => /\.pdf$/i.test(f) && (!so || f.startsWith(so))).sort();
const tot = { edicoes: 0, paginas: 0, linhas: 0, casadas: 0, provas: 0, usadas: 0, semGrifo: 0, semColchete: 0, pdfs: 0, falhas: 0, esperados: 0, achados: 0, ms: 0 };
const problemas = [];

for (const f of arqs) {
  const t0 = Date.now();
  const arq = path.join(pasta, f);
  const ed = f.replace(/\.pdf$/i, '');
  try {
    const bytes = new Uint8Array(fs.readFileSync(arq));
    const doc = await lerDocumento(arq);
    const ident = identificarDiario(doc, f);
    const r = analisarDoc(doc, 'tcema', {}).resultado;
    const provas = montarProvas('tcema', r, doc);
    const usadas = provas.filter((p) => p.estado === 'usado');

    // 1) cada linha do texto tem a sua caixa no PDF
    const caixas = await caixasPdf(bytes);
    let casadas = 0;
    let linhas = 0;
    const mapas = caixas.map((c, k) => casarCaixas(doc, k + 1, c));
    for (let p = 1; p <= caixas.length; p++) {
      const n = doc.linhas.filter((l) => l.p === p && l.texto.trim()).length;
      linhas += n;
      casadas += mapas[p - 1].size;
      if (mapas[p - 1].size < n) problemas.push(`${f} p.${p}: ${n - mapas[p - 1].size} linha(s) sem caixa no PDF`);
    }

    // 2) cada item usado tem grifo e colchete em todas as suas páginas
    let semGrifo = 0;
    let semColchete = 0;
    for (const pv of usadas) {
      const marcas = marcasDaProva(doc, pv);
      if (!marcas.length) { semGrifo++; problemas.push(`${f}: "${pv.rotulo}" sem grifo`); }
      for (const p of paginasDaProva(doc, pv)) {
        const g = geometriaNaPagina(doc, pv, marcas, p, (i) => mapas[p - 1].get(i));
        if (!g.blocos.length) { semColchete++; problemas.push(`${f} p.${p}: "${pv.rotulo}" sem colchete`); }
      }
    }

    // 3) PDFs GRIFADO: um por publicação do relatório (nome no padrão do escritório) e o "todos"
    const grupos = new Map();
    for (const pv of usadas.filter((p) => p.tipo === 'entrada' || p.tipo === 'pauta')) {
      const nome = nomeGrifado('tcema', pv, r.data);
      if (!grupos.has(nome)) grupos.set(nome, []);
      grupos.get(nome).push(pv);
    }
    let pdfs = 0;
    for (const [nome, pvs] of grupos) {
      const out = await gerarPdfGrifado({ arquivos: [bytes], doc, provas: pvs });
      if (String.fromCharCode(...out.slice(0, 5)) !== '%PDF-') throw new Error(`${nome} não é PDF`);
      if (saida) fs.writeFileSync(path.join(saida, `${ed}__${nome}`), out);
      pdfs++;
    }

    // 4) gabarito: o que o escritório relatou nessa edição está nas entradas?
    let esperados = 0;
    let achados = 0;
    const faltam = [];
    if (verdade && verdade[ed]) {
      const textoEntradas = achatar(r.entradas.map((e) => [e.processo, e.decisorio, e.titulo, e.natureza, e.tipoPublicacao].join(' ')).join(' | '));
      for (const alvo of verdade[ed]) {
        esperados++;
        if (textoEntradas.includes(achatar(alvo))) achados++; else faltam.push(alvo);
      }
    }

    const ms = Date.now() - t0;
    Object.assign(tot, {
      edicoes: tot.edicoes + 1, paginas: tot.paginas + doc.paginas.length, linhas: tot.linhas + linhas, casadas: tot.casadas + casadas,
      provas: tot.provas + provas.length, usadas: tot.usadas + usadas.length, semGrifo: tot.semGrifo + semGrifo, semColchete: tot.semColchete + semColchete,
      pdfs: tot.pdfs + pdfs, esperados: tot.esperados + esperados, achados: tot.achados + achados, ms: tot.ms + ms,
    });
    const gab = verdade?.[ed] ? ` | gabarito ${achados}/${esperados}${faltam.length ? ` (faltou: ${faltam.join('; ')})` : ''}` : '';
    console.log(`${f.padEnd(10)} ${String(doc.paginas.length).padStart(3)}p ${ident.tipo}/${ident.confianca} | ${r.publicacoes.length} publ. | ${r.entradas.length} entradas | ${usadas.length} usadas | caixas ${casadas}/${linhas} | ${pdfs} PDF(s) | ${ms} ms${gab}`);
  } catch (e) {
    tot.falhas++;
    problemas.push(`${f}: FALHOU — ${e.message}`);
    console.log(`${f.padEnd(10)} FALHOU: ${e.message}`);
  }
}

console.log('\n================ resumo ================');
console.log(`edições: ${tot.edicoes} (${tot.paginas} páginas) em ${(tot.ms / 1000).toFixed(1)} s`);
console.log(`linhas com caixa no PDF: ${tot.casadas}/${tot.linhas} (${tot.linhas ? ((100 * tot.casadas) / tot.linhas).toFixed(2) : 0}%)`);
console.log(`provas: ${tot.provas} (${tot.usadas} usadas) · sem grifo: ${tot.semGrifo} · sem colchete: ${tot.semColchete}`);
console.log(`PDFs GRIFADO gerados: ${tot.pdfs}${saida ? ` em ${saida}` : ''}`);
if (verdade) console.log(`gabarito: ${tot.achados}/${tot.esperados} itens relatados pelo escritório estão nas entradas`);
if (problemas.length) console.log(`\nproblemas (${problemas.length}):\n  ${problemas.slice(0, 40).join('\n  ')}`);
const quebrou = tot.falhas || tot.semColchete || tot.casadas < tot.linhas;
process.exit(quebrou ? 1 : 0);

export const _arquivo = fileURLToPath(import.meta.url);
