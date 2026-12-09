/* Conferência no diário — teste de ponta a ponta, nas DUAS versões:
 *   1) tela do Termux (servidor local, tamanho de celular)
 *   2) extensão carregada no Chromium (tamanho de computador)
 * Joga os 4 PDFs de teste, abre a conferência de cada diário e confere: página do PDF desenhada,
 * grifos amarelos e colchete por cima, troca de diário/item, separação das publicações do TCE/MA,
 * editar/desmarcar refletindo no relatório e o PDF grifado baixando de verdade.
 * Uso: node tests/e2e/conferencia.e2e.cjs [pasta-para-prints] */
const { chromium } = require('playwright');
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const RAIZ = path.resolve(__dirname, '../..');
const PDFS = ['edicao-a', 'edicao-b', 'edicao-c', 'edicao-d'].map((n) => path.join(RAIZ, `tests/fixtures/pdf/${n}.pdf`));
const PRINTS = process.argv[2] || null;
let passos = 0;
const ok = (msg) => { passos++; console.log(`  ✔ ${msg}`); };

async function esperarDownload(p, acao) {
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), acao()]);
  return { nome: dl.suggestedFilename(), bytes: fs.readFileSync(await dl.path()) };
}

/** A página desenhada no canvas não está em branco e tem grifo por cima. */
async function paginaDesenhada(p) {
  await p.waitForSelector('dialog.conf .conf-canvas', { timeout: 20000 });
  await p.waitForFunction(() => {
    const c = document.querySelector('dialog.conf .conf-canvas');
    if (!c || !c.width) return false;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let tinta = 0;
    for (let i = 0; i < d.length; i += 4 * 7) if (d[i + 3] > 0 && (d[i] < 180 || d[i + 1] < 180 || d[i + 2] < 180)) tinta++;
    return tinta > 60;
  }, null, { timeout: 20000 });
  return p.evaluate(() => ({
    grifos: document.querySelectorAll('dialog.conf .conf-grifo').length,
    blocos: document.querySelectorAll('dialog.conf .conf-bloco').length,
    paginas: document.querySelectorAll('dialog.conf .conf-pagina').length,
    item: document.querySelector('dialog.conf .conf-sel-item')?.selectedOptions[0]?.textContent || '',
  }));
}

async function percorrer(p, versao) {
  const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push(`pageerror: ${e.message}`));
  p.on('dialog', (d) => d.accept());

  await p.waitForFunction(() => document.querySelectorAll('.fila-item.st-ok').length === 4, null, { timeout: 40000 });
  ok(`${versao}: 4 diários reconhecidos e analisados`);
  assert.match(await p.textContent('.marca strong'), /^Grifo$/);
  ok(`${versao}: nome novo no topo (Grifo)`);

  // abre pelo painel do dia, no TCE/MA
  await p.locator('.painel-linha', { hasText: 'TCE/MA' }).locator('button:has-text("Conferir")').click();
  await p.waitForSelector('dialog.conf[open]');
  let v = await paginaDesenhada(p);
  assert.ok(v.grifos > 0, 'sem grifo amarelo');
  assert.ok(v.blocos > 0, 'sem colchete da publicação');
  ok(`${versao}: TCE/MA abre na 1ª entrada do relatório, página desenhada com ${v.grifos} grifos e ${v.blocos} colchete(s)`);
  if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `${versao}-conf-tcema.png`) });

  const antes = v.item;
  await p.click('dialog.conf button[title^="Próximo item"]');
  v = await paginaDesenhada(p);
  assert.notEqual(v.item, antes, '› não trocou de item');
  await p.keyboard.press('ArrowLeft');
  await p.waitForFunction((t) => document.querySelector('dialog.conf .conf-sel-item').selectedOptions[0].textContent === t, antes);
  ok(`${versao}: ‹ › e as setas do teclado andam entre os itens`);

  // separação das publicações (só TCE/MA)
  await p.check('dialog.conf .conf-chk input[type=checkbox] >> nth=0');
  await p.waitForSelector('dialog.conf .conf-bloco.sep');
  const seps = await p.$$eval('dialog.conf .conf-bloco.sep', (els) => els.length);
  assert.ok(seps >= 2, 'separação com menos de 2 publicações');
  ok(`${versao}: separação das publicações desenha ${seps} contornos com etiqueta`);
  if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `${versao}-conf-separacao.png`) });

  // PDF grifado do item atual
  const g = await esperarDownload(p, () => p.click('dialog.conf button:has-text("PDF grifado")'));
  assert.match(g.nome, /^GRIFADO_DOE_29_07_2026_.+\.pdf$/);
  assert.equal(g.bytes.subarray(0, 5).toString(), '%PDF-');
  ok(`${versao}: PDF grifado do item baixa (${g.nome}, ${g.bytes.length} bytes)`);

  // editar a entrada na conferência reflete na aba
  await p.click('dialog.conf button:has-text("Editar")');
  const sit = p.locator('dialog.conf .conf-editor textarea').nth(1);
  await sit.fill('Situação escrita na conferência.');
  await sit.blur();
  // desmarca o item atual: sai do relatório
  const titulo = await p.textContent('dialog.conf .conf-det-cab strong');
  await p.uncheck('dialog.conf .conf-detalhe input[type=checkbox]');
  assert.match(await p.textContent('dialog.conf .conf-chip'), /fora/i);
  await p.click('dialog.conf .conf-fechar');
  await p.waitForSelector('dialog.conf', { state: 'detached' });
  await p.click('nav button[data-aba=tcema]');
  await p.waitForSelector('.entrada');
  const estadoAba = await p.evaluate((t) => {
    const ent = window.__diarios.estados.tcema.resultado.entradas.find((e) => e.titulo === t);
    return ent && { incluir: ent.incluir, situacao: ent.situacao };
  }, titulo);
  assert.deepEqual(estadoAba, { incluir: false, situacao: 'Situação escrita na conferência.' });
  ok(`${versao}: editar e desmarcar na conferência muda o relatório na aba`);
  // volta a marcar pela própria aba para não mexer no resto
  await p.evaluate((t) => { window.__diarios.estados.tcema.resultado.entradas.find((e) => e.titulo === t).incluir = true; }, titulo);

  // botão "Ver no diário" de uma entrada abre direto nela
  await p.click('.entrada button:has-text("Ver no diário") >> nth=1');
  await p.waitForSelector('dialog.conf[open]');
  v = await paginaDesenhada(p);
  assert.match(v.item, /^● 2\./);
  ok(`${versao}: "Ver no diário" da entrada abre a conferência nela`);

  // troca de diário no menu: DOU, DOE MA e DOM SLZ
  for (const [aba, nome, re] of [['dou', 'DOU', /G5|DRJ|CONSELHO/], ['doema', 'DOE MA', /Pauta nº 55/], ['domslz', 'DOM SLZ', /Pauta de julgamento nº 55|Acórdão/]]) {
    await p.selectOption('dialog.conf .conf-sel >> nth=0', aba);
    await p.waitForFunction((r) => new RegExp(r).test(document.querySelector('dialog.conf .conf-sel-item').selectedOptions[0]?.textContent || ''), re.source);
    v = await paginaDesenhada(p);
    assert.ok(v.grifos > 0 && v.blocos > 0, `${nome}: sem grifo/colchete`);
    ok(`${versao}: ${nome} na mesma janela — "${v.item.slice(2, 50)}" com ${v.grifos} grifos`);
    if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `${versao}-conf-${aba}.png`) });
  }
  const tudo = await esperarDownload(p, () => p.click('dialog.conf button:has-text("Todos os usados")'));
  assert.equal(tudo.nome, '2026.09.01 DOM SLZ - GRIFADO.pdf');
  assert.equal(tudo.bytes.subarray(0, 5).toString(), '%PDF-');
  ok(`${versao}: "Todos os usados" baixa ${tudo.nome}`);
  await p.keyboard.press('Escape');
  await p.waitForSelector('dialog.conf', { state: 'detached' });

  // .eml do TCE/MA leva os PDFs grifados junto
  await p.click('nav button[data-aba=tcema]');
  await esperarDownload(p, () => p.click('button:has-text("Gerar Relatório Diário")'));
  const eml = await esperarDownload(p, () => p.click('.card-email button:has-text("Baixar .eml com anexo")'));
  const txt = eml.bytes.toString('latin1');
  const anexos = [...txt.matchAll(/filename\*?=(?:"|UTF-8'')?([^"\r\n;]+)/g)].map((m) => decodeURIComponent(m[1]));
  assert.ok(anexos.some((n) => /\.docx$/.test(n)), 'sem o Relatório Diário');
  assert.ok(anexos.some((n) => /^GRIFADO_DOE_/.test(n)), `sem PDF grifado no .eml (${anexos.join(', ')})`);
  ok(`${versao}: .eml do TCE/MA leva o Relatório + ${anexos.filter((n) => /^GRIFADO/.test(n)).length} PDF(s) grifado(s)`);

  assert.deepEqual(erros.filter((e) => !/favicon/.test(e)), [], 'erros no console');
  ok(`${versao}: nenhum erro no console`);
}

async function termux() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'grifo-e2e-'));
  const down = path.join(tmp, 'down');
  fs.mkdirSync(down, { recursive: true });
  for (const f of PDFS) fs.copyFileSync(f, path.join(down, path.basename(f)));
  const porta = 19000 + Math.floor(Math.random() * 900);
  const base = `http://127.0.0.1:${porta}`;
  const srv = spawn(process.execPath, [path.join(RAIZ, 'termux/servidor.mjs'), '--porta', String(porta)], {
    env: { ...process.env, DIARIOS_DOWNLOADS: down, DIARIOS_CONFIG_DIR: path.join(tmp, 'cfg') }, stdio: 'pipe',
  });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`${base}/api/info`)).ok) break; } catch { /* subindo */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  const b = await chromium.launch();
  try {
    const p = await (await b.newContext({ viewport: { width: 412, height: 900 }, acceptDownloads: true })).newPage();
    await p.goto(`${base}/app.html`);
    await p.waitForSelector('.lista-recentes .recente');
    for (let i = 1; i <= 4; i++) await p.click(`.lista-recentes .recente:nth-child(${i}) input`);
    await p.click('text=Analisar os marcados');
    await percorrer(p, 'termux');
  } finally {
    await b.close();
    srv.kill();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function extensao() {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'grifo-perfil-'));
  const ctx = await chromium.launchPersistentContext(perfil, {
    headless: true, channel: 'chromium', acceptDownloads: true,
    args: [`--disable-extensions-except=${RAIZ}`, `--load-extension=${RAIZ}`],
    viewport: { width: 1366, height: 900 },
  });
  try {
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 15000 });
    const id = sw.url().split('/')[2];
    const p = await ctx.newPage();
    await p.goto(`chrome-extension://${id}/app.html#inicio`);
    await p.waitForSelector('.zona-grande');
    await p.setInputFiles('.tela-inicio input[type=file]', PDFS);
    await percorrer(p, 'extensao');
  } finally {
    await ctx.close();
    fs.rmSync(perfil, { recursive: true, force: true });
  }
}

(async () => {
  const so = process.argv.find((a) => a === '--so-termux' || a === '--so-extensao');
  console.log('Conferência — Termux');
  if (so !== '--so-extensao') await termux();
  console.log('Conferência — extensão');
  if (so !== '--so-termux') await extensao();
  console.log(`\nConferência e2e: ${passos} verificações OK`);
})().catch((e) => { console.error('FALHOU:', e.stack || e.message); process.exit(1); });
