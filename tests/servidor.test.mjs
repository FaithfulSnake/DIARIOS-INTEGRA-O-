/* Servidor do Termux: serve a tela, grava configuração e arquivos, e recusa
 * outros sites (Host/Origin), caminhos fora das pastas e arquivos fora da lista. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'diarios-srv-'));
const down = path.join(tmp, 'down');
fs.mkdirSync(down);
fs.copyFileSync(path.join(RAIZ, 'tests/fixtures/pdf/edicao-b.pdf'), path.join(down, 'dou-hoje.pdf'));
const PORTA = 18000 + Math.floor(Math.random() * 2000);
const base = `http://127.0.0.1:${PORTA}`;
let srv;

test.before(async () => {
  srv = spawn(process.execPath, [path.join(RAIZ, 'termux/servidor.mjs'), '--porta', String(PORTA)], {
    env: { ...process.env, DIARIOS_DOWNLOADS: down, DIARIOS_CONFIG_DIR: path.join(tmp, 'cfg') }, stdio: 'pipe',
  });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${base}/api/info`)).ok) return; } catch { /* subindo */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('servidor não subiu');
});
test.after(() => { srv?.kill(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('serve a tela e se identifica', async () => {
  const info = await (await fetch(`${base}/api/info`)).json();
  assert.equal(info.servidor, 'diarios');
  assert.equal(info.downloads, fs.realpathSync(down));
  const html = await fetch(`${base}/app.html`);
  assert.equal(html.status, 200);
  assert.match(html.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal((await fetch(`${base}/js/ui/app.js`)).status, 200);
  assert.equal((await fetch(`${base}/termux/nucleo.mjs`)).status, 404, 'fora da lista de pastas da tela');
  assert.equal((await fetch(`${base}/.git/config`)).status, 404);
});

test('configuração vai para ~/.diarios/config.json', async () => {
  const put = await fetch(`${base}/api/config/cfg.dou`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ valor: { buscas: [{ termo: 'X' }] } }) });
  assert.equal(put.status, 200);
  const j = await (await fetch(`${base}/api/config/cfg.dou`)).json();
  assert.deepEqual(j.valor, { buscas: [{ termo: 'X' }] });
  assert.ok(JSON.parse(fs.readFileSync(path.join(tmp, 'cfg', 'config.json'), 'utf8'))['cfg.dou']);
  assert.equal((await fetch(`${base}/api/config/qualquer`)).status, 400);
});

test('lista e lê os PDFs recentes da pasta Download; grava saída sem sobrescrever', async () => {
  const { arquivos } = await (await fetch(`${base}/api/recentes`)).json();
  assert.equal(arquivos[0].nome, 'dou-hoje.pdf');
  const pdf = await fetch(`${base}/api/arquivo?caminho=${encodeURIComponent(arquivos[0].caminho)}`);
  assert.equal(pdf.status, 200);
  assert.equal((await fetch(`${base}/api/arquivo?caminho=${encodeURIComponent('/etc/passwd')}`)).status, 403);
  const s1 = await (await fetch(`${base}/api/salvar?nome=${encodeURIComponent('../../x.eml')}`, { method: 'POST', body: 'a' })).json();
  const s2 = await (await fetch(`${base}/api/salvar?nome=x.eml`, { method: 'POST', body: 'b' })).json();
  const gerados = path.join(tmp, 'cfg', 'gerados');
  assert.ok(s1.caminho.startsWith(gerados + path.sep), 'nome com ../ fica na pasta de gerados');
  assert.equal(s1.nome, 'x.eml', 'nome sem caminho');
  assert.notEqual(s1.caminho, s2.caminho, 'não sobrescreve');
  assert.ok(!fs.existsSync(path.join(down, 'Diarios', 'x.eml')), 'a tela não duplica arquivo em Download/Diarios (o navegador baixa)');
});

test('arquivo gerado sai como download de verdade, com o nome certo', async () => {
  const nome = '2026.07.29 RELATÓRIO DIÁRIO (rascunho) d\'água.docx';
  const s = await (await fetch(`${base}/api/salvar?nome=${encodeURIComponent(nome)}`, { method: 'POST', body: 'PK-conteudo' })).json();
  assert.equal(s.nome, nome);
  assert.match(s.url, /^api\/gerado\/[a-z0-9]+\//);
  const r = await fetch(`${base}/${s.url}`);
  assert.equal(r.status, 200);
  assert.equal(await r.text(), 'PK-conteudo');
  const cd = r.headers.get('content-disposition');
  assert.match(cd, /^attachment;/);
  assert.match(cd, /filename="2026\.07\.29 RELATORIO DIARIO \(rascunho\) d'agua\.docx"/, 'nome ASCII de reserva');
  assert.ok(cd.includes(`filename*=UTF-8''${encodeURIComponent(nome).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`), 'nome UTF-8 exato');
  assert.match(r.headers.get('content-type'), /wordprocessingml/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  const head = await fetch(`${base}/${s.url}`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  // download pela navegação da própria página (Sec-Fetch-Site: same-origin) passa
  assert.equal((await fetch(`${base}/${s.url}`, { headers: { 'Sec-Fetch-Site': 'same-origin' } })).status, 200);
  // abusos: outro site, caminho fora, id inválido, arquivo que não existe
  assert.equal((await fetch(`${base}/${s.url}`, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  const id = s.url.split('/')[2];
  for (const ruim of [`api/gerado/${id}/..%2F..%2Fconfig.json`, `api/gerado/..%2F..%2F/config.json`, `api/gerado/${id}/%2Fetc%2Fpasswd`, `api/gerado/ABC!/x.docx`, `api/gerado/${id}/nao-existe.docx`, 'api/gerado/', `api/gerado/${id}/%E0%A4%A`]) {
    const rr = await fetch(`${base}/${ruim}`);
    assert.equal(rr.status, 404, ruim);
  }
  // Abrir aceita o arquivo gerado (e recusa fora das pastas)
  const ab = await fetch(`${base}/api/abrir`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caminho: s.caminho }) });
  assert.equal(ab.status, 200);
  const info = await (await fetch(`${base}/api/info`)).json();
  assert.equal(info.gerados, path.join(tmp, 'cfg', 'gerados'));
});

test('recusa outros sites (DNS rebinding e CSRF)', async () => {
  const r1 = await new Promise((ok) => {
    http.get({ host: '127.0.0.1', port: PORTA, path: '/api/info', headers: { Host: `evil.example:${PORTA}` } }, (res) => { res.resume(); ok(res.statusCode); });
  });
  assert.equal(r1, 421);
  const r2 = await fetch(`${base}/api/salvar?nome=a.txt`, { method: 'POST', body: 'x', headers: { Origin: 'https://evil.example' } });
  assert.equal(r2.status, 403);
  const r3 = await fetch(`${base}/api/abrir`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caminho: '/etc/passwd' }) });
  assert.equal(r3.status, 403);
});
