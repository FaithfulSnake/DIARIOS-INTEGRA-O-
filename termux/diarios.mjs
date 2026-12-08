#!/usr/bin/env node
/* =============================================================================
 * diarios — versão Termux (linha de comando + menu)
 *
 *   diarios                      menu
 *   diarios tela                 abre a tela completa no navegador do celular
 *   diarios recente [N]          analisa os N PDFs mais recentes da pasta Download (padrão 4)
 *   diarios analisar <arq…>      analisa os arquivos (reconhece cada diário sozinho)
 *       --tipo tcema|dou|doema|domslz   força o diário
 *       --data DD.MM.AAAA               data da edição (se o PDF não trouxer)
 *       --atraso DD.MM.AAAA             publicado em atraso; data em que foi disponibilizado
 *       --sem-arquivos                  não grava .eml / PDF / .docx
 *   diarios naopublicado <dou|doema|domslz|todos> [--data DD.MM.AAAA]
 *   diarios onde                 mostra as pastas usadas
 *
 * Mostra só o que importa: alertas, ASSUNTO, CORPO e onde ficaram os arquivos.
 * ========================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  DIARIOS, TIPOS, analisarLote, analisarArquivos, resumo, gravarSaidas, pastaDownloads, pastaSaida, arquivoConfig,
} from './nucleo.mjs';
import { formatar } from '../js/core/datas.js';
import { textoPuro } from '../js/core/email.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const cor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (n) => (s) => (cor ? `\x1b[${n}m${s}\x1b[0m` : String(s));
const negrito = c('1'); const vermelho = c('1;31'); const verde = c('32'); const amarelo = c('33'); const azul = c('1;34'); const cinza = c('2');

/* --------------------------------------------------------- utilidades */

function opcoes(lista) {
  const op = { _: [] };
  for (let i = 0; i < lista.length; i++) {
    const a = lista[i];
    if (a === '--sem-arquivos') op.semArquivos = true;
    else if (a === '--tipo') op.tipo = lista[++i];
    else if (a === '--data') op.data = lista[++i];
    else if (a === '--atraso') { op.situacao = 'emAtraso'; op.dataAcesso = lista[++i]; }
    else op._.push(a);
  }
  if (op.tipo && !DIARIOS.includes(op.tipo)) throw new Error(`--tipo deve ser um de: ${DIARIOS.join(', ')}`);
  return op;
}

function temComando(cmd) { return spawnSync('sh', ['-c', `command -v ${cmd}`], { stdio: 'ignore' }).status === 0; }

function copiar(texto) {
  if (temComando('termux-clipboard-set')) { const r = spawnSync('termux-clipboard-set', [], { input: texto }); return r.status === 0; }
  return false;
}

function abrir(caminho, compartilhar = false) {
  if (temComando('termux-open')) { spawn('termux-open', compartilhar ? ['--send', caminho] : [caminho], { stdio: 'ignore', detached: true }).unref(); return true; }
  return false;
}

function pdfsRecentes(n) {
  const dir = pastaDownloads();
  let nomes = [];
  try { nomes = fs.readdirSync(dir); } catch { return []; }
  return nomes.filter((x) => /\.(pdf|txt|md)$/i.test(x))
    .map((x) => { const p = path.join(dir, x); return { p, t: fs.statSync(p).mtimeMs }; })
    .sort((a, b) => b.t - a.t).slice(0, n).map((x) => x.p);
}

function linha(titulo) {
  const largura = Math.min(process.stdout.columns || 60, 72);
  const t = ` ${titulo} `;
  return azul(`━━${t}${'━'.repeat(Math.max(2, largura - t.length - 2))}`);
}

function recuar(txt, n = 2) { return String(txt).split('\n').map((l) => ' '.repeat(n) + l).join('\n'); }

/* ------------------------------------------------------------ exibição */

function mostrar(a, saidas, { corpoInteiro = false } = {}) {
  const r = a.resultado;
  const data = r.data ? formatar(r.data, 'DD.MM.AAAA') : 'sem data';
  console.log('\n' + linha(`${TIPOS[a.tipo].rotulo} · ${data}`));
  for (const l of resumo(a.tipo, r)) console.log(/⚠/.test(l) ? vermelho(l) : l);
  for (const av of r.avisos || []) if (/CLIENTE|URG|data da edição/i.test(av)) console.log(amarelo(`⚠ ${av}`));
  console.log(`\n${negrito('ASSUNTO')}\n${recuar(a.email.assunto)}`);
  const corpo = textoPuro(a.email.corpo);
  const linhas = corpo.split('\n');
  const max = corpoInteiro ? Infinity : 14;
  console.log(`\n${negrito('CORPO')}\n${recuar(linhas.slice(0, max).join('\n'))}${linhas.length > max ? cinza(`\n  … (+${linhas.length - max} linhas — completo no .eml / "copiar corpo")`) : ''}`);
  if (saidas?.length) {
    console.log(`\n${negrito('ARQUIVOS')}`);
    for (const s of saidas) console.log(`  ${verde('✔')} ${s.rotulo}: ${s.caminho}`);
  }
  if (a.tipo === 'tcema') console.log(amarelo('\n  O relatório do TCE/MA precisa de redação (Natureza/Responsável/Situação): revise na tela ("diarios tela").'));
}

async function analisarECortar(caminhos, op) {
  process.stdout.write(cinza(`Lendo ${caminhos.length} arquivo(s)…`));
  const { analises, naoReconhecidos } = await analisarLote(caminhos, {
    ...op,
    onProgress: (n, t) => process.stdout.write(cinza(`\rLendo… página ${n}/${t}   `)),
  });
  process.stdout.write('\r' + ' '.repeat(40) + '\r');
  const resultados = [];
  for (const a of analises) {
    const saidas = op.semArquivos ? [] : await gravarSaidas(a, a.caminhos);
    mostrar(a, saidas);
    resultados.push({ a, saidas });
  }
  for (const n of naoReconhecidos) console.log(amarelo(`\n⚠ ${path.basename(n.caminho)}: ${n.motivo}. Use --tipo para dizer qual diário é.`));
  if (resultados.length === 1 && copiar(textoPuro(resultados[0].a.email.corpo))) console.log(verde('\n  ✔ Corpo copiado para a área de transferência.'));
  return resultados;
}

/* --------------------------------------------------------------- tela */

function tela() {
  const p = spawn(process.execPath, [path.join(AQUI, 'servidor.mjs'), '--abrir'], { stdio: 'inherit' });
  return new Promise((ok) => p.on('exit', ok));
}

/* --------------------------------------------------------------- menu */

async function menu() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const pergunta = async (q) => (await rl.question(q)).trim();
  try {
    for (;;) {
      console.log(`\n${azul('Diários dos escritórios')} ${cinza('— TCE/MA · DOU · DOE MA · DOM SLZ')}\n`);
      console.log(`  ${negrito('1')}  Abrir a tela completa (recomendado)`);
      console.log(`  ${negrito('2')}  Analisar os PDFs mais recentes da pasta Download`);
      console.log(`  ${negrito('3')}  Escolher arquivos da pasta Download`);
      console.log(`  ${negrito('4')}  Diário não publicado (DOU / DOE MA / DOM SLZ)`);
      console.log(`  ${negrito('5')}  Onde ficam os arquivos`);
      console.log(`  ${negrito('0')}  Sair\n`);
      const op = await pergunta('Escolha: ');
      if (op === '0' || op === '' || /^s(air)?$/i.test(op)) return;
      if (op === '1') { rl.pause(); await tela(); rl.resume(); continue; }
      if (op === '2' || op === '3') {
        let arqs;
        if (op === '2') {
          const n = Number(await pergunta('Quantos arquivos (Enter = 4)? ')) || 4;
          arqs = pdfsRecentes(n);
        } else {
          const lista = pdfsRecentes(20);
          if (!lista.length) { console.log(amarelo('Nenhum PDF/TXT na pasta Download.')); continue; }
          lista.forEach((p, i) => console.log(`  ${negrito(String(i + 1).padStart(2))}  ${path.basename(p)}`));
          const esc = await pergunta('\nNúmeros separados por espaço (ex.: 1 3): ');
          arqs = esc.split(/[\s,;]+/).map(Number).filter((n) => n >= 1 && n <= lista.length).map((n) => lista[n - 1]);
        }
        if (!arqs.length) { console.log(amarelo('Nenhum arquivo escolhido.')); continue; }
        const res = await analisarECortar(arqs, {});
        await acoes(res, pergunta);
        continue;
      }
      if (op === '4') {
        console.log('\n  1 DOU   2 DOE MA   3 DOM SLZ   4 os três');
        const q = await pergunta('Qual? ');
        const tipos = { 1: ['dou'], 2: ['doema'], 3: ['domslz'], 4: ['dou', 'doema', 'domslz'] }[q];
        if (!tipos) continue;
        const data = await pergunta('Data da edição (Enter = hoje, ou DD.MM.AAAA): ');
        const res = [];
        for (const t of tipos) {
          const a = await analisarArquivos([], { tipo: t, situacao: 'naoPublicado', data: data || undefined });
          const saidas = await gravarSaidas(a, []);
          mostrar(a, saidas);
          res.push({ a, saidas });
        }
        console.log(amarelo('\n  Anexe o print da tela com data e hora do acesso. Nada mais no corpo.'));
        await acoes(res, pergunta);
        continue;
      }
      if (op === '5') onde();
    }
  } finally { rl.close(); }
}

async function acoes(res, pergunta) {
  if (!res.length) return;
  for (;;) {
    console.log(`\n${negrito('O que fazer agora?')}`);
    res.forEach(({ a }, i) => console.log(`  ${negrito(`${i + 1}a`)} copiar assunto  ${negrito(`${i + 1}c`)} copiar corpo  ${negrito(`${i + 1}e`)} abrir e-mail  ${negrito(`${i + 1}v`)} ver corpo inteiro   ${cinza(TIPOS[a.tipo].rotulo)}`));
    console.log(`  ${negrito('t')}  abrir a tela para editar   ${negrito('Enter')} voltar ao menu`);
    const q = (await pergunta('> ')).toLowerCase();
    if (!q) return;
    if (q === 't') { await tela(); continue; }
    const m = /^(\d+)([acev])$/.exec(q);
    const item = m && res[Number(m[1]) - 1];
    if (!item) continue;
    const { a, saidas } = item;
    if (m[2] === 'a') console.log(copiar(a.email.assunto) ? verde('✔ Assunto copiado.') : a.email.assunto);
    if (m[2] === 'c') console.log(copiar(textoPuro(a.email.corpo)) ? verde('✔ Corpo copiado.') : textoPuro(a.email.corpo));
    if (m[2] === 'v') console.log('\n' + textoPuro(a.email.corpo));
    if (m[2] === 'e') {
      const eml = saidas.find((s) => /\.eml$/i.test(s.caminho));
      if (eml && abrir(eml.caminho, true)) console.log(verde('✔ Escolha o app de e-mail (Outlook) para abrir o rascunho.'));
      else console.log(eml ? eml.caminho : 'Sem .eml gravado.');
    }
  }
}

function onde() {
  console.log(`\n  PDFs lidos de:      ${pastaDownloads()}`);
  console.log(`  Arquivos gerados:   ${pastaSaida()}`);
  console.log(`  Configurações:      ${arquivoConfig()}  ${cinza('(as mesmas da tela)')}`);
}

/* ------------------------------------------------------------- partida */

async function principal() {
  const [cmd, ...resto] = process.argv.slice(2);
  if (!cmd || cmd === 'menu') return menu();
  if (cmd === 'tela' || cmd === 'abrir') return tela();
  if (cmd === 'onde') return onde();
  if (cmd === 'ajuda' || cmd === '-h' || cmd === '--help') {
    const txt = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(2, 17).map((l) => l.replace(/^ \* ?/, '')).join('\n');
    console.log(txt);
    return undefined;
  }
  const op = opcoes(resto);
  if (cmd === 'recente') {
    const arqs = pdfsRecentes(Number(op._[0]) || 4);
    if (!arqs.length) throw new Error(`Nenhum PDF/TXT em ${pastaDownloads()}.`);
    await analisarECortar(arqs, op);
    return undefined;
  }
  if (cmd === 'analisar') {
    if (!op._.length) throw new Error('Diga qual arquivo: diarios analisar arquivo.pdf');
    for (const f of op._) if (!fs.existsSync(f)) throw new Error(`Arquivo não encontrado: ${f}`);
    await analisarECortar(op._.map((f) => path.resolve(f)), op);
    return undefined;
  }
  if (cmd === 'naopublicado' || cmd === 'nao-publicado') {
    const alvo = op._[0] || 'todos';
    const tipos = alvo === 'todos' ? ['dou', 'doema', 'domslz'] : [alvo];
    for (const t of tipos) {
      if (!['dou', 'doema', 'domslz'].includes(t)) throw new Error('Use: diarios naopublicado dou|doema|domslz|todos');
      const a = await analisarArquivos([], { tipo: t, situacao: 'naoPublicado', data: op.data });
      mostrar(a, op.semArquivos ? [] : await gravarSaidas(a, []));
    }
    return undefined;
  }
  throw new Error(`Comando desconhecido: ${cmd}. Veja "diarios ajuda".`);
}

principal().catch((e) => { console.error(vermelho(`✖ ${e.message}`)); process.exit(1); });
