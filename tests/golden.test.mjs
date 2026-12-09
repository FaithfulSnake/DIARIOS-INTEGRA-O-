// Retrato das saídas: o e-mail do DOU, DOE MA e DOM SLZ (e o do TCE/MA) não pode mudar sem querer.
// Para atualizar de propósito: node tests/golden.test.mjs --gravar
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../termux/preparar-node.mjs';
import { documentoDeTexto } from '../js/core/texto.js';
import { analisarDoc, lerDocumento } from '../termux/nucleo.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARQ = path.join(RAIZ, 'tests/golden/saidas.json');

async function saidas() {
  const out = {};
  for (const t of ['tcema', 'dou', 'doema', 'domslz']) {
    const doc = documentoDeTexto(fs.readFileSync(path.join(RAIZ, `tests/fixtures/${t}.txt`), 'utf8'), { nome: t });
    const r = analisarDoc(doc, t, {});
    out[`txt:${t}`] = { assunto: r.email.assunto, corpo: r.email.corpo, para: r.email.para, anexo: r.email.anexo ?? null };
  }
  for (const [f, t] of [['edicao-a', 'doema'], ['edicao-b', 'dou'], ['edicao-c', 'domslz'], ['edicao-d', 'tcema']]) {
    const doc = await lerDocumento(path.join(RAIZ, `tests/fixtures/pdf/${f}.pdf`));
    const r = analisarDoc(doc, t, {});
    out[`pdf:${f}`] = { assunto: r.email.assunto, corpo: r.email.corpo, para: r.email.para, anexo: r.email.anexo ?? null };
  }
  return out;
}

if (process.argv.includes('--gravar')) {
  fs.writeFileSync(ARQ, JSON.stringify(await saidas(), null, 2) + '\n');
  console.log('retrato regravado');
} else {
  test('e-mails idênticos ao retrato (DOU, DOE MA, DOM SLZ e TCE/MA; texto e PDF)', async () => {
    const atual = await saidas();
    const esperado = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
    for (const k of Object.keys(esperado)) assert.deepEqual(atual[k], esperado[k], `saída de ${k} mudou`);
  });
}
