/* PDF diagramado em duas colunas (nomes quebrados no fim da linha, arquivo com
 * nome neutro): tem que ser reconhecido só pelo conteúdo e dar o mesmo
 * resultado que o texto limpo. Os PDFs são gerados por fixtures/pdf/gerar_pdfs.py. */
import '../termux/preparar-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extrairPaginasPdf } from '../js/core/pdf.js';
import { montarDocumento, documentoDeTexto, buscarLinhas } from '../js/core/texto.js';
import { identificarDiario } from '../js/diarios/identificar.js';
import { PADROES } from '../js/config/defaults.js';
import { analisarTcema } from '../js/diarios/tcema.js';
import { analisarDou } from '../js/diarios/dou.js';
import { analisarDoema } from '../js/diarios/doema.js';
import { analisarDomslz } from '../js/diarios/domslz.js';

const url = (n) => new URL(`./fixtures/${n}`, import.meta.url);
const lerPdf = async (n) => montarDocumento(await extrairPaginasPdf(new Uint8Array(fs.readFileSync(url(`pdf/${n}`)))), { nome: n });
const lerTxt = (n) => documentoDeTexto(fs.readFileSync(url(`${n}.txt`), 'utf8'));

const CASOS = [['edicao-a.pdf', 'doema'], ['edicao-b.pdf', 'dou'], ['edicao-c.pdf', 'domslz'], ['edicao-d.pdf', 'tcema']];

test('identifica cada diário pelo conteúdo do PDF (nome do arquivo neutro)', async () => {
  for (const [arq, tipo] of CASOS) {
    const id = identificarDiario(await lerPdf(arq), arq);
    assert.equal(id.tipo, tipo, `${arq} deveria ser ${tipo}`);
    assert.equal(id.confianca, 'alta');
  }
});

test('identifica pelos textos limpos e pelo nome do arquivo', () => {
  for (const t of ['tcema', 'dou', 'doema', 'domslz']) assert.equal(identificarDiario(lerTxt(t)).tipo, t);
  assert.equal(identificarDiario({ texto: '' }, '2026.09.01 DOU.pdf').tipo, 'dou');
  assert.equal(identificarDiario({ texto: '' }, 'DOE TCE 3060.pdf').tipo, 'tcema', '"DOE" com TCE é o diário do Tribunal');
  assert.equal(identificarDiario({ texto: '' }, '2026.09.01 DOE MA.pdf').tipo, 'doema');
  assert.equal(identificarDiario({ texto: '' }, 'DOM SLZ.pdf').tipo, 'domslz');
  assert.equal(identificarDiario({ texto: 'qualquer coisa' }, 'x.pdf').tipo, null);
});

test('busca literal atravessa a quebra de linha da coluna', () => {
  const doc = documentoDeTexto('Entidade: Prefeitura Municipal de São Francisco do\nBrejão\nResponsável: Fulana de Bre-\njão Silva');
  assert.equal(buscarLinhas(doc, 'São Francisco do Brejão').length, 1);
  assert.equal(buscarLinhas(doc, 'Fulana de Brejão').length, 1, 'palavra hifenizada no fim da linha');
  assert.deepEqual(buscarLinhas(doc, 'Brejão').map((h) => h.i), [1, 2], 'acerto inteiro na linha 2 e hifenizado na 3, sem duplicar');
});

test('PDF em colunas dá o mesmo resultado que o texto', async () => {
  const t1 = analisarTcema(lerTxt('tcema'), PADROES.tcema);
  const t2 = analisarTcema(await lerPdf('edicao-d.pdf'), PADROES.tcema);
  assert.deepEqual(t2.entradas.map((e) => e.processo).sort(), t1.entradas.map((e) => e.processo).sort());
  assert.deepEqual(t2.pauta.nossos.map((x) => x.processo), t1.pauta.nossos.map((x) => x.processo));

  const d1 = analisarDou(lerTxt('dou'), PADROES.dou);
  const d2 = analisarDou(await lerPdf('edicao-b.pdf'), PADROES.dou);
  assert.equal(d2.email.assunto, d1.email.assunto);
  assert.deepEqual(d2.pautas.map((p) => [p.orgao, p.turma, p.totalItens]), d1.pautas.map((p) => [p.orgao, p.turma, p.totalItens]));
  assert.match(d2.pautas[0].orgao, /RECEITA FEDERAL DO BRASIL 06$/, 'número da DRJ em linha própria não é número de página');

  const e1 = analisarDoema(lerTxt('doema'), PADROES.doema);
  const e2 = analisarDoema(await lerPdf('edicao-a.pdf'), PADROES.doema);
  assert.equal(e2.email.assunto, e1.email.assunto);
  assert.deepEqual(e2.clientes.map((c) => [c.nome, c.naPauta]), e1.clientes.map((c) => [c.nome, c.naPauta]));

  const m1 = analisarDomslz(lerTxt('domslz'), PADROES.domslz);
  const m2 = analisarDomslz(await lerPdf('edicao-c.pdf'), PADROES.domslz);
  assert.equal(m2.email.assunto, m1.email.assunto);
  assert.deepEqual(m2.clientes.map((c) => [c.nome, c.naPauta]), m1.clientes.map((c) => [c.nome, c.naPauta]));
});
