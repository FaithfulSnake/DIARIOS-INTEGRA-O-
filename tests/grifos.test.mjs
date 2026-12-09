// Conferência no diário: provas de cada análise, grifos e PDF grifado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../termux/preparar-node.mjs';
import { documentoDeTexto, achatar } from '../js/core/texto.js';
import { analisarDoc, lerDocumento } from '../termux/nucleo.mjs';
import {
  montarProvas, marcasDaProva, localizar, casarCaixas, geometriaNaPagina, paginasDaProva, nomeGrifado, acharLinha,
} from '../js/core/grifos.js';
import { caixasPdf } from '../js/core/pdf.js';
import { gerarPdfGrifado } from '../js/core/pdf-grifado.js';
import { PDFDocument } from '../vendor/pdf-lib.min.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIPOS = ['tcema', 'dou', 'doema', 'domslz'];
const PDFS = [['edicao-a', 'doema'], ['edicao-b', 'dou'], ['edicao-c', 'domslz'], ['edicao-d', 'tcema']];

const deTexto = (t) => {
  const doc = documentoDeTexto(fs.readFileSync(path.join(RAIZ, `tests/fixtures/${t}.txt`), 'utf8'), { nome: t });
  return { doc, r: analisarDoc(doc, t, {}).resultado };
};

test('localizar: atravessa acento, pontuação e quebra de linha', () => {
  assert.deepEqual(localizar(['São Francisco do', 'Brejão e mais'], 'Sao Francisco do Brejao'), [{ k: 0, ini: 0, fim: 16 }, { k: 1, ini: 0, fim: 6 }]);
  assert.deepEqual(localizar(['CNPJ 11.056.737/0001-42 ok'], '11056737000142'), [{ k: 0, ini: 5, fim: 23 }]);
  assert.deepEqual(localizar(['nada aqui', 'Brejão'], 'Brejão'), [], 'só conta ocorrência que começa na 1ª linha');
  assert.deepEqual(localizar(['x'], ''), []);
});

test('acharLinha acha o título, inclusive quebrado em duas linhas', () => {
  const doc = documentoDeTexto('cabeçalho\nPAUTA DE\nJULGAMENTO Nº 5\nfim');
  assert.equal(acharLinha(doc, 'PAUTA DE JULGAMENTO'), 1);
  assert.equal(acharLinha(doc, 'fim', 3, 10, -1), 3);
  assert.equal(acharLinha(doc, 'inexistente'), -1);
});

for (const t of TIPOS) {
  test(`provas do ${t}: ids únicos, linhas válidas e grifos que batem com o texto`, () => {
    const { doc, r } = deTexto(t);
    const provas = montarProvas(t, r, doc);
    assert.ok(provas.length > 0, 'nenhuma prova');
    assert.equal(new Set(provas.map((p) => p.id)).size, provas.length, 'id repetido');
    for (const pv of provas) {
      assert.ok(pv.ini >= 0 && pv.fim >= pv.ini && pv.fim < doc.linhas.length, `${pv.id}: faixa ${pv.ini}-${pv.fim}`);
      assert.ok(['usado', 'conferir', 'fora', 'neutro'].includes(pv.estado), `${pv.id}: estado ${pv.estado}`);
      assert.ok(pv.rotulo && pv.grupo, `${pv.id}: sem rótulo/grupo`);
      assert.deepEqual(paginasDaProva(doc, pv).length > 0, true);
      const marcas = marcasDaProva(doc, pv);
      if (pv.estado === 'usado' && pv.tipo !== 'publicacao') assert.ok(marcas.length > 0, `${pv.id}: usado sem grifo`);
      for (const m of marcas) {
        const linha = doc.linhas[m.i].texto;
        assert.ok(m.ini >= 0 && m.fim <= linha.length && m.fim > m.ini, `${pv.id}: grifo fora da linha`);
        if (m.tipo === 'termo') {
          const pedaco = achatar(linha.slice(m.ini, m.fim));
          const algum = [...(pv.termos || []), ...(pv.pontos || []).map((x) => x.termo)].some((x) => achatar(x).includes(pedaco) || pedaco.includes(achatar(x)));
          assert.ok(algum, `${pv.id}: grifo "${linha.slice(m.ini, m.fim)}" não é termo da prova`);
        }
      }
    }
  });
}

test('TCE/MA: cada entrada do relatório tem prova, título grifado e publicação separada', () => {
  const { doc, r } = deTexto('tcema');
  const provas = montarProvas('tcema', r, doc);
  for (const e of r.entradas) {
    const pv = provas.find((p) => p.id === `t-${e.id}`);
    assert.ok(pv, `entrada ${e.titulo} sem prova`);
    assert.equal(pv.estado === 'usado', e.incluir !== false && !e.naPauta, `${e.titulo}: estado ${pv.estado}`);
    assert.ok(e.inicio >= pv.ini && e.inicio <= pv.fim);
  }
  const pubs = provas.filter((p) => p.tipo === 'publicacao');
  assert.equal(pubs.length, r.publicacoes.length, 'separação: uma prova por publicação');
  for (let k = 1; k < pubs.length; k++) assert.ok(pubs[k].ini >= pubs[k - 1].ini, 'publicações fora de ordem');
  assert.ok(provas.some((p) => p.tipo === 'pauta'), 'pauta sem prova');
});

test('DOU / DOE MA / DOM SLZ: o que vai no e-mail está provado', () => {
  const dou = deTexto('dou');
  const pdou = montarProvas('dou', dou.r, dou.doc);
  assert.ok(pdou.some((p) => p.id === 'd-mencao-0' && p.estado === 'usado'), 'menção à G5');
  assert.equal(pdou.filter((p) => p.tipo === 'pauta').length, dou.r.pautas.length, 'uma prova por pauta');
  assert.ok(pdou.some((p) => p.estado === 'fora' && /Hom/.test(p.grupo)), 'homônimo marcado como fora');

  const doe = deTexto('doema');
  const pdoe = montarProvas('doema', doe.r, doe.doc);
  assert.equal(pdoe.filter((p) => p.tipo === 'pauta').length, doe.r.pautas.length);
  for (const a of doe.r.atos) assert.ok(pdoe.some((p) => p.tipo === 'ato' && p.ref === a && p.estado === (a.incluir ? 'usado' : 'fora')));

  const dom = deTexto('domslz');
  const pdom = montarProvas('domslz', dom.r, dom.doc);
  assert.equal(pdom.filter((p) => p.tipo === 'pauta').length, dom.r.pautas.length);
  assert.equal(pdom.filter((p) => p.tipo === 'acordao').length, dom.r.acordaos.length);
  const sinal = pdom.find((p) => p.grupo.startsWith('Sinais'));
  if (sinal) assert.ok(marcasDaProva(dom.doc, sinal).every((m) => m.tipo === 'termo'), 'sinal grifa só o termo');
});

test('não publicado não gera provas', () => {
  const doc = documentoDeTexto('qualquer');
  assert.deepEqual(montarProvas('dou', { situacao: 'naoPublicado' }, doc), []);
  assert.deepEqual(montarProvas('dou', null, doc), []);
});

test('nome do PDF grifado no padrão do escritório', () => {
  const data = { d: 1, m: 9, a: 2026 };
  assert.equal(nomeGrifado('dou', {}, data), '2026.09.01 DOU - GRIFADO.pdf');
  assert.equal(nomeGrifado('doema', {}, data), '2026.09.01 DOE MA - GRIFADO.pdf');
  assert.equal(nomeGrifado('domslz', {}, data), '2026.09.01 DOM SLZ - GRIFADO.pdf');
  assert.equal(
    nomeGrifado('tcema', { titulo: 'MUNICÍPIO DE SÃO JOÃO DO EXEMPLO/MA', ref: { processo: '1234/2025', decisorio: 'ACÓRDÃO PL-TCE Nº 100/2026: julgar regulares.' } }, data),
    'GRIFADO_DOE_01_09_2026_SAO_JOAO_DO_EXEMPLO_PROC_1234-2025_ACORDAO_PL-TCE_100-2026.pdf',
  );
  assert.equal(
    nomeGrifado('tcema', { tipo: 'pauta', ref: { numero: 30, orgao: 'PLENO', data: { d: 3, m: 9, a: 2026 } } }, data),
    'GRIFADO_DOE_01_09_2026_PAUTA_30a_SESSAO_PLENO_03-09-2026.pdf',
  );
  assert.match(nomeGrifado('tcema', { titulo: 'X', ref: {} }, null), /^GRIFADO_DOE_SEM_DATA/);
});

for (const [f, t] of PDFS) {
  test(`PDF ${f} (${t}): caixas casam com o texto e o PDF grifado sai válido`, async () => {
    const arq = path.join(RAIZ, `tests/fixtures/pdf/${f}.pdf`);
    const bytes = new Uint8Array(fs.readFileSync(arq));
    const doc = await lerDocumento(arq);
    const r = analisarDoc(doc, t, {}).resultado;
    const provas = montarProvas(t, r, doc);
    const usados = provas.filter((p) => p.estado === 'usado');
    assert.ok(usados.length, 'nada usado na edição de teste');

    const caixas = await caixasPdf(bytes);
    assert.equal(caixas.length, doc.paginas.length);
    for (let p = 1; p <= caixas.length; p++) {
      const mapa = casarCaixas(doc, p, caixas[p - 1]);
      const naoVazias = doc.linhas.filter((l) => l.p === p && l.texto.trim()).length;
      assert.equal(mapa.size, naoVazias, `página ${p}: ${mapa.size} de ${naoVazias} linhas com caixa`);
    }
    const pv = usados[0];
    const p = pv.p;
    const mapa = casarCaixas(doc, p, caixas[p - 1]);
    const g = geometriaNaPagina(doc, pv, marcasDaProva(doc, pv), p, (i) => mapa.get(i));
    assert.ok(g.realces.length > 0 && g.blocos.length > 0, 'sem realce/colchete na página');
    for (const q of g.realces) assert.ok(q.x1 > q.x0 && q.y1 > q.y0 && q.x0 >= 0 && q.y0 >= 0, 'realce com geometria inválida');

    const saida = await gerarPdfGrifado({ arquivos: [bytes], doc, provas: usados });
    assert.equal(String.fromCharCode(...saida.slice(0, 5)), '%PDF-');
    const lido = await PDFDocument.load(saida, { updateMetadata: false });
    const esperadas = new Set(usados.flatMap((x) => paginasDaProva(doc, x)));
    assert.equal(lido.getPageCount(), esperadas.size, 'só as páginas usadas');
    assert.equal(lido.getProducer(), 'Grifo');
  });
}

test('PDF grifado recusa arquivo que não bate com o texto', async () => {
  const arq = path.join(RAIZ, 'tests/fixtures/pdf/edicao-b.pdf');
  const doc = await lerDocumento(arq);
  const r = analisarDoc(doc, 'dou', {}).resultado;
  const provas = montarProvas('dou', r, doc).filter((p) => p.estado === 'usado');
  const outro = new Uint8Array(fs.readFileSync(path.join(RAIZ, 'tests/fixtures/pdf/edicao-a.pdf')));
  const docFalso = { ...doc, paginas: [...doc.paginas, ...doc.paginas, ...doc.paginas] };
  await assert.rejects(gerarPdfGrifado({ arquivos: [outro], doc: docFalso, provas }), /não batem/);
  await assert.rejects(gerarPdfGrifado({ arquivos: [outro], doc, provas: [] }), /Nada marcado/);
});

test('Termux (CLI): TCE/MA grava um PDF GRIFADO por publicação e anexa ao .eml', async () => {
  const { gravarSaidas } = await import('../termux/nucleo.mjs');
  const os = await import('node:os');
  const arq = path.join(RAIZ, 'tests/fixtures/pdf/edicao-d.pdf');
  const doc = await lerDocumento(arq);
  const a = analisarDoc(doc, 'tcema', {});
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grifo-cli-'));
  try {
    const out = await gravarSaidas(a, [arq], dir);
    const grifados = fs.readdirSync(dir).filter((n) => /^GRIFADO_DOE_29_07_2026_.+\.pdf$/.test(n));
    assert.equal(grifados.length, a.resultado.entradas.filter((e) => e.incluir).length);
    assert.ok(grifados.includes('GRIFADO_DOE_29_07_2026_CM_MONTES_ALTOS_PROC_5000-2025_DECISAO_PL-TCE_500-2026.pdf'), grifados.join('\n'));
    const eml = fs.readFileSync(out.find((o) => /\.eml$/.test(o.caminho)).caminho, 'latin1');
    for (const n of grifados) assert.ok(eml.includes(n.slice(0, 40)), `${n} não foi anexado ao .eml`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
