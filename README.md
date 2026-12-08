# Diários dos escritórios

Faz o trabalho diário com quatro diários oficiais, nas regras de cada escritório:

| Aba | Diário | Escritório | O que sai |
|---|---|---|---|
| **TCE/MA** | Diário Oficial Eletrônico do TCE/MA | Adriana Matos Advocacia | Relatório Diário (.docx, Garamond 12, timbrado, OBS. em vermelho), Informativo de Pauta (.docx), Informativo individual ao gestor (.docx) e e-mail de envio |
| **DOU** | Diário Oficial da União | Fanjas Advogados | E-mail com assunto padronizado, menção à G5 (onde aparece) e as pautas da DRJ/CARF transcritas |
| **DOE MA** | Diário Oficial do Estado do Maranhão | Fanjas Advogados | E-mail com pauta do TARF transcrita, clientes, atos do Executivo no "Destaco:" |
| **DOM SLZ** | Diário Oficial do Município de São Luís | Fanjas Advogados | E-mail com pauta e acórdãos do TARF/SEMFAZ, cliente na pauta |

Duas versões, a mesma tela e o mesmo motor:

- **Extensão do navegador** (Chrome, Edge, Brave — computador).
- **Termux** (Android): a tela abre no navegador do celular, servida pelo próprio aparelho, e há um comando `diarios` com menu que devolve só o que importa (alertas, assunto, corpo e arquivos).

## Como funciona

1. **Jogue os PDFs no Início** — um ou os quatro de uma vez. Cada arquivo é **reconhecido pelo cabeçalho** (ISSN, "Diário Oficial Eletrônico", "ANO CXX Nº … SÃO LUÍS", "SÃO LUÍS/MA * … ISSN 2764-8958"…), mesmo com nome de arquivo qualquer, vai para a sua aba e já sai analisado. Várias partes do mesmo diário (ex.: seções do DOU) viram uma edição só.
2. **Painel do dia**: para cada diário, o assunto pronto, os alertas (cliente em pauta, menção à G5, publicação da carteira) e botões de copiar assunto/corpo e baixar o `.eml`.
3. **Tudo é editável** dentro da aba: entradas do relatório (título, marcador vermelho, processo, natureza, responsável, situação, OBS., ex-gestor, ordem), jurisprudências, retificação, informativo de pauta, atos que entram no "Destaco:", destaques extras, destinatários, assunto e corpo.
4. **Saídas**: `.docx` do TCE/MA; `.eml` (rascunho do Outlook, `X-Unsent`) **com o anexo dentro** — o PDF da edição já com o nome padrão (`AAAA.MM.DD DOU.pdf`…) ou o Relatório Diário; copiar o corpo formatado (cola com negrito no Outlook); abrir no app de e-mail.

Se você soltar um PDF na aba errada, ela avisa ("parece ser do DOU") e leva para a aba certa com um toque.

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
4. Clique no ícone **D** para abrir. Com um PDF aberto na aba, o clique já manda o PDF para análise. Clique direito num link de PDF → **Analisar este PDF nos Diários** (reconhecer sozinho ou escolher o diário). Na primeira vez em cada site, a extensão pede permissão para baixar dali.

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
   diarios            # menu
   diarios tela       # abre a tela completa no navegador do celular (igual à extensão)
   diarios recente    # analisa os 4 PDFs mais recentes da pasta Download
   diarios analisar arquivo.pdf [--tipo dou] [--data 01.09.2026] [--atraso 02.09.2026]
   diarios naopublicado dou|doema|domslz|todos [--data 01.09.2026]
   diarios onde       # pastas usadas
   ```

   O menu e o `recente` mostram **só o que importa**: alertas, ASSUNTO, CORPO (copiado para a área de transferência quando é um diário só) e os arquivos gravados em `Download/Diarios` — PDF com o nome padrão e `.eml` com o anexo (no TCE/MA, um rascunho do Relatório Diário; a redação da Situação se faz na tela). Pelo menu dá para copiar assunto/corpo de cada diário e abrir o `.eml` no Outlook.

A tela do Termux roda em `http://127.0.0.1:8787/app.html`, só no aparelho (não fica exposta na rede). Ela lista os PDFs recentes da pasta Download para marcar e analisar, grava os arquivos gerados em `Download/Diarios` com botões **Abrir** e **Compartilhar**, e guarda as configurações em `~/.diarios/config.json` — o mesmo arquivo que o comando `diarios` usa.

## IA (opcional)

Desligada por padrão; tudo acima funciona sem ela. Em **Ajustes**, cole a sua chave da API da Anthropic para:

- **Redigir com IA** as entradas do TCE/MA (Natureza, Responsável, Situação e OBS. no padrão do escritório, a partir do texto integral publicado) e sugerir jurisprudência;
- **Perguntar à IA** sobre a edição carregada.

Só o trecho necessário vai para a API, com a sua chave, que fica guardada apenas no aparelho e não entra no backup. Modelo padrão Claude Opus 5.5, com Sonnet/Haiku como opções mais baratas.

## Testes

```sh
node --test tests/*.test.mjs          # analisadores, PDF em colunas, identificação e servidor do Termux
node tests/e2e/extensao.e2e.cjs       # carrega a extensão no Chromium (precisa do Playwright)
```

Os diários de teste (`tests/fixtures`) são sintéticos, montados a partir dos exemplos das rotinas. Os PDFs de `tests/fixtures/pdf` são gerados em duas colunas (com nomes quebrados no fim da linha) por `gerar_pdfs.py`, para garantir que o PDF dá o mesmo resultado que o texto.

## Estrutura

```
app.html, css/app.css        a tela (a mesma na extensão e no Termux)
manifest.json, background.js extensão (Manifest V3)
js/core/                     PDF (pdf.js por colunas), busca normalizada/"colada", datas, e-mail/.eml, .docx, IA, armazenamento
js/diarios/                  identificar.js + um analisador por diário (tcema, dou, doema, domslz)
js/config/defaults.js        carteira, clientes, termos, assuntos e destinatários padrão
js/ui/                       Início, abas, configurador de buscas, Ajustes
termux/                      servidor local, comando "diarios" (menu/CLI), instalador
vendor/                      pdf.js, docx, SDK da Anthropic (com licenças)
modelos/informativos/        modelos do informativo individual ao gestor
```
