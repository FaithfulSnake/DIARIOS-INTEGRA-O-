// Leitor do TCE/MA no formato real do Diário Oficial Eletrônico (sumário → órgão → tipo → publicação).
// O diário de teste é fictício, mas copia a diagramação das edições reais (out.–dez./2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { documentoDeTexto } from '../js/core/texto.js';
import { separarPublicacoes, lerRotulo, semDocumento } from '../js/diarios/tcema-estrutura.js';
import { analisarTcema, municipioComoEnte } from '../js/diarios/tcema.js';
import { PADROES } from '../js/config/defaults.js';

const doc = documentoDeTexto(fs.readFileSync(new URL('./fixtures/tcema-real.txt', import.meta.url), 'utf8'));
const est = separarPublicacoes(doc);
const r = analisarTcema(doc, PADROES.tcema);
const entrada = (proc) => r.entradas.find((e) => e.processo === proc);

test('sumário vira seções: órgão + tipo, na ordem do diário', () => {
  assert.deepEqual(est.regioes.map((g) => `${g.orgao}/${g.tipo}`), [
    'Pleno/Pauta', 'Pleno/Acórdão', 'Pleno/Decisão', 'Presidência/Portaria', 'Gabinete dos Relatores/Edital de Citação', 'Secretaria de Fiscalização/Alertas',
  ]);
});

test('cada publicação sai separada, com processo e decisório próprios', () => {
  const procs = est.publicacoes.map((p) => p.processo || p.numeroAto.slice(0, 22));
  assert.deepEqual(procs, ['2966/2021', '2933/2022', '5342/2021', '3374/2025', '4648/2025', '8438/2021',
    'PORTARIA TCE/MA N.º 10', 'PORTARIA Nº 1005, DE 1', '6150/2026', 'ALERTA Nº06/2026']);
  const rec = est.publicacoes.find((p) => p.processo === '5342/2021');
  assert.equal(rec.numeroAto, 'ACÓRDÃO PL-TCE Nº 836/2026', 'não confunde com o acórdão recorrido do cabeçalho');
  assert.equal(rec.campos.recorrido, 'Acórdão PL-TCE nº 757/2025');
  assert.match(rec.advogados[0], /Bruna Raquel Silva Machado \(OAB\/MA nº 27\.432\) e Outro Advogado \(OAB\/MA nº 15\.548\)/, 'linha de continuação junta');
  assert.match(rec.dispositivo, /^acordam em: I – conhecer do recurso/);
  const ed = est.publicacoes.find((p) => p.processo === '6150/2026');
  assert.equal(ed.numeroAto, 'EDITAL DE CITAÇÃO', 'GCONS + EDITAL + Processo SPE nº = uma publicação só');
  assert.equal(ed.campos.entidade, 'Município de Turilândia - MA');
});

test('rodapé/cabeçalho de página no meio da publicação não quebra os campos', () => {
  const p = est.publicacoes.find((x) => x.processo === '5342/2021');
  assert.ok(!/Página 2 de 4/.test(p.texto), 'moldura fora do texto da publicação');
});

test('pauta: itens numerados, relator do grupo e advogados', () => {
  assert.equal(est.pautas.length, 1);
  assert.equal(est.pautas[0].numero, '40');
  const it = est.publicacoes[0];
  assert.equal(it.item, 1);
  assert.equal(it.relatorGrupo, 'Conselheiro Beltrano de Souza');
  assert.equal(it.advogados.length, 2);
  assert.equal(r.pauta.numero, '40');
  assert.deepEqual(r.pauta.nossos.map((x) => x.processo), ['2966/2021'], 'entra na pauta pela Dra. Adriana');
});

test('entradas: acerta o que é nosso e separa o que é só parecido', () => {
  assert.ok(entrada('5342/2021').incluir, 'Senador La Rocque (gestor + Dra. Bruna)');
  assert.equal(entrada('5342/2021').decisorio, 'ACÓRDÃO PL-TCE Nº 836/2026');
  assert.equal(entrada('5342/2021').titulo, 'MUNICÍPIO DE SENADOR LA ROCQUE/MA');
  assert.ok(entrada('4648/2025').incluir, 'CM Primeira Cruz (ex-presidente da carteira)');
  assert.equal(entrada('4648/2025').responsavel, 'Márcio Araújo Silva — Exercício 2024', 'sem CPF');
  assert.ok(!entrada('3374/2025'), 'Sucupira do Riachão não é Riachão');
  assert.ok(!entrada('8438/2021'), 'Pinheiro sobrenome (Mayco Murilo Pinheiro) não é o município');
  assert.ok(entrada('6150/2026').incluir, 'edital de citação de Turilândia');
  const port = r.entradas.find((e) => /1008/.test(e.titulo));
  assert.ok(port && port.incluir, 'portaria do recesso entra como ato do Tribunal');
  assert.ok(!r.entradas.some((e) => /1005/.test(e.titulo)), 'portaria de diárias não entra');
  const alerta = r.entradas.find((e) => /ALERTA/.test(e.titulo));
  assert.ok(alerta && alerta.incluir, 'alerta com municípios da carteira');
  assert.match(alerta.situacaoOriginal, /Barreirinhas/);
  assert.match(alerta.situacaoOriginal, /Pedreiras/);
  assert.ok(!/Balsas:/.test(alerta.situacaoOriginal), 'Balsas não é carteira');
  const pauta = r.entradas.find((e) => e.processo === '2966/2021');
  assert.ok(pauta.naPauta && !pauta.incluir, 'item de pauta vai para o informativo, não para o relatório');
});

test('município como ente × pedaço de outro nome', () => {
  const d = documentoDeTexto([
    'Entidade: Câmara Municipal de Sucupira do Riachão/MA',
    'Entidade: Prefeitura Municipal de Riachão/MA',
    'Responsável: Mayco Murilo Pinheiro',
    'PREFEITURA MUNICIPAL ESPERANTINÓPOLIS Elevado 87,79%',
    'Fundo Municipal de Saúde de Pinheiro',
    'Ente: Peritoró',
  ].join('\n'));
  assert.equal(municipioComoEnte(d, 0, 'Riachão'), false);
  assert.equal(municipioComoEnte(d, 1, 'Riachão'), true);
  assert.equal(municipioComoEnte(d, 2, 'Pinheiro'), false);
  assert.equal(municipioComoEnte(d, 3, 'Esperantinópolis'), true);
  assert.equal(municipioComoEnte(d, 4, 'Pinheiro'), true);
  assert.equal(municipioComoEnte(d, 5, 'Peritoró'), true);
});

test('rótulos e limpeza de CPF', () => {
  assert.deepEqual(lerRotulo('Natureza do processo: Representação'), ['natureza', 'Representação']);
  assert.deepEqual(lerRotulo('REPRESENTANTE(S) LEGAL(IS): Não há.'), ['advogado', 'Não há.']);
  assert.deepEqual(lerRotulo('Procuradores/Advogados constituídos: Fulano'), ['advogado', 'Fulano']);
  assert.equal(lerRotulo('Vistos, relatados e discutidos estes autos: blá'), null);
  assert.equal(semDocumento('Márcio Araújo Silva, CPF nº 051.592.903-46'), 'Márcio Araújo Silva');
  assert.equal(semDocumento('Iracy Mendonca Weba (351.514.123-53).'), 'Iracy Mendonca Weba');
});

test('desempenho: edição de 8 mil linhas em menos de 2 s', () => {
  const grande = documentoDeTexto(Array(40).fill(fs.readFileSync(new URL('./fixtures/tcema-real.txt', import.meta.url), 'utf8').split('SUMÁRIO')[1]).join('\n'));
  const t0 = Date.now();
  analisarTcema(grande, PADROES.tcema);
  assert.ok(Date.now() - t0 < 2000);
});
