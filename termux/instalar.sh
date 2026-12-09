#!/data/data/com.termux/files/usr/bin/bash
# =============================================================================
# Grifo — instalação no Termux (Android)
#
#   bash termux/instalar.sh
#
# Instala o Node.js, libera a pasta Download, cria o comando "grifo" (e o antigo
# "diarios", que continua funcionando) e os atalhos para a tela inicial
# (app Termux:Widget). Pode rodar de novo à vontade.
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

echo "→ Criando o comando: grifo  (o antigo \"diarios\" continua valendo)"
mkdir -p "$PREFIX/bin"
for CMD in grifo diarios; do
cat > "$PREFIX/bin/$CMD" <<EOS
#!$SH
exec node "$DIR/termux/diarios.mjs" "\$@"
EOS
chmod +x "$PREFIX/bin/$CMD"
done

echo "→ Criando atalhos para a tela inicial (Termux:Widget)…"
mkdir -p "$HOME/.shortcuts"
rm -f "$HOME/.shortcuts/"Diarios* 2>/dev/null || true
cat > "$HOME/.shortcuts/Grifo - tela" <<EOS
#!$SH
exec node "$DIR/termux/servidor.mjs" --abrir
EOS
cat > "$HOME/.shortcuts/Grifo - menu" <<EOS
#!$SH
exec node "$DIR/termux/diarios.mjs"
EOS
cat > "$HOME/.shortcuts/Grifo - analisar os 4 mais recentes" <<EOS
#!$SH
node "$DIR/termux/diarios.mjs" recente 4
printf '\nEnter para fechar… '; read x
EOS
chmod +x "$HOME/.shortcuts/"Grifo*

mkdir -p "$HOME/.diarios"
SAIDA="$HOME/storage/downloads/Diarios"
[ -d "$HOME/storage/downloads" ] && mkdir -p "$SAIDA"

cat <<EOS

✔ Pronto.

  grifo              menu
  grifo tela         abre a tela completa no navegador do celular
  grifo recente      analisa os 4 PDFs mais recentes da pasta Download
  (o comando antigo "diarios" faz a mesma coisa)

  Arquivos gerados vão para: $SAIDA
  Atalhos na tela inicial: instale o app "Termux:Widget" e adicione o widget.
  Copiar para a área de transferência: instale o app "Termux:API".
EOS
