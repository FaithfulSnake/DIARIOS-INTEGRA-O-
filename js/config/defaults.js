/* =============================================================================
 * defaults.js — configuração padrão de cada aba (o que buscar em cada diário)
 *
 * Tudo aqui é editável no "Configurar buscas" de cada aba. Estas listas vieram
 * das rotinas dos escritórios (skills relatorio-diario-tcema, fazer-dou-fanjas,
 * fazer-doe-ma-fanjas e fazer-dom-slz-fanjas). Restaurar o padrão volta a elas.
 * ========================================================================== */

export const VERSAO_CONFIG = 1;

const FANJAS_DESTINATARIOS = [
  'thamires@fanjas.com.br', 'yago@fanjas.com.br', 'marcos@fanjas.com.br', 'lucyane@fanjas.com.br',
  'mayara@fanjas.com.br', 'fabricio@fanjas.com.br', 'izabella@fanjas.com.br', 'gabriela@fanjas.com.br',
  'carlos@fanjas.com.br',
];

/* ------------------------------------------------------------------ TCE/MA */

export const TCEMA = {
  versao: VERSAO_CONFIG,
  escritorio: {
    nome: 'ADRIANA MATOS ADVOCACIA',
    subtitulo: 'Especializado em Direito Público e Defesa de Gestores',
    fonteUrl: 'https://site.tce.ma.gov.br/',
  },
  // 1. Advogados do escritório — processo em que figurem como procurador constituído ENTRA sozinho
  advogados: [
    { nome: 'Adriana Santos Matos', oab: 'OAB/MA 18.101', tratamento: 'Dra.', variantes: ['Adriana Matos', 'OAB/MA 18.101', 'OAB/MA 18101'] },
    { nome: 'Adriana Matos Sociedade Individual', oab: 'CNPJ 48.592.616/0001-25', tratamento: '', variantes: ['48.592.616/0001-25', '48592616000125'] },
    { nome: 'Bruna Raquel Silva Machado', oab: 'OAB/MA 27.432', tratamento: 'Dra.', variantes: ['OAB/MA 27.432', 'OAB/MA 27432'] },
    { nome: 'Whesley Nunes', oab: '', tratamento: 'Dr.', variantes: [] },
  ],
  // Advogados que assinam junto mas NÃO estão no parâmetro: só sinalizar na conversa
  sinalizar: [
    { nome: 'Gilson Alves Barros', obs: 'OAB/MA 7.492 — não está no parâmetro; sinalizar se aparecer sozinho' },
    { nome: 'Fabiana Borgneth Silva Antunes', obs: 'OAB/MA 10.611 — não está no parâmetro' },
    { nome: 'Barros Fernandes & Borgneth Advogados Associados', obs: 'não está no parâmetro' },
  ],
  // 2. Municípios da carteira — TODA ocorrência entra (terceira porta), mesmo com responsável desconhecido
  municipios: [
    { nome: 'Alto Alegre do Maranhão', variantes: [] },
    { nome: 'Barreirinhas', variantes: [] },
    { nome: 'Buritirana', variantes: [] },
    { nome: 'Capinzal do Norte', variantes: [] },
    { nome: 'Conceição do Lago-Açu', variantes: ['Conceição do Lago Açu', 'Conceição do Lago-Acu'] },
    { nome: 'Cururupu', variantes: [] },
    { nome: 'Dom Pedro', variantes: [] },
    { nome: 'Esperantinópolis', variantes: [] },
    { nome: 'Gonçalves Dias', variantes: [] },
    { nome: 'Itinga do Maranhão', variantes: ['Itinga'] },
    { nome: 'João Lisboa', variantes: [] },
    { nome: 'Lago da Pedra', variantes: [] },
    { nome: 'Lago Verde', variantes: [] },
    { nome: 'Lagoa Grande do Maranhão', variantes: ['Lagoa Grande'] },
    { nome: 'Montes Altos', variantes: [] },
    { nome: 'Olinda Nova do Maranhão', variantes: ['Olinda Nova'] },
    { nome: 'Pedreiras', variantes: [] },
    { nome: 'Peritoró', variantes: ['Peritoro'] },
    { nome: 'Pinheiro', variantes: [] },
    { nome: 'Presidente Dutra', variantes: [] },
    { nome: 'Presidente Sarney', variantes: [] },
    { nome: 'Presidente Vargas', variantes: [] },
    { nome: 'Primeira Cruz', variantes: [] },
    { nome: 'Riachão', variantes: [] },
    { nome: 'São Benedito do Rio Preto', variantes: [] },
    { nome: 'São Francisco do Brejão', variantes: [] },
    { nome: 'São João Batista', variantes: [] },
    { nome: 'São José de Ribamar', variantes: [] },
    { nome: 'São Raimundo do Doca Bezerra', variantes: [] },
    { nome: 'Senador La Rocque', variantes: ['Senador La Roque'] },
    { nome: 'Sítio Novo', variantes: [] },
    { nome: 'Sucupira do Norte', variantes: [] },
    { nome: 'Trizidela do Vale', variantes: [] },
    { nome: 'Turilândia', variantes: [] },
    { nome: 'Vila Nova dos Martírios', variantes: [] },
    { nome: 'Vitória do Mearim', variantes: [] },
  ],
  // 3. Gestores em mandato / 4. Ex-gestores — situacao: 'atual' | 'ex' | 'acompanhamento'
  gestores: [
    { ente: 'PM Lago da Pedra', nome: 'Maura Jorge Alves de Melo', variantes: ['Maura Jorge Alves de Melo Ribeiro'], cargo: 'Prefeita', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Cururupu', nome: 'Aldo Luís Borges Lopes', variantes: [], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM São Benedito do Rio Preto', nome: 'Wallas Gonçalves Rocha', variantes: [], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Sucupira do Norte', nome: 'Marcony da Silva dos Santos', variantes: [], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM São João Batista', nome: 'Emerson Lívio Soares Pinto', variantes: [], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Lago Verde', nome: 'Alex Cruz Almeida', variantes: [], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Lagoa Grande do Maranhão', nome: 'Francisco Neres Moreira Policarpo', variantes: [], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Turilândia', nome: 'José Paulo Dantas Silva Neto', variantes: [], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Esperantinópolis', nome: 'Simone Vargas Carneiro de Lima', variantes: [], cargo: 'Prefeita', mandatos: '2025/2028', situacao: 'atual' },
    { ente: 'PM Riachão', nome: 'Joana Paula Coelho de Oliveira', variantes: [], cargo: 'Prefeita', mandatos: '2025/2028', situacao: 'atual' },
    { ente: 'PM Dom Pedro', nome: 'Ailton Mota dos Santos', variantes: [], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Presidente Sarney', nome: 'Alberto Gilson Moraes de Sousa', variantes: [], cargo: 'Prefeito', mandatos: '2025/2028', situacao: 'atual' },
    { ente: 'PM Presidente Dutra', nome: 'Raimundo Alves Carvalho', variantes: [], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Trizidela do Vale', nome: 'Deibson Pereira Freitas', variantes: [], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Itinga do Maranhão', nome: 'Leny Paula Firmino Aguiar', variantes: [], cargo: 'Prefeita', mandatos: '2025/2028', situacao: 'atual' },
    { ente: 'PM Buritirana', nome: 'Tony Brandão dos Santos Sousa', variantes: ['Tonisley'], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Sítio Novo', nome: 'Antonio Coelho Rodrigues', variantes: [], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM São Francisco do Brejão', nome: 'Edinalva Brandão Gonçalves', variantes: [], cargo: 'Prefeita', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Montes Altos', nome: 'Domingos Pinheiro Cirqueira', variantes: [], cargo: 'Prefeito', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Capinzal do Norte', nome: 'Abnadar de Sousa Pereira', variantes: [], cargo: 'Prefeito', mandatos: '2025/2028', situacao: 'atual' },
    { ente: 'PM Pedreiras', nome: 'Vanessa dos Prazeres Santos', variantes: [], cargo: 'Prefeita', mandatos: '2021/2024 – 2025/2028', situacao: 'atual' },
    { ente: 'PM Senador La Rocque', nome: 'Bartolomeu Gomes Alves', variantes: [], cargo: 'Prefeito', mandatos: '2025/2028', situacao: 'atual' },
    { ente: 'CM Sítio Novo', nome: 'Leonel Sigmar dos Reis', variantes: [], cargo: 'Presidente da Câmara', mandatos: '', situacao: 'atual' },
    { ente: 'CM João Lisboa', nome: 'Ronnie Von Luis Rodrigues', variantes: [], cargo: 'Presidente da Câmara', mandatos: '', situacao: 'atual' },
    { ente: 'CM Riachão', nome: 'Wanderson Moreira Soares', variantes: [], cargo: 'Presidente da Câmara', mandatos: '', situacao: 'atual' },
    { ente: 'CM Montes Altos', nome: 'Reginaldo Lima Alves', variantes: [], cargo: 'Presidente da Câmara', mandatos: '', situacao: 'atual' },
    { ente: 'CM Vila Nova dos Martírios', nome: 'Josemar Rodrigues da Silva', variantes: [], cargo: 'Presidente da Câmara', mandatos: '', situacao: 'atual' },
    { ente: 'CM Buritirana', nome: 'Solimar de Sousa Nascimento', variantes: [], cargo: 'Presidente da Câmara', mandatos: '', situacao: 'atual' },
    { ente: 'CM Cururupu', nome: 'Antonio Carlos de Jesus Silva', variantes: [], cargo: 'Presidente da Câmara', mandatos: '', situacao: 'atual' },
    { ente: 'CM Presidente Vargas', nome: 'Elailton Abreu Freitas', variantes: [], cargo: 'Presidente da Câmara', mandatos: '', situacao: 'atual' },
    { ente: 'CM Itinga do Maranhão', nome: 'Mauramalia Rejane dos Santos Neves Queiroz', variantes: [], cargo: 'Presidente da Câmara', mandatos: '', situacao: 'atual' },
    { ente: 'PM São José de Ribamar', nome: 'Júlio César de Souza Matos', variantes: [], cargo: 'Prefeito', mandatos: '', situacao: 'acompanhamento' },
    { ente: 'PM Pinheiro', nome: 'Carlos André Costa Silva', variantes: [], cargo: 'Prefeito', mandatos: '', situacao: 'atual' },
    { ente: 'PM Peritoró', nome: 'Josué Pinho da Silva Júnior', variantes: ['Josué Pinho da Silva Junior'], cargo: 'Prefeito', mandatos: '2025/2028', situacao: 'atual' },
    // ex-gestores
    { ente: 'PM Itinga do Maranhão', nome: 'Francisco Valbert Ferreira de Queiroz', variantes: [], cargo: 'ex-Prefeito', mandatos: '', situacao: 'ex' },
    { ente: 'PM Esperantinópolis', nome: 'Aluísio Carneiro Filho', variantes: [], cargo: 'ex-Prefeito', mandatos: '2017/2020 – 2021/2024', situacao: 'ex' },
    { ente: 'PM Capinzal do Norte', nome: 'André Pereira da Silva', variantes: [], cargo: 'ex-Prefeito', mandatos: '2017/2020 – 2021/2024', situacao: 'ex' },
    { ente: 'PM Barreirinhas', nome: 'Amilcar Gonçalves Rocha', variantes: [], cargo: 'ex-Prefeito', mandatos: '2021/2024', situacao: 'ex' },
    { ente: 'PM Sítio Novo', nome: 'João Carvalho dos Reis', variantes: [], cargo: 'ex-Prefeito', mandatos: '', situacao: 'ex' },
    { ente: 'PM João Lisboa', nome: 'Vilson Soares Ferreira', variantes: ['Vilson Soares Ferreira Lima'], cargo: 'ex-Prefeito', mandatos: '2021/2024', situacao: 'ex' },
    { ente: 'PM Olinda Nova do Maranhão', nome: 'Wemeterio Weba Filho', variantes: [], cargo: 'ex-Prefeito', mandatos: '', situacao: 'ex' },
    { ente: 'PM Nova Olinda do Maranhão', nome: 'Iracy Mendonça Weba', variantes: [], cargo: 'ex-Prefeita', mandatos: '', situacao: 'ex' },
    { ente: 'PM Vitória do Mearim', nome: 'Dóris de Fátima Ribeiro Pearce', variantes: ['Dóris de Fátima'], cargo: 'ex-Prefeita', mandatos: '', situacao: 'ex' },
    { ente: 'PM São Raimundo do Doca Bezerra', nome: 'Seliton Miranda de Melo', variantes: ['Seltom Miranda de Melo'], cargo: 'ex-Prefeito', mandatos: '', situacao: 'ex' },
    { ente: 'PM Gonçalves Dias', nome: 'Antônio Soares da Sena', variantes: ['Antônio Soares de Sena'], cargo: 'ex-Prefeito', mandatos: '', situacao: 'ex' },
    { ente: 'CM Itinga do Maranhão', nome: 'Fabiano Alves Bezerra', variantes: [], cargo: 'ex-Presidente da Câmara', mandatos: '', situacao: 'ex' },
    { ente: 'PM Primeira Cruz', nome: 'Ronilson Araújo Silva', variantes: [], cargo: 'ex-Prefeito', mandatos: '', situacao: 'ex' },
    { ente: 'CM Primeira Cruz', nome: 'Márcio Araújo Silva', variantes: [], cargo: 'ex-Presidente da Câmara', mandatos: '', situacao: 'ex' },
  ],
  // Responsáveis que NÃO constam da lista mas têm advogado do escritório constituído (entram, com marcador vermelho)
  responsaveisPorAdvogado: [
    { nome: 'Nilsilene Santana Ribeiro Almeida', ente: 'PM Alto Alegre do Maranhão', cargo: 'Prefeita', situacao: 'atual', obs: 'Dra. Adriana Santos Matos constituída (Procs. 1095/2024 e 3066/2025)' },
  ],
  // 5. Processos monitorados por número — só entram SE saírem
  processos: [
    { numero: '3403/2025', ente: 'CM Conceição do Lago-Açu', obs: 'monitoramento permanente — se sair, informar no relatório', permanente: true },
    { numero: '2748/2021', ente: 'Gabinete do Prefeito de Primeira Cruz — Ronilson Araújo Silva', obs: 'PCA de Governo, exercício 2020, relator Antonio Blecaute Costa Barbosa', permanente: false },
    { numero: '3410/2025', ente: 'CM Dom Pedro — Rosângela Nogueira da Silva', obs: '', permanente: false },
    { numero: '4866/2025', ente: 'CM Dom Pedro — Ademar Bezerra Lima Junior', obs: '', permanente: false },
    { numero: '349/2023', ente: '', obs: '', permanente: false },
    { numero: '3148/2025', ente: 'Gabinete do Prefeito de Capinzal do Norte — André Pereira da Silva', obs: 'PCA de Governo, exercício 2024. Dra. Adriana constituída.', permanente: false },
  ],
  // 6. Armadilhas de busca já verificadas (quase-acertos que NÃO são nossos)
  armadilhas: [
    { aparece: 'Creginaldo Rodrigues de Assis', naoConfundir: 'Reginaldo Lima Alves (CM Montes Altos)' },
    { aparece: 'Câmara Municipal de Fortaleza dos Nogueiras', naoConfundir: 'Rosângela Nogueira da Silva' },
    { aparece: 'Alberto Carlos Pereira Junior', naoConfundir: 'Alberto Gilson Moraes de Sousa' },
    { aparece: 'Márcio Dias Pontes', naoConfundir: 'Márcio Araújo Silva' },
    { aparece: 'Jonatas Cirqueira Andrada', naoConfundir: 'Domingos Pinheiro Cirqueira' },
    { aparece: 'Maria Aparecida Cirqueira', naoConfundir: 'Domingos Pinheiro Cirqueira' },
    { aparece: 'Florimar Pinheiro Bastos', naoConfundir: 'Município de Pinheiro' },
    { aparece: 'Mayco Murilo Pinheiro', naoConfundir: 'Município de Pinheiro' },
    { aparece: 'Johnns Pinheiro Soares', naoConfundir: 'Município de Pinheiro' },
    { aparece: 'Idenilce Souza Mendonça', naoConfundir: 'Iracy Mendonça Weba' },
    { aparece: 'Julio Cesar Mendonca Correa', naoConfundir: 'Júlio César de Souza Matos' },
    { aparece: 'Alto Alegre do Pindaré', naoConfundir: 'Alto Alegre do Maranhão' },
  ],
  // Sobrenomes comuns excluídos da segunda passada por token raro
  sobrenomesComuns: ['SANTOS', 'SILVA', 'SOUSA', 'SOUZA', 'COSTA', 'ALVES', 'PEREIRA', 'RODRIGUES', 'FERREIRA', 'CARVALHO', 'MOREIRA', 'GOMES', 'RIBEIRO', 'OLIVEIRA'],
  // Palavras que marcam uma ocorrência de município como "forte" (ente, não sobrenome)
  palavrasEnte: ['MUNICIPIO', 'PREFEITURA', 'CAMARA', 'FUNDO', 'SECRETARIA', 'GABINETE', 'INSTITUTO', 'PREFEITO', 'PREFEITA', 'VEREADOR', '/MA', 'ENTE', 'ORGAO', 'UNIDADE'],
  // Buscas personalizadas (acrescente o que quiser monitorar)
  buscas: [],
  email: {
    assunto: 'Relatório Diário TCE/MA — {DATA}',
    corpo: 'Prezadas (os) Drs,\n\nSegue o relatório diário de hoje.\n\n{OBS}À disposição.\n\nAtenciosamente,',
    destinatarios: [],
  },
  nomeArquivo: {
    relatorio: 'RELATORIO_DIARIO_TCEMA_{DD_MM_AAAA}.docx',
    pauta: 'INFORMATIVO_DE_PAUTA_{N}a_SESSAO_ORDINARIA_PLENO_{DD-MM-AAAA}.docx',
  },
};

/* --------------------------------------------------------------------- DOU */

export const DOU = {
  versao: VERSAO_CONFIG,
  escritorio: { nome: 'Fanjas Advogados' },
  fonte: { url: 'https://www.in.gov.br/servicos/diario-oficial-da-uniao', nomeArquivo: '{AAAA.MM.DD} DOU.pdf',
    pastas: [
      { rotulo: 'Pasta DOU (SharePoint)', url: 'https://fanjasadvogados.sharepoint.com/:f:/s/operacional/IgBXs4-OD7ULQ43Uz-lZJNGFASrDGpUeqm_KWuNf4lQwtxE?e=0rCfcv' },
    ] },
  // Clientes monitoradas — busca achatada (sem espaços/acentos) por razão social e raiz do CNPJ
  clientes: [
    { nome: 'G5 SOLUÇÕES LOGÍSTICA E TRANSPORTES LTDA', cnpj: '11.056.737/0001-42', variantes: ['G5 SOLUCOES', 'G5 SOLUCAO', '11056737', '1105673700014'], alertaImediato: true },
  ],
  // Padrão fraco: "G5" solto gera ruído (G5 do grupo dos cinco, siglas) — reportado como "possível", com contexto
  alvosFracos: [
    { rotulo: 'G5 solto (conferir)', regex: '\\bG\\s*[-.]?\\s*5\\b' },
  ],
  // Homônimos já vistos que NÃO são a cliente — conferir sempre o CNPJ
  homonimos: [
    { nome: 'Ponta Negra Soluções Logísticas e Transportes Ltda.', cnpj: '06.522.265/0001-36' },
  ],
  orgaosPauta: [
    { rotulo: 'DRJ', regex: 'DELEGACIA DE JULGAMENTO DA RECEITA FEDERAL DO BRASIL\\s*\\d+' },
    { rotulo: 'CARF', regex: 'CONSELHO ADMINISTRATIVO DE RECURSOS FISCAIS' },
  ],
  buscas: [],
  assuntos: {
    pautaComMencao: 'DOU {DATA} – Diário publicado com matéria relevante (MENÇÃO G5 – PAUTA DE JULGAMENTO)',
    pautaSemMencao: 'DOU {DATA} – Diário publicado com matéria relevante (PAUTA DE JULGAMENTO – SEM MENÇÃO G5)',
    semPauta: 'DOU {DATA} – Diário publicado sem matéria relevante',
    naoPublicado: 'DOU – {DATA} - DIÁRIO NÃO PUBLICADO',
    emAtraso: 'DOU – {DATA} - DIÁRIO PUBLICADO EM ATRASO',
  },
  linhas: {
    semMencao: 'Sem menções à G5 Soluções Logística e Transportes Ltda. (CNPJ 11.056.737/0001-42) nesta edição.',
    comMencao: '**Menção à G5 Soluções Logística e Transportes Ltda. (CNPJ 11.056.737/0001-42) nesta edição:** {ONDE}',
    naoPublicado: '[Anexar o print da tela mostrando a data e o horário do acesso. Nada mais no corpo.]',
  },
  destinatarios: FANJAS_DESTINATARIOS,
  transcreverPautas: true,
  removerObservacoes: true,
};

/* ------------------------------------------------------------------ DOE MA */

export const DOEMA = {
  versao: VERSAO_CONFIG,
  escritorio: { nome: 'Fanjas Advogados' },
  fonte: { url: 'https://www.diariooficial.ma.gov.br/', nomeArquivo: '{AAAA.MM.DD} DOE MA.pdf',
    caminho: 'Serviços → Consulta de Acervo → caderno EXECUTIVO → mês → ano → Baixar → Assinar Caderno',
    pastas: [
      { rotulo: 'Pasta 03. Diário Oficial', url: 'https://fanjasadvogados.sharepoint.com/:f:/s/operacional/IgCQZkHe9EDhRKe2RwEHUceWAfPcpPqRY89zCUNUq60v85k?e=zDgUgk' },
      { rotulo: 'Pasta DOE (ano/mês)', url: 'https://fanjasadvogados.sharepoint.com/:f:/s/operacional/IgBZjfS2Fe17Qa5cw2UZ0XHPAa7vWMQLhMNzSbzHBAtkM-0?e=i7sNTz' },
    ] },
  clientes: [
    { nome: 'VIACOM NEXT GENERATION COMUNICAÇÃO LTDA', cnpj: '', variantes: ['VIACOM NEXT GENERATION', 'VIACOM', 'NEXT GENERATION COMUNICACAO'], alertaImediato: true },
    { nome: 'NORTE REFRIGERAÇÃO LTDA', cnpj: '', variantes: ['NORTE REFRIGERACAO', 'NORTE REFRIG'], alertaImediato: true },
  ],
  // Sinais de pauta do TARF
  termosPauta: [
    { rotulo: 'TARF', termo: 'TARF' },
    { rotulo: 'PAUTA DE JULGAMENTO', termo: 'PAUTA DE JULGAMENTO' },
    { rotulo: 'CÂMARA JULGADORA', termo: 'CAMARA JULGADORA' },
    { rotulo: 'RECURSO VOLUNTÁRIO', termo: 'RECURSO VOLUNTARIO' },
    { rotulo: 'RECURSO DE OFÍCIO', termo: 'RECURSO DE OFICIO' },
    { rotulo: 'AUTO DE INFRAÇÃO', termo: 'AUTO DE INFRACAO' },
    { rotulo: 'PRIMEIRA INSTÂNCIA DO TARF', termo: 'PRIMEIRA INSTANCIA DO TARF' },
    { rotulo: 'CONSELHEIRO', termo: 'CONSELHEIRO' },
  ],
  // Termos fiscais monitorados
  termosFiscais: [
    { rotulo: 'CERTIFICADO DE RECONHECIMENTO DE CRÉDITO FISCAL', termo: 'RECONHECIMENTO DE CREDITO FISCAL', alerta: 'alto' },
    { rotulo: 'CRÉDITO FISCAL', termo: 'CREDITO FISCAL', alerta: 'normal' },
    { rotulo: 'RICMS', termo: 'RICMS', alerta: 'normal' },
    { rotulo: 'Anexo 1.4 do RICMS', termo: 'ANEXO 1.4', alerta: 'alto' },
    { rotulo: 'REDUÇÃO DA BASE DE CÁLCULO', termo: 'REDUCAO DA BASE DE CALCULO', alerta: 'alto' },
    { rotulo: 'BASE DE CÁLCULO', termo: 'BASE DE CALCULO', alerta: 'normal' },
    { rotulo: 'ICMS', termo: 'ICMS', alerta: 'normal' },
    { rotulo: 'SEFAZ / Secretaria de Estado da Fazenda', termo: 'SECRETARIA DE ESTADO DA FAZENDA', alerta: 'normal' },
    { rotulo: 'SEFAZ', termo: 'SEFAZ', alerta: 'normal' },
    { rotulo: 'IPVA', termo: 'IPVA', alerta: 'normal' },
  ],
  // Títulos de atos normativos do Executivo (conferir um a um: ato CITADO não é ato PUBLICADO)
  atos: [
    { rotulo: 'Medida Provisória', regex: '^\\s*MEDIDA PROVIS[ÓO]RIA N[º°.]?\\s*[\\d.]+' },
    { rotulo: 'Lei / Lei Complementar', regex: '^\\s*LEI(?: COMPLEMENTAR)? N[º°.]?\\s*[\\d.]+' },
    { rotulo: 'Decreto', regex: '^\\s*DECRETO N[º°.]?\\s*[\\d.]+' },
    { rotulo: 'Portaria GABIN', regex: '^\\s*PORTARIA N[º°.]?\\s*[\\d.]+\\s*[-–]\\s*GABIN' },
  ],
  buscas: [],
  assuntos: {
    comPauta: 'DOE MA {DATA} – Diário publicado com matéria relevante (PAUTA DE JULGAMENTO)',
    semPauta: 'DOE MA {DATA} – Diário publicado sem matéria relevante',
    naoPublicado: 'DOE MA – {DATA} - DIÁRIO NÃO PUBLICADO',
    emAtraso: 'DOE MA – {DATA} - DIÁRIO PUBLICADO EM ATRASO',
  },
  linhas: {
    comPauta: 'Houve pauta de julgamento do TARF nesta edição.',
    semPauta: 'Sem pauta de julgamento do TARF nesta edição.',
    clientesNao: 'Sem menção à VIACOM NEXT GENERATION COMUNICAÇÃO LTDA e à NORTE REFRIGERAÇÃO LTDA, e nenhuma ocorrência de certificado de reconhecimento de crédito fiscal ou de alteração do Anexo 1.4 do RICMS.',
    clientesSim: '**ATENÇÃO: {CLIENTES} listada(s) nesta edição — ver destaque abaixo. Avisar Mayara/Lucyane pelo canal direto.**',
    semSefaz: 'A edição não traz atos da Secretaria de Estado da Fazenda.',
    atraso: 'Edição nº {EDICAO}, de {DATA_EXTENSO}, não publicada na data e disponibilizada no acervo do DOEMA somente em {DATA_ACESSO}.',
    naoPublicado: '[Anexar o print da tela do Acervo de Publicações do DOEMA, com o filtro EXECUTIVO/mês/ano visível, a tabela vazia e o relógio do sistema mostrando data e hora do acesso. Nada mais no corpo.]',
  },
  destinatarios: FANJAS_DESTINATARIOS,
  avisoImediato: 'Cliente em pauta é urgência: falar imediatamente com a Mayara/Lucyane pelo canal direto, além do e-mail.',
};

/* ----------------------------------------------------------------- DOM SLZ */

export const DOMSLZ = {
  versao: VERSAO_CONFIG,
  escritorio: { nome: 'Fanjas Advogados' },
  fonte: { url: 'https://diariooficial.saoluis.ma.gov.br/', nomeArquivo: '{AAAA.MM.DD} DOM SLZ.pdf',
    pastas: [
      { rotulo: 'Pasta DOM (SharePoint)', url: 'https://fanjasadvogados.sharepoint.com/:f:/s/operacional/IgBf8u7YlEE4QJZGHoB39PewAR2ly_56oGv3eRShx90Vinw?e=9NVuEz' },
    ] },
  // Clientes do escritório com interesse no TARF/SEMFAZ — complete razão social, CNPJ e inscrição municipal
  clientes: [
    { nome: 'FACAM', cnpj: '', inscricaoMunicipal: '', variantes: ['FACAM'], alertaImediato: true, obs: 'Completar razão social, CNPJ e inscrição municipal' },
    { nome: 'LABORO – CENTRO EDUCACIONAL', cnpj: '', inscricaoMunicipal: '', variantes: ['LABORO CENTRO EDUCACIONAL', 'LABORO'], alertaImediato: true, obs: 'Completar CNPJ e inscrição municipal' },
  ],
  termosTarf: [
    { rotulo: 'TARF', termo: 'TARF' },
    { rotulo: 'PAUTA DE JULGAMENTO', termo: 'PAUTA DE JULGAMENTO' },
    { rotulo: 'ACÓRDÃO', termo: 'ACORDAO' },
    { rotulo: 'RECURSO VOLUNTÁRIO', termo: 'RECURSO VOLUNTARIO' },
    { rotulo: 'RECURSO DE OFÍCIO', termo: 'RECURSO DE OFICIO' },
    { rotulo: 'CONSELHEIRO RELATOR', termo: 'CONSELHEIRO RELATOR' },
    { rotulo: 'AUTORIDADE JULGADORA DE PRIMEIRA INSTÂNCIA', termo: 'AUTORIDADE JULGADORA DE PRIMEIRA INSTANCIA' },
    { rotulo: 'CÂMARA DO TARF', termo: 'CAMARA DO TARF' },
    { rotulo: 'SEMFAZ', termo: 'SEMFAZ' },
    { rotulo: 'EDITAL DE NOTIFICAÇÃO (SAF/SEMFAZ)', termo: 'EDITAL DE NOTIFICACAO' },
  ],
  buscas: [],
  assuntos: {
    comPauta: 'DOM SLZ {DATA} – Diário publicado com matéria relevante (PAUTA DE JULGAMENTO)',
    semPauta: 'DOM SLZ {DATA} – Diário publicado sem matéria relevante',
    naoPublicado: 'DOM SLZ – {DATA} - DIÁRIO NÃO PUBLICADO',
    emAtraso: 'DOM SLZ – {DATA} - DIÁRIO PUBLICADO EM ATRASO',
  },
  linhas: {
    semMateria: 'Sem pauta de julgamento nem acórdãos do TARF nesta edição.',
    clientesNao: 'Nenhum cliente do escritório listado na pauta.',
    clientesSim: '**ATENÇÃO: {CLIENTES} listado(s) na pauta — avisar Mayara/Lucyane pelo canal direto para tomada de providências.**',
    naoPublicado: '[Anexar o print da tela mostrando a data e o horário do acesso. Nada mais no corpo.]',
  },
  destinatarios: FANJAS_DESTINATARIOS,
  avisoImediato: 'Cliente na pauta é urgência: falar imediatamente com a Mayara/Lucyane para tomada de providências, além do e-mail.',
};

/* ------------------------------------------------------------------ global */

export const GLOBAL = {
  versao: VERSAO_CONFIG,
  pdf: { modo: 'colunas' },
  ia: { chave: '', modelo: 'claude-opus-5-5', esforco: 'medium', ativa: false },
  tema: 'auto',
};

export const PADROES = { tcema: TCEMA, dou: DOU, doema: DOEMA, domslz: DOMSLZ, global: GLOBAL };
