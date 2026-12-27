<#
.SYNOPSIS
  Instala Terminal_Duck en Windows desde la línea de comandos.

.DESCRIPTION
  Descarga el instalador de la última versión publicada, comprueba que el
  archivo llegó entero (SHA-256) y lo ejecuta en silencio. Instala para todo
  el equipo, en "Program Files (x86)": Windows pide permiso de
  administrador, y así ningún otro programa puede cambiar sus archivos. El
  instalador incluye lo
  que la aplicación necesita (WebView2, si tu Windows no lo trae).

  No instala nada más y no cambia ajustes del sistema. Habla en español si
  Windows está en español, y en inglés si no.

  Installs Terminal_Duck on Windows from the command line: it downloads the
  installer of the latest version, checks it (SHA-256) and runs it silently,
  for the whole computer. It installs nothing else. Its messages are in
  English unless Windows is in Spanish.

.PARAMETER Source
  De dónde sale el instalador: una dirección https o una carpeta de tu
  equipo que ya contenga `terminal-duck-setup-x64.exe` y `SHA256SUMS` (para
  instalar sin conexión).

.EXAMPLE
  irm https://raw.githubusercontent.com/DevKAlpha/Terminal_Duck/main/install/install.ps1 | iex

.EXAMPLE
  .\install.ps1 -Source C:\Descargas\terminal
#>
param(
    [string]$Source = 'https://github.com/DevKAlpha/Terminal_Duck/releases/latest/download'
)

# Los textos que se muestran no llevan tildes a propósito: Windows PowerShell
# 5.1 lee este archivo con otra codificación y las estropearía.
$ErrorActionPreference = 'Stop'
$installer = 'terminal-duck-setup-x64.exe'
$sums = 'SHA256SUMS'

# Spanish if Windows speaks it, English otherwise.
$spanish = (Get-UICulture).Name -like 'es*'
function Get-Message([string]$Es, [string]$En) {
    if ($script:spanish) { $Es } else { $En }
}

if (-not [Environment]::Is64BitOperatingSystem) {
    throw (Get-Message 'Terminal_Duck necesita un Windows de 64 bits.' 'Terminal_Duck needs a 64-bit Windows.')
}

$fromWeb = $Source -match '^https://'
if (-not $fromWeb -and -not (Test-Path -LiteralPath $Source -PathType Container)) {
    # Nunca http sin cifrar: lo descargado se va a ejecutar.
    throw (Get-Message "El origen debe ser una URL https o una carpeta que exista: $Source" "The source must be an https URL or a folder that exists: $Source")
}

# Windows PowerShell 5.1 no usa TLS 1.2 por su cuenta en equipos antiguos.
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$folder = Join-Path ([IO.Path]::GetTempPath()) ("terminal-install-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $folder | Out-Null

try {
    foreach ($file in $sums, $installer) {
        $target = Join-Path $folder $file
        if ($fromWeb) {
            Write-Host (Get-Message "Descargando $file..." "Downloading $file...")
            Invoke-WebRequest -Uri "$($Source.TrimEnd('/'))/$file" -OutFile $target -UseBasicParsing
        }
        else {
            Copy-Item -LiteralPath (Join-Path $Source $file) -Destination $target
        }
    }

    # Cada línea de SHA256SUMS es "<suma>  <archivo>".
    $line = Get-Content -LiteralPath (Join-Path $folder $sums) |
        Where-Object { $_ -match "^[0-9a-fA-F]{64}\s+\*?$([regex]::Escape($installer))\s*$" } |
        Select-Object -First 1
    if (-not $line) {
        throw (Get-Message "SHA256SUMS no trae la suma de $installer." "SHA256SUMS has no sum for $installer.")
    }
    $expected = ($line -split '\s+')[0]
    $actual = (Get-FileHash -LiteralPath (Join-Path $folder $installer) -Algorithm SHA256).Hash
    if ($actual -ne $expected) {
        throw (Get-Message 'El instalador no coincide con su suma SHA-256. No se instala nada. Vuelve a intentarlo; si se repite, no lo ejecutes.' 'The installer does not match its SHA-256 sum. Nothing is installed. Try again; if it happens again, do not run it.')
    }

    Write-Host (Get-Message 'Instalando Terminal_Duck. Windows pedira permiso de administrador...' 'Installing Terminal_Duck. Windows will ask for administrator permission...')
    # /S: instalación silenciosa del instalador NSIS.
    $process = Start-Process -FilePath (Join-Path $folder $installer) -ArgumentList '/S' -Wait -PassThru
    if ($process.ExitCode -ne 0) {
        throw (Get-Message "Error del instalador, valor de salida: $($process.ExitCode)." "Installer error, exit code: $($process.ExitCode).")
    }
    Write-Host (Get-Message 'Listo. Busca Terminal_Duck en Inicio.' 'Done. Look for Terminal_Duck in Start.')
}
finally {
    Remove-Item -LiteralPath $folder -Recurse -Force -ErrorAction SilentlyContinue
}
