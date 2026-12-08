#!/data/data/com.termux/files/usr/bin/bash
# =============================================================================
# Diários dos escritórios — instalação no Termux (Android)
#
#   bash termux/instalar.sh
#
# Instala o Node.js, libera a pasta Download, cria o comando "diarios" e os
# atalhos para a tela inicial (app Termux:Widget). Pode rodar de novo à vontade.
# =============================================================================
set -e

DIR="$(cd "$(dirname "$0")/.." && pwd)"
PREFIX="${PREFIX:-/data/data/com.termux/files/usr}"
SH="$PREFIX/bin/sh"

echo "→ Instalando Node.js (e utilitários do Termux)…"
if ! command -v node >/dev/null 2>&1; then
  pkg install -y nodejs-lts || pkg install -y nodejs
fi
pkg install -y termux-api >/dev/null 2>&1 || echo "  (termux-api não instalado: copiar para a área de transferência não vai funcionar)"

if [ ! -d "$HOME/storage/downloads" ]; then
  echo "→ Liberando acesso à pasta Download — aceite o aviso do Android."
  termux-setup-storage || true
  sleep 4
fi

echo "→ Criando o comando: diarios"
mkdir -p "$PREFIX/bin"
cat > "$PREFIX/bin/diarios" <<EOS
#!$SH
exec node "$DIR/termux/diarios.mjs" "\$@"
EOS
chmod +x "$PREFIX/bin/diarios"

echo "→ Criando atalhos para a tela inicial (Termux:Widget)…"
mkdir -p "$HOME/.shortcuts"
cat > "$HOME/.shortcuts/Diarios - tela" <<EOS
#!$SH
exec node "$DIR/termux/servidor.mjs" --abrir
EOS
cat > "$HOME/.shortcuts/Diarios - menu" <<EOS
#!$SH
exec node "$DIR/termux/diarios.mjs"
EOS
cat > "$HOME/.shortcuts/Diarios - analisar os 4 mais recentes" <<EOS
#!$SH
node "$DIR/termux/diarios.mjs" recente 4
printf '\nEnter para fechar… '; read x
EOS
chmod +x "$HOME/.shortcuts/"Diarios*

mkdir -p "$HOME/.diarios"
SAIDA="$HOME/storage/downloads/Diarios"
[ -d "$HOME/storage/downloads" ] && mkdir -p "$SAIDA"

cat <<EOS

✔ Pronto.

  diarios            menu
  diarios tela       abre a tela completa no navegador do celular
  diarios recente    analisa os 4 PDFs mais recentes da pasta Download

  Arquivos gerados vão para: $SAIDA
  Atalhos na tela inicial: instale o app "Termux:Widget" e adicione o widget.
  Copiar para a área de transferência: instale o app "Termux:API".
EOS
