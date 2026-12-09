# Grifo

**Diários oficiais lidos, grifados e prontos para enviar.** Faz o trabalho diário com quatro diários oficiais, nas regras de cada escritório, e **prova cada achado**: mostra a página do diário de onde saiu, grifada.

| Aba | Diário | Escritório | O que sai |
|---|---|---|---|
| **TCE/MA** | Diário Oficial Eletrônico do TCE/MA | Adriana Matos Advocacia | Relatório Diário (.docx, Garamond 12, timbrado, OBS. em vermelho), Informativo de Pauta (.docx), Informativo individual ao gestor (.docx) e e-mail de envio |
| **DOU** | Diário Oficial da União | Fanjas Advogados | E-mail com assunto padronizado, menção à G5 (onde aparece) e as pautas da DRJ/CARF transcritas |
| **DOE MA** | Diário Oficial do Estado do Maranhão | Fanjas Advogados | E-mail com pauta do TARF transcrita, clientes, atos do Executivo no "Destaco:" |
| **DOM SLZ** | Diário Oficial do Município de São Luís | Fanjas Advogados | E-mail com pauta e acórdãos do TARF/SEMFAZ, cliente na pauta |

Duas versões, a mesma tela e o mesmo motor:

- **Extensão do navegador** (Chrome, Edge, Brave — computador).
- **Termux** (Android): a tela abre no navegador do celular, servida pelo próprio aparelho, e há um comando `grifo` com menu que devolve só o que importa (alertas, assunto, corpo e arquivos). O comando antigo `diarios` continua funcionando.

## Como funciona

1. **Jogue os PDFs no Início** — um ou os quatro de uma vez. Cada arquivo é **reconhecido pelo cabeçalho** (ISSN, "Diário Oficial Eletrônico", "ANO CXX Nº … SÃO LUÍS", "SÃO LUÍS/MA * … ISSN 2764-8958"…), mesmo com nome de arquivo qualquer, vai para a sua aba e já sai analisado. Várias partes do mesmo diário (ex.: seções do DOU) viram uma edição só.
2. **Painel do dia**: para cada diário, o assunto pronto, os alertas (cliente em pauta, menção à G5, publicação da carteira) e botões de copiar assunto/corpo e baixar o `.eml`.
3. **Tudo é editável** dentro da aba: entradas do relatório (título, marcador vermelho, processo, natureza, responsável, situação, OBS., ex-gestor, ordem), jurisprudências, retificação, informativo de pauta, atos que entram no "Destaco:", destaques extras, destinatários, assunto e corpo.
4. **Saídas**: `.docx` do TCE/MA; `.eml` (rascunho do Outlook, `X-Unsent`) **com o anexo dentro** — o PDF da edição já com o nome padrão (`AAAA.MM.DD DOU.pdf`…) ou o Relatório Diário; copiar o corpo formatado (cola com negrito no Outlook); abrir no app de e-mail.

Se você soltar um PDF na aba errada, ela avisa ("parece ser do DOU") e leva para a aba certa com um toque.

## Conferência no diário (a prova da análise)

Botão **Conferir** no painel, **Conferir no diário** em cada aba e **Ver no diário** em cada entrada/pauta/ato. Abre uma janela com:

- **Menu do diário** (TCE/MA, DOU, DOE MA, DOM SLZ) e **menu do item** — tudo o que foi para o e-mail/relatório, o que pede conferência e o que ficou de fora de propósito (homônimo, ato não marcado, item de pauta que vai no Informativo). ‹ › ou as setas do teclado andam entre os itens.
- **A página do PDF** de onde o item saiu, com **grifo amarelo** no que foi encontrado (nome, município, processo, título, decisório, cabeçalho da pauta) e **colchete vermelho** na margem do começo ao fim da publicação (âmbar = conferir; cinza = de fora). Páginas vizinhas a um toque. No celular abre ampliado na coluna da publicação.
- **Editar / excluir ali mesmo**: marcar ou desmarcar o que entra, editar título/processo/Situação/OBS. da entrada do TCE/MA, remover do relatório, editar título/ementa do ato do DOE MA. Ao fechar, a aba e o e-mail já estão atualizados.
- **Separação das publicações (TCE/MA)**: liga o contorno numerado de cada publicação da edição (com processo e decisório próprios); toque numa delas para ver ou **adicionar ao relatório** o que a busca não pegou.
- **PDF grifado**: baixa só as páginas do item, grifadas (o texto continua selecionável), ou **Todos os usados** num PDF só. No TCE/MA o nome segue o padrão do escritório — `GRIFADO_DOE_29_07_2026_LAGOA_GRANDE_DO_MARANHAO_PROC_1062-2024_DECISAO_PL-TCE_467-2026.pdf`, `GRIFADO_DOE_29_07_2026_PAUTA_25a_SESSAO_PLENO_05-08-2026.pdf` — e o `.eml` do relatório já leva **um PDF grifado por publicação** junto com o Relatório Diário (dá para desligar na aba).

### Regras de cada diário (resumo do que a análise faz)

- **TCE/MA** — três portas de entrada: gestor/ex-gestor da carteira (com as grafias do diário), advogado do escritório como procurador e município da carteira (entra sempre; se o responsável não é nosso, marcador vermelho para verificar). Processos monitorados por número, armadilhas conhecidas (quase-acertos que não são nossos), 2ª passada por sobrenome raro, nomes da carteira fora de bloco de processo, pauta de sessão com os processos da carteira. Só os 4 campos; nunca relata ausência.
- **DOU** — busca "colada" da G5 (atravessa nome quebrado e CNPJ com pontuação), homônimos sinalizados (Ponta Negra), "G5" solto só para conferir, pautas da DRJ e do CARF reordenadas pelo número do item com itens faltando apontados, assunto com o traço no lugar certo, corpo sem saudação e sem o bloco de OBSERVAÇÕES.
- **DOE MA** — "matéria relevante" = pauta do TARF, e só; pauta transcrita integralmente; clientes (VIACOM, NORTE REFRIGERAÇÃO) com aviso de urgência; MP, Lei, Decreto e Portaria GABIN listados para marcar (título + ementa); termos fiscais (crédito fiscal, limite de transferência de ICMS de exportação, Anexo 1.4 do RICMS…).
- **DOM SLZ** — pauta e acórdãos do TARF/SEMFAZ transcritos; acórdão sem pauta não muda o assunto; editais SAF/SEMFAZ só quando envolvem cliente.
- **Não publicado / em atraso** (Fanjas) — escolha a situação no passo 1: sai o assunto padronizado e o corpo só com o print.

## Configurar buscas (cada aba tem o seu)

Na aba, toque em **Configurar buscas**:

- **Acrescentar uma busca nova**: escreva o que procurar (nome, empresa, CNPJ, número de processo, assunto), escolha *texto* (ignora acentos/maiúsculas), *texto colado* (ignora também espaços e pontuação — bom para nomes quebrados e CNPJ) ou *expressão regular*, a importância e — no TCE/MA — se vira entrada do relatório. **Testar na edição carregada** mostra na hora o que ela acha. Ao voltar para "Analisar", a edição é reanalisada com a busca nova.
- Listas editáveis: municípios, gestores e ex-gestores, advogados, processos monitorados, armadilhas (TCE/MA); clientes, homônimos, termos fiscais, sinais de pauta, títulos de atos (Fanjas); assuntos padronizados, frases do corpo, destinatários e nomes de arquivo.
- **Exportar/Importar** por aba e **backup de tudo** em Ajustes (leva as configurações da extensão para o Termux e vice-versa). **Restaurar padrão** volta às listas das rotinas dos escritórios.

## Instalar a extensão (computador)

1. Baixe esta pasta (clone do repositório ou ZIP descompactado).
2. Abra `chrome://extensions` (no Edge, `edge://extensions`) e ligue o **Modo do desenvolvedor**.
3. **Carregar sem compactação** → escolha a pasta.
4. Clique no ícone **G** (amarelo) para abrir. Com um PDF aberto na aba, o clique já manda o PDF para análise. Clique direito num link de PDF → **Analisar este PDF no Grifo** (reconhecer sozinho ou escolher o diário). Na primeira vez em cada site, a extensão pede permissão para baixar dali.
5. **Ligar a pasta Download** (no Início): a extensão passa a listar os PDFs mais recentes da pasta, como no Termux — marque e **Analisar os marcados**. Só leitura; o Chrome pede um toque para liberar a pasta cada vez que o navegador abre.

**Atualizar**: baixe de novo (ou `git pull`), substitua a pasta e clique em ↻ na extensão em `chrome://extensions`.

As configurações ficam em `chrome.storage` só naquele navegador. Os PDFs são lidos no próprio computador (pdf.js); nada é enviado para fora.

## Instalar no Termux (Android)

1. Instale o **Termux** (F-Droid ou GitHub — a versão da Play Store é antiga). Opcional: **Termux:API** (copiar para a área de transferência) e **Termux:Widget** (atalhos na tela inicial).
2. No Termux:

   ```sh
   pkg install -y git
   git clone https://github.com/FaithfulSnake/DIARIOS-INTEGRA-O-.git ~/diarios
   bash ~/diarios/termux/instalar.sh
   ```

   (Repositório privado: baixe o ZIP pelo GitHub no celular, descompacte em Download e rode `cp -r ~/storage/downloads/DIARIOS-INTEGRA-O-* ~/diarios` antes do último comando.)
3. Use:

   ```sh
   grifo              # menu
   grifo tela         # abre a tela completa no navegador do celular (igual à extensão)
   grifo recente      # analisa os 4 PDFs mais recentes da pasta Download
   grifo analisar arquivo.pdf [--tipo dou] [--data 01.09.2026] [--atraso 02.09.2026]
   grifo naopublicado dou|doema|domslz|todos [--data 01.09.2026]
   grifo onde         # pastas usadas
   ```

   O menu e o `recente` mostram **só o que importa**: alertas, ASSUNTO, CORPO (copiado para a área de transferência quando é um diário só) e os arquivos gravados em `Download/Diarios` — PDF com o nome padrão e `.eml` com o anexo (no TCE/MA, um rascunho do Relatório Diário **e um PDF GRIFADO por publicação**; a redação da Situação se faz na tela). Pelo menu dá para copiar assunto/corpo de cada diário e abrir o `.eml` no Outlook.

A tela do Termux roda em `http://127.0.0.1:8787/app.html`, só no aparelho (não fica exposta na rede). Ela lista os PDFs recentes da pasta Download para marcar e analisar, grava os arquivos gerados em `Download/Diarios` com botões **Abrir** e **Compartilhar**, e guarda as configurações em `~/.diarios/config.json` — o mesmo arquivo que o comando `grifo` usa.

**Atualizar**: `cd ~/diarios && git pull && bash termux/instalar.sh` (o instalador troca os atalhos antigos pelos novos e cria o comando `grifo`).

## IA (opcional)

Desligada por padrão; tudo acima funciona sem ela. Em **Ajustes**, cole a sua chave da API da Anthropic para:

- **Redigir com IA** as entradas do TCE/MA (Natureza, Responsável, Situação e OBS. no padrão do escritório, a partir do texto integral publicado) e sugerir jurisprudência;
- **Perguntar à IA** sobre a edição carregada.

Só o trecho necessário vai para a API, com a sua chave, que fica guardada apenas no aparelho e não entra no backup. Modelo padrão Claude Opus 5.5, com Sonnet/Haiku como opções mais baratas.

## Testes

```sh
node --test tests/*.test.mjs             # analisadores, retrato dos e-mails, PDF em colunas, identificação, grifos, PDF grifado, servidor e CLI
node tests/e2e/conferencia.e2e.cjs       # conferência no diário, na tela do Termux (celular) e na extensão (computador)
node tests/e2e/termux.e2e.cjs            # fluxo completo da tela do Termux, com downloads
node tests/e2e/extensao.e2e.cjs          # carrega a extensão no Chromium, inclusive a pasta ligada
node tests/auditoria/auditar-tcema.mjs <pasta-com-PDFs> [--verdade gabarito.json] [--saida pasta]
```

- **Retrato dos e-mails** (`tests/golden`): o assunto e o corpo do DOU, DOE MA, DOM SLZ e TCE/MA não mudam sem querer. Mudou de propósito? `node tests/golden.test.mjs --gravar`.
- **Auditoria do TCE/MA com edições reais** (os diários não ficam no repositório): confere se cada linha do texto casa com a sua caixa no PDF, se todo item usado tem grifo e colchete, gera os PDFs GRIFADO e, com um gabarito do que o escritório relatou, mede o acerto. Última rodada: 32 edições (1.668 páginas), 100% das linhas casadas, 109 PDFs grifados, 46/46 itens relatados pelo escritório encontrados.

Os diários de teste (`tests/fixtures`) são sintéticos, montados a partir dos exemplos das rotinas. Os PDFs de `tests/fixtures/pdf` são gerados em duas colunas (com nomes quebrados no fim da linha) por `gerar_pdfs.py`, para garantir que o PDF dá o mesmo resultado que o texto.

## Estrutura

```
app.html, css/app.css        a tela (a mesma na extensão e no Termux)
js/core/grifos.js            provas da análise: de onde saiu cada item, o que grifar, nome do PDF grifado
js/core/pdf-grifado.js       PDF GRIFADO (pdf-lib): só as páginas usadas, amarelo + colchete vermelho
js/ui/conferencia.js         janela de conferência (página do PDF com os grifos por cima)
manifest.json, background.js extensão (Manifest V3)
js/core/                     PDF (pdf.js por colunas), busca normalizada/"colada", datas, e-mail/.eml, .docx, IA, armazenamento
js/diarios/                  identificar.js + um analisador por diário (tcema, dou, doema, domslz)
js/config/defaults.js        carteira, clientes, termos, assuntos e destinatários padrão
js/ui/                       Início, abas, configurador de buscas, Ajustes
termux/                      servidor local, comando "grifo" (menu/CLI), instalador
vendor/                      pdf.js, pdf-lib, docx, SDK da Anthropic (com licenças)
modelos/informativos/        modelos do informativo individual ao gestor
```
