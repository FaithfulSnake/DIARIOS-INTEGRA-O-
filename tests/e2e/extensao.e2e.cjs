/* Teste da extensão no Chromium (Playwright). Uso: node tests/e2e/extensao.e2e.cjs [pasta-para-print] */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const ext = path.resolve(__dirname, '../..');
  const saida = process.argv[2] || require('os').tmpdir();
  const dados = require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'diarios-perfil-'));
  const ctx = await chromium.launchPersistentContext(dados, {
    headless: true, channel: 'chromium',
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    viewport: { width: 1280, height: 900 },
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const id = sw.url().split('/')[2];
  console.log('extensão carregada, id:', id);
  const p = await ctx.newPage();
  const erros = [];
  p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  p.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await p.goto(`chrome-extension://${id}/app.html#inicio`);
  await p.waitForSelector('.zona-grande');
  console.log('marca:', await p.textContent('.marca small'));
  const dir = path.join(ext, 'tests/fixtures/pdf/');
  await p.setInputFiles('.tela-inicio input[type=file]', ['edicao-a.pdf', 'edicao-b.pdf', 'edicao-c.pdf', 'edicao-d.pdf'].map((n) => dir + n));
  await p.waitForFunction(() => document.querySelectorAll('.fila-item.st-ok').length === 4, null, { timeout: 30000 });
  console.log('PDFs analisados na extensão:', await p.$$eval('.painel-assunto', (els) => els.map((e) => e.textContent.slice(9, 60))));
  // configuração persiste em chrome.storage.local
  await p.click('nav button[data-aba=dou]');
  await p.click('.segmentado button:nth-child(2)');
  await p.fill('.nova-busca input >> nth=0', 'SIMPLES NACIONAL');
  await p.click('.nova-busca button:has-text("Adicionar busca")');
  await p.waitForTimeout(900);
  await p.reload();
  await p.waitForSelector('nav');
  const salvo = await p.evaluate(() => chrome.storage.local.get('cfg.dou').then((r) => r['cfg.dou'].buscas.map((b) => b.termo)));
  console.log('busca salva em chrome.storage:', salvo);
  // download do .docx do TCE na extensão
  await p.click('nav button[data-aba=tcema]');
  await p.setInputFiles('.tela-diario input[type=file]', dir + 'edicao-d.pdf');
  await p.waitForSelector('.ident.ok', { timeout: 15000 });
  await p.click('button:has-text("Analisar edição")');
  await p.waitForSelector('.entrada');
  p.on('dialog', (d) => d.accept());
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Gerar Relatório Diário")')]);
  console.log('download docx:', dl.suggestedFilename());
  // arquivo do DOU solto na aba TCE → aviso de aba errada
  await p.setInputFiles('.tela-diario input[type=file]', dir + 'edicao-b.pdf');
  await p.waitForSelector('.ident.alto', { timeout: 15000 });
  console.log('aviso aba errada:', (await p.textContent('.ident.alto')).slice(0, 90));
  await p.click('.ident.alto button:has-text("Levar para a aba")');
  await p.waitForSelector('.card-email input.assunto', { timeout: 15000 });
  console.log('movido para:', await p.evaluate(() => location.hash), await p.$eval('.card-email input.assunto', (e) => e.value));
  await p.screenshot({ path: path.join(saida, 'ext-dou.png') });

  // pasta ligada (como a pasta Download do Termux): usa uma pasta do próprio navegador no lugar do seletor
  await p.goto(`chrome-extension://${id}/app.html#inicio`);
  await p.waitForSelector('.zona-grande');
  const temBotao = await p.isVisible('button:has-text("Ligar a pasta Download")');
  console.log('botão "Ligar a pasta Download":', temBotao);
  if (!temBotao) throw new Error('extensão sem o botão de ligar a pasta');
  const fs = require('fs');
  const arquivos = ['edicao-a.pdf', 'edicao-b.pdf', 'edicao-c.pdf', 'edicao-d.pdf'].map((n) => ({ n, b64: fs.readFileSync(dir + n).toString('base64') }));
  await p.evaluate(async (arqs) => {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('Download', { create: true });
    for (const a of arqs) {
      const fh = await pasta.getFileHandle(a.n, { create: true });
      const w = await fh.createWritable();
      await w.write(Uint8Array.from(atob(a.b64), (c) => c.charCodeAt(0)));
      await w.close();
    }
    const nota = await pasta.getFileHandle('nota.docx', { create: true });
    const w = await nota.createWritable(); await w.write('x'); await w.close();
    await window.__diarios.usarPasta(pasta);
  }, arquivos);
  await p.reload();
  await p.waitForSelector('.lista-recentes .recente', { timeout: 15000 });
  const listados = await p.$$eval('.lista-recentes .recente span', (els) => els.map((e) => e.textContent));
  console.log('recentes da pasta ligada:', listados, await p.textContent('.recentes summary'));
  if (listados.length !== 4) throw new Error('a lista da pasta devia ter os 4 PDFs (e não o .docx)');
  for (let i = 1; i <= 4; i++) await p.click(`.lista-recentes .recente:nth-child(${i}) input`);
  await p.click('text=Analisar os marcados');
  await p.waitForFunction(() => document.querySelectorAll('.fila-item.st-ok').length === 4, null, { timeout: 30000 });
  console.log('analisados pela pasta ligada:', await p.$$eval('.painel-assunto', (els) => els.length));
  await p.click('nav button[data-aba=dou]');
  await p.waitForSelector('.tela-diario .lista-recentes .btn-recente', { state: 'attached' });
  console.log('aba também lista a pasta:', await p.$$eval('.tela-diario .lista-recentes .btn-recente', (els) => els.length));
  console.log('ERROS:', erros);
  await ctx.close();
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
