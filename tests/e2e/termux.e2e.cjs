/* Smoke test da tela do Termux no Chromium, em tamanho de celular.
 * Sobe o servidor com pastas temporárias, joga os 4 PDFs de teste na "Download"
 * e percorre o fluxo inteiro conferindo cada passo.
 * Uso: node tests/e2e/termux.e2e.cjs [pasta-para-prints] */
const { chromium } = require('playwright');
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const RAIZ = path.resolve(__dirname, '../..');
const PRINTS = process.argv[2] || null;
const PORTA = 19000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORTA}`;
let passos = 0;
const ok = (msg) => { passos++; console.log(`  ✔ ${msg}`); };

async function subirServidor(tmp) {
  const down = path.join(tmp, 'down');
  fs.mkdirSync(down, { recursive: true });
  for (const n of ['edicao-a', 'edicao-b', 'edicao-c', 'edicao-d']) fs.copyFileSync(path.join(RAIZ, `tests/fixtures/pdf/${n}.pdf`), path.join(down, `${n}.pdf`));
  const srv = spawn(process.execPath, [path.join(RAIZ, 'termux/servidor.mjs'), '--porta', String(PORTA)], {
    env: { ...process.env, DIARIOS_DOWNLOADS: down, DIARIOS_CONFIG_DIR: path.join(tmp, 'cfg') }, stdio: 'pipe',
  });
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/api/info`)).ok) return srv; } catch { /* subindo */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('servidor não subiu');
}

async function esperarDownload(p, acao) {
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), acao()]);
  const destino = await dl.path();
  return { nome: dl.suggestedFilename(), bytes: fs.readFileSync(destino) };
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'diarios-e2e-'));
  const srv = await subirServidor(tmp);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push(`pageerror: ${e.message}`));
  p.on('dialog', (d) => d.accept());
  try {
    await p.goto(`${BASE}/app.html`);
    await p.waitForSelector('.lista-recentes .recente');
    assert.equal(await p.$$eval('.lista-recentes .recente', (els) => els.length), 4);
    ok('lista os 4 PDFs da pasta Download');

    for (let i = 1; i <= 4; i++) await p.click(`.lista-recentes .recente:nth-child(${i}) input`);
    await p.click('text=Analisar os marcados');
    await p.waitForFunction(() => document.querySelectorAll('.fila-item.st-ok').length === 4, null, { timeout: 30000 });
    const assuntos = await p.$$eval('.painel-assunto', (els) => els.map((e) => e.textContent));
    assert.equal(assuntos.length, 4);
    assert.ok(assuntos.some((a) => /Relatório Diário TCE\/MA — 29\/07\/2026/.test(a)));
    assert.ok(assuntos.some((a) => /DOU 01\.09\.2026 – Diário publicado com matéria relevante \(MENÇÃO G5 – PAUTA DE JULGAMENTO\)/.test(a)));
    assert.ok(assuntos.some((a) => /DOE MA 01\.09\.2026/.test(a)));
    assert.ok(assuntos.some((a) => /DOM SLZ 01\.09\.2026/.test(a)));
    ok('reconhece e analisa os 4 diários (assuntos certos no painel)');

    // .eml do painel: download de verdade, com anexo
    const linhaDou = p.locator('.painel-linha', { hasText: 'DOU 01.09.2026' });
    const eml = await esperarDownload(p, () => linhaDou.locator('button:has-text(".eml")').click());
    assert.match(eml.nome, /\.eml$/);
    const txt = eml.bytes.toString('latin1');
    assert.match(txt, /X-Unsent: 1/);
    assert.match(txt, /Content-Disposition: attachment/);
    ok(`painel: .eml do DOU baixa pelo navegador com o PDF anexado (${eml.nome})`);

    // TCE/MA: Relatório Diário .docx baixa de verdade
    await p.click('nav button[data-aba=tcema]');
    const docx = await esperarDownload(p, () => p.click('button:has-text("Gerar Relatório Diário")'));
    assert.match(docx.nome, /RELAT.RIO.DI.RIO.*\.docx$/i);
    assert.equal(docx.bytes.subarray(0, 2).toString(), 'PK', 'é um .docx (zip) de verdade');
    assert.ok(docx.bytes.length > 3000);
    ok(`TCE/MA: Relatório Diário baixa como arquivo (${docx.nome}, ${docx.bytes.length} bytes)`);
    await p.waitForSelector('.card .salvo');
    assert.match(await p.textContent('.card .salvo'), /Relatório Diário baixado/);
    assert.ok(await p.isVisible('.card .salvo button:has-text("Baixar de novo")'));
    assert.ok(await p.isVisible('.card .salvo button:has-text("Compartilhar")'));
    ok('mostra "baixado" com Baixar de novo / Abrir / Compartilhar');
    const de_novo = await esperarDownload(p, () => p.click('.card .salvo button:has-text("Baixar de novo")'));
    assert.equal(de_novo.nome, docx.nome);
    assert.ok(de_novo.bytes.equals(docx.bytes));
    ok('"Baixar de novo" baixa o mesmo arquivo');

    const emlTce = await esperarDownload(p, () => p.click('.card-email button:has-text("Baixar .eml com anexo")'));
    assert.match(emlTce.bytes.toString('latin1'), /\.docx/);
    ok('TCE/MA: .eml baixa com o Relatório Diário anexado');
    assert.ok(!fs.existsSync(path.join(tmp, 'down', 'Diarios')) || fs.readdirSync(path.join(tmp, 'down', 'Diarios')).length === 0, 'tela não duplica em Download/Diarios');
    ok('não deixa cópia duplicada em Download/Diarios');

    // DOU: PDF com o nome padrão
    await p.click('nav button[data-aba=dou]');
    const pdf = await esperarDownload(p, () => p.click('button:has-text("Salvar PDF com o nome padrão")'));
    assert.equal(pdf.nome, '2026.09.01 DOU.pdf');
    assert.equal(pdf.bytes.subarray(0, 5).toString(), '%PDF-');
    ok('DOU: PDF baixa com o nome padrão (2026.09.01 DOU.pdf)');

    if (PRINTS) await p.screenshot({ path: path.join(PRINTS, 'termux-download.png'), fullPage: false });
    assert.deepEqual(erros, [], 'sem erros no console');
    ok('nenhum erro no console');
    console.log(`\nTermux e2e: ${passos} verificações OK`);
  } finally {
    await b.close();
    srv.kill();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
