/* =============================================================================
 * domslz.js — Diário Oficial do Município de São Luís → e-mail diário do Fanjas
 *
 * O TARF/SEMFAZ é o alvo: pauta de julgamento, acórdãos das Câmaras e editais
 * de notificação da SAF/SEMFAZ quando envolverem cliente. Nada mais entra.
 * ========================================================================== */

import { norm, buscarLinhas, buscarAchatado, executarBusca, colapsar } from '../core/texto.js';
import { detectarData, lerDataExtenso } from '../core/datas.js';
import { preencher, varsData, tirarLixo, juntarBloco } from './comum.js';

const LIXO_DOM = [
  /^S[ÃA]O LU[ÍI]S\s*\/\s*MA\s*\*/i,
  /^ANO\s+[CLXVI]+\s*\*\s*N\.?[º°]/i,
  /^DI[ÁA]RIO OFICIAL DO MUNIC[ÍI]PIO/i,
];
const RE_PAUTA = /PAUTA\s+DE\s+JULGAMENTO\s+N\.?[º°]?\s*(\d+\s*\/\s*\d{4})/iu;
const RE_ACORDAO = /^\s*AC[ÓO]RD[ÃA]O\s+N\.?[º°]?\s*([\d.\/-]+)/iu;
const RE_EDITAL = /^\s*EDITAL\s+DE\s+NOTIFICA[ÇC][ÃA]O/iu;
const RE_TITULO = /^\s*(PORTARIA|DECRETO|LEI|EXTRATO|ATA|AVISO|TERMO|CONTRATO|RESOLU[ÇC][ÃA]O|EDITAL|AC[ÓO]RD[ÃA]O|PAUTA|SECRETARIA MUNICIPAL|GABINETE|ERRATA|INSTRU[ÇC][ÃA]O|ORDEM DE SERVI[ÇC]O)\b/iu;

function cortarBloco(doc, i, max = 250) {
  let fim = Math.min(doc.linhas.length, i + max);
  // o bloco termina no próximo título de ato (portaria, decreto, outro acórdão, outra pauta…)
  for (let j = i + 2; j < fim; j++) {
    if (RE_TITULO.test(doc.linhas[j].texto)) { fim = j; break; }
  }
  const brutas = doc.linhas.slice(i, fim).map((l) => l.texto);
  return { fim, texto: juntarBloco(tirarLixo(brutas, LIXO_DOM)) };
}

export function extrairMateriaTarf(doc) {
  const pautas = [], acordaos = [], editais = [];
  const g = (texto, re) => { const x = re.exec(texto); return x ? colapsar(x[1]) : ''; };
  for (let i = 0; i < doc.linhas.length; i++) {
    const t = doc.linhas[i].texto;
    let m;
    if ((m = RE_PAUTA.exec(t))) {
      const { fim, texto } = cortarBloco(doc, i, 400);
      const cab = colapsar(texto.slice(0, 900));
      const itens = texto.split(/\n(?=\s*(?:\d+\s*[.)-]\s*)?(?:Processo|Recurso|RELATOR|Conselheiro))/i).slice(1).map((parte) => ({
        processo: g(parte, /Processo(?:\s+SEI)?\s+n\.?[º°]?\s*([\d.\-/]+)/i),
        recorrente: g(parte, /Recorrente\s*:\s*(.+)/i),
        recorrido: g(parte, /Recorrid[oa]\s*:\s*(.+)/i),
        relator: g(parte, /(?:Conselheir[oa]\s+)?Relator[a]?\s*:\s*(.+)/i),
      }));
      pautas.push({ numero: m[1].replace(/\s+/g, ''), p: doc.linhas[i].p, linha: i, fim, camara: g(cab, /((?:PRIMEIRA|SEGUNDA|1[ªA]|2[ªA])\s+C[ÂA]MARA)/iu), sessao: g(cab, /(\d{1,2}\s+de\s+\p{L}+\s+de\s+\d{4}[^.]{0,40})/iu), itens, texto });
      i = fim - 1;
    } else if ((m = RE_ACORDAO.exec(t))) {
      const { fim, texto } = cortarBloco(doc, i, 200);
      acordaos.push({
        numero: m[1], p: doc.linhas[i].p, linha: i, fim, texto,
        processo: g(texto, /Processo(?:\s+SEI)?\s*(?:n\.?[º°]?)?\s*[:.]?\s*([\d.\-/]+)/i),
        notificacao: g(texto, /(?:Notifica[çc][ãa]o|Auto\s+de\s+Infra[çc][ãa]o)\s*(?:n\.?[º°]?)?\s*[:.]?\s*([\d.\-/]+)/iu),
        recorrente: g(texto, /Recorrente\s*:\s*(.+)/i),
        recorrido: g(texto, /Recorrid[oa]\s*:\s*(.+)/i),
        cnpj: g(texto, /CNPJ\s*(?:n\.?[º°]?)?\s*[:.]?\s*([\d.\/-]+)/i),
        inscricao: g(texto, /Inscri[çc][ãa]o\s+Municipal\s*(?:n\.?[º°]?)?\s*[:.]?\s*([\d.\-/]+)/iu),
        relator: g(texto, /Conselheir[oa]\s+Relator[a]?\s*:\s*(.+)/i),
        ementa: g(texto, /EMENTA\s*[:.]?\s*([\s\S]+?)(?=\n\s*(?:ACORDAM|Vistos|DECIS[ÃA]O|$))/iu),
      });
      i = fim - 1;
    } else if (RE_EDITAL.test(t) && /SAF|SEMFAZ|FAZENDA/i.test(doc.linhas.slice(i, i + 6).map((l) => l.texto).join(' '))) {
      const { fim, texto } = cortarBloco(doc, i, 150);
      editais.push({ p: doc.linhas[i].p, linha: i, fim, texto, titulo: colapsar(t) });
      i = fim - 1;
    }
  }
  return { pautas, acordaos, editais };
}

export function analisarDomslz(doc, cfg, opt = {}) {
  const cabeca = doc.paginas.slice(0, 2).join('\n');
  const data = opt.data || lerDataExtenso(cabeca) || detectarData(cabeca) || null;
  const mEd = /N\.?[º°]\s*(\d+)\s*\*?\s*ISSN/iu.exec(cabeca) || /ANO\s+[CLXVI]+\s*\*\s*N\.?[º°]\s*(\d+)/iu.exec(cabeca);
  const situacao = opt.situacao || 'publicado';
  const r = { tipo: 'domslz', data, edicao: mEd ? mEd[1] : '', situacao, pautas: [], acordaos: [], editais: [], clientes: [], sinais: [], personalizadas: [], avisos: [] };
  if (situacao !== 'naoPublicado') {
    const mat = extrairMateriaTarf(doc);
    r.pautas = mat.pautas; r.acordaos = mat.acordaos; r.editais = mat.editais;
    for (const t of cfg.termosTarf || []) {
      const hits = buscarLinhas(doc, t.termo);
      if (hits.length) r.sinais.push({ rotulo: t.rotulo, total: hits.length, hits: hits.slice(0, 8) });
    }
    const dentro = (i, lista) => lista.some((b) => i >= b.linha && i < b.fim);
    for (const c of cfg.clientes || []) {
      const termos = [...new Set([c.nome, c.cnpj, c.inscricaoMunicipal, ...(c.variantes || [])].filter(Boolean))];
      const hits = [];
      for (const t of termos) for (const h of buscarAchatado(doc, t, { contexto: 260 })) hits.push({ termo: t, p: h.p, i: h.i, trecho: h.trecho });
      const v = new Set();
      const unicos = hits.filter((h) => { const k = `${h.p}|${h.i}`; if (v.has(k)) return false; v.add(k); return true; });
      if (!unicos.length) continue;
      r.clientes.push({
        nome: c.nome, alertaImediato: !!c.alertaImediato,
        naPauta: unicos.some((h) => dentro(h.i, r.pautas)), emAcordao: unicos.some((h) => dentro(h.i, r.acordaos)), emEdital: unicos.some((h) => dentro(h.i, r.editais)),
        hits: unicos,
      });
    }
    // editais só entram quando envolvem cliente
    for (const e of r.editais) e.incluir = r.clientes.some((c) => c.hits.some((h) => h.i >= e.linha && h.i < e.fim));
    for (const b of cfg.buscas || []) r.personalizadas.push(...executarBusca(doc, b));
    if (!r.pautas.length && r.sinais.some((s) => /PAUTA/i.test(s.rotulo))) r.avisos.push('Há o termo "PAUTA DE JULGAMENTO" na edição, mas nenhum cabeçalho "PAUTA DE JULGAMENTO N.º …/…" foi reconhecido. Confira as páginas indicadas.');
    for (const c of r.clientes) if (c.alertaImediato && (c.naPauta || c.emAcordao || c.emEdital)) r.avisos.push(`CLIENTE EM MATÉRIA DO TARF/SEMFAZ: ${c.nome}. ${cfg.avisoImediato || ''}`);
  }
  r.email = montarEmailDomslz(cfg, r, opt);
  r.resumo = { pautas: r.pautas.length, acordaos: r.acordaos.length, editais: r.editais.filter((e) => e.incluir).length, clientes: r.clientes.length };
  return r;
}

export function montarEmailDomslz(cfg, r, opt = {}) {
  const vars = { ...varsData(r.data), EDICAO: r.edicao || '___' };
  const A = cfg.assuntos || {};
  const temPauta = r.pautas.length > 0;
  let assunto;
  if (r.situacao === 'naoPublicado') assunto = A.naoPublicado;
  else if (r.situacao === 'emAtraso') assunto = A.emAtraso;
  else if (temPauta) assunto = A.comPauta;
  else assunto = A.semPauta;
  assunto = preencher(assunto || '', vars);
  const anexo = preencher(cfg.fonte?.nomeArquivo || '{AAAA.MM.DD} DOM SLZ.pdf', vars);
  const L = [];
  if (r.situacao === 'naoPublicado') {
    L.push(cfg.linhas?.naoPublicado || '');
  } else {
    L.push(anexo, '');
    if (r.situacao === 'emAtraso') L.push(`Edição n.º ${r.edicao || '___'}, não publicada na data e disponibilizada somente em ${opt.dataAcesso || '__.__.____'}.`, '');
    const blocos = [];
    for (const p of r.pautas) blocos.push(p.texto);
    for (const a of r.acordaos) blocos.push(a.texto);
    for (const e of r.editais) if (e.incluir) blocos.push(e.texto);
    for (const d of opt.destaquesExtras || []) if (d && d.trim()) blocos.push(d.trim());
    if (blocos.length) { L.push('Destaco:', ''); L.push(blocos.join('\n\n')); }
    else L.push(cfg.linhas?.semMateria || 'Sem pauta de julgamento nem acórdãos do TARF nesta edição.');
    if (temPauta) {
      L.push('');
      const cl = r.clientes.filter((c) => c.naPauta);
      L.push(cl.length ? preencher(cfg.linhas?.clientesSim || '', { CLIENTES: cl.map((c) => c.nome).join(' e ') }) : (cfg.linhas?.clientesNao || ''));
    }
  }
  return { para: cfg.destinatarios || [], assunto, corpo: L.join('\n').replace(/\n{3,}/g, '\n\n').trim(), anexo };
}
