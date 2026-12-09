#!/usr/bin/env node
/* =============================================================================
 * servidor.mjs — a mesma tela da extensão, servida no próprio celular (Termux)
 *
 *   node termux/servidor.mjs [--porta 8787] [--abrir]
 *
 * Só escuta em 127.0.0.1 (nada fica exposto na rede). Além dos arquivos da
 * tela, oferece à página:
 *   GET  /api/info                 → identifica o servidor e as pastas
 *   GET  /api/config/<chave>       → lê ~/.diarios/config.json
 *   PUT  /api/config/<chave>       → grava (mesmo arquivo que o comando "diarios" usa)
 *   POST /api/salvar?nome=…        → guarda o arquivo gerado e devolve o link de download
 *   GET  /api/gerado/<id>/<nome>   → baixa esse arquivo (o navegador põe na pasta Download)
 *   POST /api/abrir                → abre/compartilha um arquivo gerado (termux-open)
 *   POST /api/abrir-url            → abre um site no navegador do celular
 *   GET  /api/recentes             → PDFs/TXT recentes da pasta Download
 *   GET  /api/arquivo?caminho=…    → lê um desses arquivos
 *   GET  /api/baixar?url=…         → baixa um PDF pelo link (sem CORS)
 * ========================================================================== */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { RAIZ, pastaDownloads, pastaSaida, pastaGerados, limparGerados, lerTudo, gravarChave, nomeLivre, arquivoConfig } from './nucleo.mjs';

const VERSAO = '1.0.0';
const args = process.argv.slice(2);
const PORTA = Number(valorArg('--porta') || process.env.DIARIOS_PORTA || 8787);
const HOST = '127.0.0.1';
const ABRIR = args.includes('--abrir');
const MAX_UPLOAD = 120 * 1024 * 1024;
const PASTAS_ESTATICAS = ['js/', 'css/', 'vendor/', 'assets/', 'modelos/'];
const CHAVES = /^cfg\.(tcema|dou|doema|domslz|global)$/;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.eml': 'message/rfc822',
};

function valorArg(nome) { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : null; }

const ORIGENS = new Set([`http://${HOST}:${PORTA}`, `http://localhost:${PORTA}`]);
const HOSTS = new Set([`${HOST}:${PORTA}`, `localhost:${PORTA}`]);

/* ------------------------------------------------------------ utilidades */

function json(res, status, obj) {
  const corpo = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(corpo);
}

function lerCorpo(req, limite = MAX_UPLOAD) {
  return new Promise((ok, falha) => {
    const partes = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > limite) { falha(Object.assign(new Error('Arquivo grande demais.'), { status: 413 })); req.destroy(); return; }
      partes.push(c);
    });
    req.on('end', () => ok(Buffer.concat(partes)));
    req.on('error', falha);
  });
}

async function lerJson(req) {
  const b = await lerCorpo(req, 2 * 1024 * 1024);
  try { return JSON.parse(b.toString('utf8') || '{}'); } catch { throw Object.assign(new Error('JSON inválido.'), { status: 400 }); }
}

/** O caminho pedido está dentro de uma das pastas permitidas? */
function dentroDe(caminho, ...pastas) {
  let real;
  try { real = fs.realpathSync(caminho); } catch { return null; }
  for (const p of pastas) {
    let base;
    try { base = fs.realpathSync(p); } catch { continue; }
    if (real === base || real.startsWith(base + path.sep)) return real;
  }
  return null;
}

function executar(cmd, lista) {
  return new Promise((ok) => {
    try {
      const p = spawn(cmd, lista, { stdio: 'ignore', detached: true });
      p.on('error', () => ok(false));
      p.on('spawn', () => { p.unref(); ok(true); });
    } catch { ok(false); }
  });
}

async function abrirComApp(alvo, { compartilhar = false, url = false } = {}) {
  if (url) return (await executar('termux-open-url', [alvo])) || (await executar('xdg-open', [alvo]));
  return (await executar('termux-open', compartilhar ? ['--send', alvo] : [alvo])) || (await executar('xdg-open', [alvo]));
}

/** Content-Disposition que força o download com o nome certo (acentos inclusive). */
function disposicao(nome) {
  const ascii = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]|["\\]/g, '_');
  const utf8 = encodeURIComponent(nome).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

function quando(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* --------------------------------------------------------------- rotas */

async function api(req, res, url) {
  const rota = url.pathname.slice('/api/'.length);
  const metodo = req.method;

  if (rota === 'info' && metodo === 'GET') {
    return json(res, 200, { servidor: 'diarios', versao: VERSAO, saida: pastaSaida(), downloads: pastaDownloads(), gerados: pastaGerados(), config: arquivoConfig(), termux: !!process.env.PREFIX?.includes('com.termux') });
  }

  if (rota.startsWith('config/')) {
    const chave = decodeURIComponent(rota.slice('config/'.length));
    if (!CHAVES.test(chave)) return json(res, 400, { erro: 'Chave desconhecida.' });
    if (metodo === 'GET') return json(res, 200, { valor: lerTudo()[chave] ?? null });
    if (metodo === 'PUT') {
      const { valor } = await lerJson(req);
      gravarChave(chave, valor);
      return json(res, 200, { ok: true });
    }
  }

  if (rota === 'salvar' && metodo === 'POST') {
    const dados = await lerCorpo(req);
    // cada arquivo numa subpasta própria: o download sai com o nome exato, sem "(2)"
    const id = `${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
    const dir = path.join(pastaGerados(), id);
    fs.mkdirSync(dir, { recursive: true });
    const destino = nomeLivre(dir, url.searchParams.get('nome') || 'arquivo');
    fs.writeFileSync(destino, dados);
    const nome = path.basename(destino);
    return json(res, 200, { caminho: destino, nome, url: `api/gerado/${id}/${encodeURIComponent(nome)}` });
  }

  if (rota.startsWith('gerado/') && (metodo === 'GET' || metodo === 'HEAD')) {
    const [id, ...resto] = rota.slice('gerado/'.length).split('/');
    let nome = '';
    try { nome = decodeURIComponent(resto.join('/')); } catch { /* inválido */ }
    const real = /^[a-z0-9]+$/.test(id) && nome && !/[\\/]/.test(nome) && dentroDe(path.join(pastaGerados(), id, nome), pastaGerados());
    if (!real) return json(res, 404, { erro: 'Arquivo não encontrado (gere de novo).' });
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(real).toLowerCase()] || 'application/octet-stream',
      'Content-Length': fs.statSync(real).size,
      'Content-Disposition': disposicao(nome),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (metodo === 'HEAD') { res.end(); return undefined; }
    fs.createReadStream(real).pipe(res);
    return undefined;
  }

  if (rota === 'abrir' && metodo === 'POST') {
    const { caminho, compartilhar } = await lerJson(req);
    const real = caminho && dentroDe(caminho, pastaGerados(), pastaSaida(), pastaDownloads());
    if (!real) return json(res, 403, { erro: 'Só abro arquivos da pasta de saída ou da pasta Download.' });
    return json(res, 200, { ok: await abrirComApp(real, { compartilhar: !!compartilhar }) });
  }

  if (rota === 'abrir-url' && metodo === 'POST') {
    const { url: alvo } = await lerJson(req);
    let u;
    try { u = new URL(alvo); } catch { return json(res, 400, { erro: 'Link inválido.' }); }
    if (!/^(https?|mailto):$/.test(u.protocol)) return json(res, 400, { erro: 'Só abro links http(s) e mailto.' });
    return json(res, 200, { ok: await abrirComApp(u.href, { url: true }) });
  }

  if (rota === 'recentes' && metodo === 'GET') {
    const pastas = [pastaDownloads()];
    const arquivos = [];
    for (const p of pastas) {
      let nomes = [];
      try { nomes = fs.readdirSync(p); } catch { continue; }
      for (const n of nomes) {
        if (!/\.(pdf|txt|md)$/i.test(n)) continue;
        const c = path.join(p, n);
        try { const s = fs.statSync(c); if (s.isFile()) arquivos.push({ nome: n, caminho: c, mtime: s.mtimeMs, quando: quando(s.mtimeMs), tamanho: s.size }); } catch { /* ignora */ }
      }
    }
    arquivos.sort((a, b) => b.mtime - a.mtime);
    return json(res, 200, { arquivos: arquivos.slice(0, 40) });
  }

  if (rota === 'arquivo' && metodo === 'GET') {
    const real = dentroDe(url.searchParams.get('caminho') || '', pastaDownloads(), pastaSaida());
    if (!real || !/\.(pdf|txt|md)$/i.test(real)) return json(res, 403, { erro: 'Arquivo fora das pastas permitidas.' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(real).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(real).pipe(res);
    return undefined;
  }

  if (rota === 'baixar' && metodo === 'GET') {
    let u;
    try { u = new URL(url.searchParams.get('url') || ''); } catch { return json(res, 400, { erro: 'Link inválido.' }); }
    if (!/^https?:$/.test(u.protocol)) return json(res, 400, { erro: 'Use um link http(s).' });
    const r = await fetch(u.href, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android) DiariosDosEscritorios/1.0' } });
    if (!r.ok) return json(res, 502, { erro: `O site respondeu ${r.status}.` });
    const dados = Buffer.from(await r.arrayBuffer());
    if (dados.length > MAX_UPLOAD) return json(res, 413, { erro: 'Arquivo grande demais.' });
    res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(dados);
    return undefined;
  }

  return json(res, 404, { erro: 'Rota desconhecida.' });
}

function estatico(req, res, url) {
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  if (rel === '' ) { res.writeHead(302, { Location: '/app.html' }); res.end(); return; }
  const permitido = rel === 'app.html' || PASTAS_ESTATICAS.some((p) => rel.startsWith(p));
  const alvo = path.resolve(RAIZ, rel);
  if (!permitido || !alvo.startsWith(RAIZ + path.sep)) { res.writeHead(404); res.end('Não encontrado'); return; }
  fs.stat(alvo, (err, s) => {
    if (err || !s.isFile()) { res.writeHead(404); res.end('Não encontrado'); return; }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(alvo).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      ...(rel === 'app.html' ? { 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://api.anthropic.com; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" } : {}),
    });
    fs.createReadStream(alvo).pipe(res);
  });
}

const servidor = http.createServer(async (req, res) => {
  try {
    // proteção contra DNS rebinding e contra outros sites chamando a API
    if (!HOSTS.has(req.headers.host || '')) { res.writeHead(421); res.end('Host não permitido'); return; }
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) {
      const origem = req.headers.origin;
      const sitio = req.headers['sec-fetch-site'];
      if ((origem && !ORIGENS.has(origem)) || (sitio && !['same-origin', 'none'].includes(sitio))) return json(res, 403, { erro: 'Origem não permitida.' });
      await api(req, res, url);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    estatico(req, res, url);
  } catch (e) {
    if (!res.headersSent) json(res, e.status || 500, { erro: e.message || 'Erro interno.' });
    else res.end();
  }
});

servidor.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.log(`A tela já está rodando em http://${HOST}:${PORTA}/app.html`);
    if (ABRIR) abrirComApp(`http://${HOST}:${PORTA}/app.html`, { url: true }).then(() => process.exit(0));
    else process.exit(0);
    return;
  }
  console.error(e.message);
  process.exit(1);
});

servidor.listen(PORTA, HOST, async () => {
  limparGerados();
  const endereco = `http://${HOST}:${PORTA}/app.html`;
  console.log(`\n  Diários dos escritórios — tela no ar\n  ${endereco}\n\n  O que a tela gera é baixado pelo navegador (pasta Download do celular).\n  Para encerrar: Ctrl+C (ou feche a sessão do Termux)\n`);
  if (ABRIR && !(await abrirComApp(endereco, { url: true }))) console.log('  Abra o endereço acima no navegador do celular.');
});
