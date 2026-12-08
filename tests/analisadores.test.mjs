import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { documentoDeTexto } from '../js/core/texto.js';
import { PADROES } from '../js/config/defaults.js';
import { analisarTcema } from '../js/diarios/tcema.js';
import { analisarDou, transcreverPauta } from '../js/diarios/dou.js';
import { analisarDoema } from '../js/diarios/doema.js';
import { analisarDomslz } from '../js/diarios/domslz.js';

const ler = (n) => documentoDeTexto(fs.readFileSync(new URL(`./fixtures/${n}.txt`, import.meta.url), 'utf8'), { nome: n });

test('TCE/MA: três portas, marcadores, token raro, armadilha, processo monitorado e pauta', () => {
  const r = analisarTcema(ler('tcema'), PADROES.tcema);
  const porProc = Object.fromEntries(r.entradas.map((e) => [e.processo, e]));
  assert.equal(r.data.d, 29); assert.equal(r.data.m, 7);
  assert.ok(porProc['1062/2024'], 'Lagoa Grande entra pelo gestor');
  assert.equal(porProc['1062/2024'].marcador, '', 'gestor da lista dispensa marcador');
  assert.match(porProc['8289/2025'].marcador, /MUNICÍPIO DA CARTEIRA/, 'São Francisco do Brejão entra pelo município, com marcador de verificação');
  assert.match(porProc['1095/2024'].marcador, /NÃO ESTÁ NA LISTA.*ADRIANA SANTOS MATOS/, 'Alto Alegre entra pelo advogado');
  assert.ok(porProc['4111/2024'], 'Seltom (grafia do diário) entra pela variante');
  assert.equal(porProc['4111/2024'].exGestor, true, 'ex-gestor marcado');
  assert.equal(porProc['1062/2024'].exGestor, false);
  assert.ok(porProc['3403/2025'], 'processo monitorado entra');
  assert.ok(r.ocorrencias.some((o) => o.armadilha && /Reginaldo/.test(o.armadilha)) || !r.ocorrencias.some((o) => o.rotulo === 'Reginaldo Lima Alves'), 'Creginaldo não vira Reginaldo');
  assert.ok(r.pauta, 'pauta detectada');
  assert.equal(r.pauta.numero, '25');
  assert.deepEqual(r.pauta.nossos.map((x) => x.processo), ['3115/2025'], 'só Pedreiras é nosso na pauta; IPREV fica fora');
  assert.match(r.email.assunto, /Relatório Diário TCE\/MA — 29\/07\/2026/);
});

test('DOU: menção à G5 achatada, homônimo, pautas DRJ e CARF, assunto', () => {
  const r = analisarDou(ler('dou'), PADROES.dou);
  assert.ok(r.cliente.achados.length > 0, 'G5 com palavra quebrada é achada');
  assert.equal(r.cliente.homonimos.length, 1, 'Ponta Negra sinalizado como homônimo');
  assert.equal(r.pautas.length, 2);
  assert.match(r.pautas[0].orgao, /RECEITA FEDERAL DO BRASIL 06/);
  assert.equal(r.pautas[0].totalItens, 2);
  assert.equal(r.pautas[1].totalItens, 2, 'CARF com os dois itens');
  assert.equal(r.pautas[1].turma, null, 'CARF não herda a turma da DRJ');
  assert.doesNotMatch(transcreverPauta(r.pautas[1]), /RESOLU/, 'último item não engole o ato seguinte');
  assert.match(r.email.assunto, /^DOU 01\.09\.2026 – Diário publicado com matéria relevante \(MENÇÃO G5 – PAUTA DE JULGAMENTO\)$/);
  const tr = transcreverPauta(r.pautas[0]);
  assert.match(tr, /Relator\(a\): MARIA ISABEL STEINHERZ HIPPERT/);
  assert.doesNotMatch(tr, /OBSERVA/, 'bloco de observações fica fora');
  const np = analisarDou(ler('dou'), PADROES.dou, { situacao: 'naoPublicado' });
  assert.equal(np.email.assunto, 'DOU – 01.09.2026 - DIÁRIO NÃO PUBLICADO');
});

test('DOE MA: pauta TARF integral, cliente em pauta, MP e Portaria GABIN, assunto', () => {
  const r = analisarDoema(ler('doema'), PADROES.doema);
  assert.equal(r.edicao, '158');
  assert.equal(r.pautas.length, 1);
  assert.equal(r.pautas[0].numero, '55/2026');
  assert.equal(r.pautas[0].itens.length, 2);
  assert.match(r.pautas[0].itens[1].recorrente, /VIACOM/);
  assert.ok(r.clientes.find((c) => /VIACOM/.test(c.nome)).naPauta, 'Viacom dentro da pauta');
  assert.ok(r.atos.some((a) => /MEDIDA PROVIS/.test(a.titulo) && /Parcelamento/.test(a.ementa)));
  assert.ok(r.atos.some((a) => /313/.test(a.titulo)));
  assert.equal(r.email.assunto, 'DOE MA 01.09.2026 – Diário publicado com matéria relevante (PAUTA DE JULGAMENTO)');
  assert.match(r.email.corpo, /^2026\.09\.01 DOE MA\.pdf/);
  assert.match(r.email.corpo, /PAUTA DE JULGAMENTO Nº 55\/2026 - TARF/);
  assert.doesNotMatch(r.email.corpo, /SÃO LUÍS, 14 DE AGOSTO/, 'corte no fim da pauta');
});

test('DOM SLZ: acórdão e pauta do TARF, cliente na pauta, decreto fora', () => {
  const r = analisarDomslz(ler('domslz'), PADROES.domslz);
  assert.equal(r.edicao, '206');
  assert.equal(r.acordaos.length, 1);
  assert.equal(r.pautas.length, 1);
  assert.ok(r.clientes.some((c) => /LABORO/.test(c.nome) && c.naPauta));
  assert.equal(r.email.assunto, 'DOM SLZ 01.09.2026 – Diário publicado com matéria relevante (PAUTA DE JULGAMENTO)');
  assert.match(r.email.corpo, /Destaco:/);
  assert.doesNotMatch(r.email.corpo, /DECRETO/, 'ato fora do TARF não entra');
  assert.match(r.email.corpo, /ATENÇÃO: LABORO/);
});
