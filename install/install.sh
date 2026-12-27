#!/bin/sh
# Instala Terminal_Duck en Linux desde la línea de comandos.
#
#   curl -fsSL https://raw.githubusercontent.com/DevKAlpha/Terminal_Duck/main/install/install.sh | sh
#
# Elige el paquete de tu distribución, comprueba que llegó entero (SHA-256)
# y lo instala con el gestor de paquetes, que añade las dependencias:
#
#   Debian, Ubuntu, Mint...   paquete .deb con apt-get
#   Fedora, RHEL, openSUSE... paquete .rpm con dnf, yum o zypper
#   cualquier otra            AppImage en ~/.local/bin, sin permisos de root
#
# Opciones:
#   --from <origen>  dirección https o carpeta local con los paquetes y
#                    SHA256SUMS (para instalar sin conexión)
#   --appimage       usa el AppImage aunque haya gestor de paquetes: no pide
#                    contraseña y no toca el sistema
#
# No instala nada más y no cambia ajustes del sistema. Habla en español si
# el sistema está en español (LC_ALL, LC_MESSAGES o LANG), y en inglés si no.
#
# Installs Terminal_Duck on Linux from the command line: the package of your
# distribution (.deb, .rpm, or an AppImage in ~/.local/bin), checked with
# SHA-256 and installed with the package manager. It installs nothing else.
# Its messages are in English unless the system is in Spanish.
set -eu

# Spanish if the system speaks it, English otherwise.
case "${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}" in
  es*) SPANISH=1 ;;
  *) SPANISH=0 ;;
esac

# Prints the Spanish ($1) or the English ($2) of a message.
say() {
  if [ "$SPANISH" -eq 1 ]; then printf '%s\n' "$1"; else printf '%s\n' "$2"; fi
}

SOURCE="https://github.com/DevKAlpha/Terminal_Duck/releases/latest/download"
FORCE_APPIMAGE=0

while [ $# -gt 0 ]; do
  case "$1" in
    --from)
      [ $# -ge 2 ] || { say "Falta el origen después de --from." "The source is missing after --from." >&2; exit 2; }
      SOURCE=$2
      shift 2
      ;;
    --appimage)
      FORCE_APPIMAGE=1
      shift
      ;;
    *)
      say "Opción desconocida: $1" "Unknown option: $1" >&2
      exit 2
      ;;
  esac
done

# Stops with the Spanish ($1) or the English ($2) of what went wrong.
fail() {
  say "Error: $1" "Error: $2" >&2
  exit 1
}

have() {
  command -v "$1" >/dev/null 2>&1
}

[ "$(uname -s)" = "Linux" ] || fail "este instalador es para Linux." "this installer is for Linux."
[ "$(uname -m)" = "x86_64" ] || fail "por ahora solo hay paquetes para x86_64." "for now there are packages only for x86_64."

# Qué paquete y con qué se instala.
if [ "$FORCE_APPIMAGE" -eq 1 ]; then
  KIND=appimage
elif have apt-get && have dpkg; then
  KIND=deb
elif have dnf || have yum || have zypper; then
  KIND=rpm
else
  KIND=appimage
fi

case "$KIND" in
  deb) PACKAGE=terminal-duck-amd64.deb ;;
  rpm) PACKAGE=terminal-duck-x86_64.rpm ;;
  appimage) PACKAGE=terminal-duck-x86_64.AppImage ;;
esac

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT INT TERM

# Trae un archivo del origen a la carpeta de trabajo.
fetch() {
  case "$SOURCE" in
    https://*)
      say "Descargando $1..." "Downloading $1..."
      if have curl; then
        curl -fsSL "${SOURCE%/}/$1" -o "$WORK/$1"
      elif have wget; then
        wget -q "${SOURCE%/}/$1" -O "$WORK/$1"
      else
        fail "hace falta curl o wget para descargar." "curl or wget is needed to download."
      fi
      ;;
    http://*)
      # Lo descargado se va a instalar: nunca sin cifrar.
      fail "el origen debe ser https, no http." "the source must be https, not http."
      ;;
    *)
      [ -f "$SOURCE/$1" ] || fail "no existe $SOURCE/$1" "$SOURCE/$1 does not exist"
      cp "$SOURCE/$1" "$WORK/$1"
      ;;
  esac
}

fetch SHA256SUMS
fetch "$PACKAGE"

have sha256sum || fail "hace falta sha256sum para comprobar la descarga." "sha256sum is needed to check the download."
# Solo la línea de este paquete: "<suma>  <archivo>".
grep -E "^[0-9a-fA-F]{64}[[:space:]]+\*?$PACKAGE\$" "$WORK/SHA256SUMS" >"$WORK/expected" ||
  fail "SHA256SUMS no trae la suma de $PACKAGE." "SHA256SUMS has no sum for $PACKAGE."
(cd "$WORK" && sha256sum -c expected >/dev/null 2>&1) ||
  fail "el paquete no coincide con su suma SHA-256. No se instala nada." "the package does not match its SHA-256 sum. Nothing is installed."

# Los gestores de paquetes piden root; el AppImage no.
if [ "$(id -u)" -eq 0 ]; then
  SUDO=""
elif have sudo; then
  SUDO="sudo"
else
  SUDO=""
  [ "$KIND" = appimage ] || fail "hace falta sudo o ser root. Sin permisos, usa: --appimage" "sudo or root is needed. Without permissions, use: --appimage"
fi

case "$KIND" in
  deb)
    say "Instalando con apt-get (puede pedir tu contraseña)..." "Installing with apt-get (it may ask for your password)..."
    # apt lee el archivo como otro usuario: necesita poder entrar.
    chmod 755 "$WORK"
    chmod 644 "$WORK/$PACKAGE"
    $SUDO apt-get install -y "$WORK/$PACKAGE"
    ;;
  rpm)
    say "Instalando el paquete rpm (puede pedir tu contraseña)..." "Installing the rpm package (it may ask for your password)..."
    if have dnf; then
      $SUDO dnf install -y "$WORK/$PACKAGE"
    elif have yum; then
      $SUDO yum install -y "$WORK/$PACKAGE"
    else
      # El paquete no va firmado; su integridad ya se comprobó arriba.
      $SUDO zypper --non-interactive install --allow-unsigned-rpm "$WORK/$PACKAGE"
    fi
    ;;
  appimage)
    BIN="$HOME/.local/bin"
    APPS="$HOME/.local/share/applications"
    mkdir -p "$BIN" "$APPS"
    cp "$WORK/$PACKAGE" "$BIN/terminal-duck"
    chmod 755 "$BIN/terminal-duck"
    # Para que aparezca en el menú de aplicaciones.
    cat >"$APPS/terminal-duck.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Terminal_Duck
Comment=Desktop terminal for shells, Git and AI agents
Comment[es]=Terminal de escritorio para shells, Git y agentes de IA
Exec=$BIN/terminal-duck
Terminal=false
Categories=Utility;TerminalEmulator;
EOF
    say "Terminal_Duck está instalada en $BIN/terminal-duck (sin permisos de root)." "Terminal_Duck is installed in $BIN/terminal-duck (without root permissions)."
    say "Búscala en el menú de aplicaciones." "Look for it in the applications menu."
    exit 0
    ;;
esac

say "Terminal_Duck está instalada. Búscala en el menú de aplicaciones o ejecuta: terminal-duck" "Terminal_Duck is installed. Look for it in the applications menu or run: terminal-duck"
