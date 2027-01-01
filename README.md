<div align="center">

<img src="src-tauri/icons/icon.png" alt="Logo de Terminal_Duck: un patito de goma con una chistera" width="140">

# Terminal_Duck

**Español** · [English](README.en.md)

**La terminal que te explica lo que escribes.**

Una terminal de escritorio para Windows y Linux que trabaja con tus shells, con Git y con agentes de IA como Claude Code, y que acompaña a quien está empezando.

[![Versión publicada](https://img.shields.io/github/v/release/DevKAlpha/Terminal_Duck?label=versi%C3%B3n&color=3b82f6)](https://github.com/DevKAlpha/Terminal_Duck/releases/latest)
[![Plataformas: Windows y Linux](https://img.shields.io/badge/plataformas-Windows%20%C2%B7%20Linux-555)](#instalar)
[![Hecha con Rust y Tauri 2](https://img.shields.io/badge/hecha%20con-Rust%20%2B%20Tauri%202-orange)](#arquitectura)
[![Actualizaciones firmadas](https://img.shields.io/badge/actualizaciones-firmadas-2ea44f)](#actualizaciones)

[**Descargar**](https://github.com/DevKAlpha/Terminal_Duck/releases/latest) · [Instalar](#instalar) · [Qué hace](#qué-hace) · [Guía de uso](#guía-de-uso) · [Por dentro](#por-dentro) · [Contribuir](#contribuir)

<img src="assets/terminal-duck.png" alt="La ventana de Terminal_Duck en un proyecto con Git: tras un git status, la línea de ayuda avisa de que en PowerShell ls no entiende -la y propone ls -Force" width="880">

</div>

## Para qué sirve

Una terminal es la ventana donde le das órdenes al equipo escribiendo: instalar un programa, arrancar un proyecto web, guardar cambios en Git o trabajar con un agente de IA. Es muy potente, pero no explica nada: si escribes mal un comando, o uno de otro sistema, solo responde con un error.

Terminal_Duck es una terminal completa, con los mismos shells de siempre, y tres ideas encima:

- **Te explica lo que escribes.** Mientras tecleas, una línea bajo la terminal dice qué hace el comando. Avisa si es de otro sistema (`cls` en Linux, `ls -la` en PowerShell), si parece una errata (`gti`) o si es de los que se lamentan (`rm -rf`), y propone el cambio. También sugiere en gris los comandos que ya usaste.
- **Ordena tu trabajo por proyectos.** Cada proyecto es una carpeta con sus terminales, y al volver a abrir la app siguen ahí. Los conjuntos juntan las terminales que tú elijas, de un proyecto o de «General», por ejemplo un agente y el servidor que prueba. Puedes ver dos terminales lado a lado, con la carpeta y la rama de Git siempre a la vista.
- **Es un buen sitio para tus agentes de IA.** Abre Claude Code, Codex, Gemini CLI, OpenCode o GitHub Copilot CLI desde un menú, y los instala si faltan. Les pasa tus capturas de pantalla como imágenes y convierte en clic sus enlaces y rutas.

La ayuda no usa internet ni IA, y nada de lo que escribes sale de tu equipo. La terminal no abre puertos, y solo se conecta a GitHub para buscar versiones nuevas firmadas.

## Cómo funciona

1. **Abres la app.** Detecta los shells que tienes (PowerShell, cmd, Git Bash, WSL, bash, zsh o fish) y abre el tuyo. No trae un shell propio: es tu shell de siempre, en una ventana mejor.
2. **Escribes.** Cada shell deja una marca invisible tras su prompt, y con ella la terminal sabe qué parte de la pantalla es tu comando. Lo compara con su lista de comandos y con los programas de tu equipo, y te ayuda en la barra inferior.
3. **Pulsas Enter.** El comando lo ejecuta tu shell, no la terminal. Si tarda, un patito nada en la barra inferior con el tiempo que lleva.
4. **Lees la salida.** Las direcciones web y las rutas que existen en tu equipo se vuelven enlaces: un clic abre la web o muestra el archivo en el explorador. Un clic nunca ejecuta un archivo.
5. **Sigues donde lo dejaste.** Proyectos, terminales, aspecto y comandos recordados se guardan en archivos de texto que puedes leer.

Por dentro es una aplicación [Tauri 2](https://tauri.app): un núcleo en Rust que maneja los shells, y una ventana en React con [xterm.js](https://xtermjs.org) que los dibuja. Los detalles están en [Por dentro](#por-dentro).

## Instalar

Versión 0.3A. Los instaladores y los gestores de paquetes solo admiten números, así que en ellos figura como 0.3.0.

Hay dos formas en cada sistema: con un comando o con un instalador. Las dos instalan lo mismo, completo: la aplicación y lo que necesita para funcionar. Los archivos están en la página de [versiones](https://github.com/DevKAlpha/Terminal_Duck/releases/latest).

### Windows

Con un comando, en PowerShell:

```powershell
irm https://raw.githubusercontent.com/DevKAlpha/Terminal_Duck/main/install/install.ps1 | iex
```

O con el instalador: descarga `terminal-duck-setup-x64.exe` y ábrelo.

- Se instala en `C:\Program Files (x86)\Terminal_Duck`, para todo el equipo. Windows pide permiso de administrador: en esa carpeta ningún otro programa puede cambiar los archivos de la aplicación. El instalador deja elegir otra carpeta.
- Incluye WebView2, el componente de Windows que dibuja la ventana, por si tu equipo no lo trae. Es lo único que la aplicación necesita.
- Crea el acceso «Terminal_Duck» en el menú Inicio y se desinstala desde «Aplicaciones instaladas».
- Trae el programa `duckbord` junto a la terminal, para los tableros de [DuckBord](#duckbord-tus-tableros-en-la-terminal). Una actualización lo reemplaza aunque un agente lo tenga abierto.
- El instalador lleva el icono del patito y sus propias imágenes en las páginas de bienvenida y de cada paso. Habla español o inglés, según el idioma de Windows.
- El instalador no está firmado todavía. Windows puede mostrar el aviso «Windows protegió su PC»: pulsa «Más información» y «Ejecutar de todas formas».

### Linux

Con un comando:

```sh
curl -fsSL https://raw.githubusercontent.com/DevKAlpha/Terminal_Duck/main/install/install.sh | sh
```

El comando elige el paquete de tu distribución y lo instala con tu gestor de paquetes, que añade las dependencias (WebKitGTK y GTK):

| Distribución               | Paquete                         | Se instala con            |
| -------------------------- | ------------------------------- | ------------------------- |
| Debian, Ubuntu, Mint       | `terminal-duck-amd64.deb`       | `apt-get`                 |
| Fedora, RHEL, openSUSE     | `terminal-duck-x86_64.rpm`      | `dnf`, `yum` o `zypper`   |
| Cualquier otra, o sin root | `terminal-duck-x86_64.AppImage` | se copia a `~/.local/bin` |

También puedes descargar el paquete e instalarlo tú: `sudo apt install ./terminal-duck-amd64.deb` o `sudo dnf install ./terminal-duck-x86_64.rpm`. El AppImage lleva dentro todo lo que necesita y no se instala: dale permiso de ejecución y ábrelo.

- `sh install.sh --appimage` usa el AppImage aunque haya gestor de paquetes: no pide contraseña y no toca el sistema.
- Por ahora solo hay paquetes para equipos x86_64.

### Qué hacen los comandos de instalación

Ejecutar un comando descargado de internet merece desconfianza, también este. Los dos son cortos y están en la carpeta `install/` de este repositorio (`install.ps1`, `install.sh`): puedes leerlos antes, o descargarlos y ejecutarlos en dos pasos.

- Descargan el instalador de la última versión y el archivo `SHA256SUMS`, solo por https.
- Comprueban que el instalador coincide con su suma SHA-256. Si no coincide, no instalan nada.
- No instalan nada más y no cambian ajustes del sistema.
- Hablan español si el sistema está en español, e inglés si no.
- Esa suma protege de una descarga rota o alterada por el camino. No protege si alguien cambiara los archivos publicados en el repositorio.
- Para instalar sin conexión, pon el instalador y `SHA256SUMS` en una carpeta y pásala: `.\install.ps1 -Source C:\carpeta` o `sh install.sh --from /carpeta`.

## Actualizaciones

La terminal se actualiza sola a partir de los releases de este repositorio: no hace falta volver a instalarla.

1. Al abrirse, y cada 6 horas, mira si el último release trae una versión nueva.
2. Si la hay, aparece enseguida arriba a la derecha, junto al botón de la ayuda («?»), un icono con un punto azul.
3. La descarga en segundo plano, con su avance en ese icono, y comprueba su firma. Un archivo sin la firma de Terminal_Duck se descarta.
4. Cuando está lista, desde ese icono puedes instalarla ya o dejarla para luego. «Instalar ahora» cierra las terminales abiertas y vuelve a abrir la aplicación con tus proyectos.
5. Si no haces nada, se instala sola al cerrar la terminal: la próxima vez que la abras ya es la versión nueva.
6. La primera vez que abres la versión nueva, la ventana «Novedades» explica cada añadido, cambio y corrección, y lo que debes saber si vienes de la anterior.

- **«Actualizaciones»**, en «Configuración» de la barra lateral, muestra la versión instalada, si hay una nueva y cómo va su descarga. «Buscar ahora» lo comprueba al momento, y si algo falla dice por qué.
- El mismo icono avisa de las versiones nuevas de [BrowserSkynnet](https://github.com/DevKAlpha/BrowserSkynnet_MCP), si está instalado. «Actualizar BrowserSkynnet» lo cambia sin cerrar terminales ni detener agentes, y nunca se instala sin que lo pulses. La búsqueda, la firma y el cambio los hace ese programa, con `browser-skynnet update`.
- Tu configuración, tus proyectos y tu historial no se tocan.
- «Novedades» viene dentro de la app, con las notas de la versión instalada, en el idioma de la app: no necesita internet. Sale una sola vez por versión, y nunca la primera vez que abres la app en un equipo. «Novedades», en el pie de la guía (`?`), la vuelve a abrir con todas las versiones desde la 0.3A, y «Más en la ayuda» lleva de cada cambio a su tema de la guía.
- En Windows el instalador pide permiso de administrador, porque el programa está en una carpeta que solo un administrador puede cambiar. En Linux, con `.deb` o `.rpm`, pide tu contraseña con la ventana del sistema; el AppImage se sustituye sin pedir nada.
- Solo cuenta el release marcado como «Latest». Un borrador o un pre-release no le llega a nadie.
- La 0.1A no trae el actualizador: desde ella, la versión siguiente se instala a mano una vez.
- Para que la terminal no se conecte nunca a GitHub por su cuenta, apaga «Buscar automáticamente» en «Actualizaciones», o escribe `check = false` en la sección `[updates]` de la configuración. «Buscar ahora» sigue funcionando.
- La copia de pruebas (compilada con `--features qa`) avisa, pero no descarga ni instala: lo que se publica es la aplicación de verdad.

## Qué hace

### Para escribir comandos

- **Línea de ayuda:** qué hace el comando, si es de otro sistema, si parece una errata o si es fácil de lamentar. `Ctrl+.` aplica el cambio que propone.
- **Sugerencias en gris** de tus comandos anteriores, que `Tab` o `→` completan. Sin historial, sugiere comandos habituales.
- **Comandos de Linux** (`grep`, `ls`, `cat`, `touch`…) también en PowerShell y cmd, con las herramientas de Git para Windows.
- **Seleccionar como en un chat:** `Shift` y las flechas seleccionan (con `Ctrl`, por palabras); `Supr` o `Retroceso` borran lo seleccionado y escribir encima lo reemplaza. También lo seleccionado con el ratón.
- **Herramientas que faltan:** recomienda las que pide tu proyecto y las que necesitan los agentes, entre 14 habituales (Git, Node.js, Python, Docker, Rust, Go…), y las instala con un clic, en una pestaña donde ves el comando.
- **Un patito que nada** en la barra inferior mientras un comando largo trabaja, con el tiempo que lleva. Uno pequeño, en la pestaña y en la barra lateral de cada terminal, dice qué hace: nada mientras trabaja (también un agente de IA), trabaja de ingeniero, con casco y llave inglesa, mientras algo se instala, mira un «?» mientras un agente te pregunta algo para seguir, salta y grazna entre destellos cuando un agente termina y duerme tras un minuto sin nada en marcha.

### Para organizarte

- **Proyectos:** carpetas con sus terminales, en una barra lateral. Se guardan entre sesiones.
- **Conjuntos:** las terminales que eliges con `Ctrl+clic` o `Mayús+clic`, de un proyecto o de «General», juntas en un grupo, una a una con pestañas. Se guardan con su grupo.
- **Pestañas:** una sesión por pestaña, sea un shell o un agente de IA. Se arrastran para ordenarlas, y a la vista caben 4 en un portátil y 5 en un escritorio.
- **Vista dividida:** dos terminales lado a lado; por ejemplo, un agente a un lado y tu shell al otro.
- **Vuelve donde lo dejaste:** al abrir la app, las mismas pestañas, cada una en su carpeta, con el texto que tenía y cada agente en su conversación.
- **Dónde estás:** bajo cada terminal, la carpeta, su rama de Git y un botón que la abre en el explorador de archivos.
- **Cinema Duck, en pausa:** será una app aparte. De momento su botón sale en gris y su atajo no hace nada.
- **Ayuda a mano:** atajos de teclado para todo, y todos se pueden cambiar (`F1` los muestra), y una guía dentro de la app (botón `?`), con los comandos de tus skills y tus servidores MCP.
- **Registro y fallos:** la terminal anota sus fallos y lo que va lento, y un punto rojo en `?` avisa de los nuevos. Desde la guía la compruebas con un clic y preparas un issue en GitHub con el informe.
- **Novedades:** al abrir una versión nueva, una ventana explica cada añadido, cambio y corrección, con sus atajos y sus líneas de configuración.
- **Tu shell:** la primera vez, la terminal pregunta qué shell abrir por defecto. «Shell por defecto», en «Configuración» de la barra lateral, lo cambia.
- **Configuración en un botón:** al pie de la barra lateral, «Configuración» reúne plantillas, shell, idioma, carpeta de inicio, atajos, extensiones y actualizaciones, con el interruptor «Agentes» arriba de las extensiones, en «Para tus agentes». La barra escribe con una letra más pequeña, para que quepan más filas.

### Para trabajar con agentes de IA

- **Agentes conocidos:** Claude Code, Codex, Gemini CLI, OpenCode y GitHub Copilot CLI. Abre los instalados e instala los que faltan, en una pestaña donde ves el comando. Puedes añadir cualquier otro.
- **Imágenes y capturas:** `Ctrl+V` pasa al agente una imagen o una captura (`Windows+Shift+S`) como imagen, con su miniatura real sobre la terminal, que se va sola a los 5 segundos. Varias se apilan como cartas.
- **Archivos:** pegados o soltados sobre la ventana, entran como rutas, con las comillas de tu shell.
- **Enlaces:** las direcciones y rutas se abren con un clic, también las que Claude Code marca aunque ocupen varias filas.
- **Varias líneas:** `Shift+Enter` escribe una línea nueva sin enviar el mensaje.
- **Seleccionar en el mensaje:** en Claude Code, `Shift` y las flechas o el ratón seleccionan parte del mensaje; `Supr` o `Retroceso` la borran y escribir encima la reemplaza.
- **Aviso de patito:** cuando un agente espera tu respuesta (un permiso, aprobar su plan o una pregunta con opciones), suena un patito de hule, un número amarillo aparece en su pestaña, en su proyecto y en la barra de tareas, y el sistema te avisa si la ventana no es la que usas. Cuando termina su trabajo, avisa igual, con «:D» en lugar del número, y si acaba en un error, con una «:(» roja.
- **Panel lateral:** a la derecha de las terminales, tres pestañas: el código que escribe el agente, con lo que cambió resaltado; un navegador que tus agentes usan como herramienta, con su puntero a la vista, y lo que hacen en BrowserSkynnet, en segundo plano (Windows); y DuckBord.
- **Listo desde el inicio:** la primera vez que abres la app, enciende las herramientas de los agentes («Agentes» y «Agentes y otras terminales» de DuckBord), salvo las que ya tocaste. Si apagas una, no vuelve a encenderse.
- **Terminales que trabajan juntas:** los agentes de tus terminales se ven, leen lo que muestran las demás, se envían mensajes y abren otra terminal con una tarea, sea cual sea su conjunto o su agente. Un patito con una carta vuela de una a otra con cada mensaje (Windows).
- **Extensiones:** en «Configuración» de la barra lateral, reúne lo que añadiste de terceros a tus agentes y a la app (servidores MCP, plugins, skills, hooks, extensiones) y las bibliotecas del proyecto, con lo que merece una mirada: claves escritas en archivos, paquetes sin versión fija, comandos que se ejecutan solos. Prueba un servidor MCP y busca vulnerabilidades conocidas solo cuando lo pides.
- **DuckBord:** DuckBord entero en el panel lateral, en el tablero del proyecto, y tus tableros a mano de los agentes y de cualquier terminal, sin abrir su ventana.
- **Piloto automático:** responde por ti a los agentes según tus reglas, escritas en un archivo `.md`, y te pregunta lo que no cubren. Si planeas con Claude Code, te ofrece preparar esas reglas a partir del plan.

### A tu gusto

- **Nueve plantillas de aspecto**, cada una con su letra, sus colores y su patito, que se aplican con un clic.
- **Una sola letra en toda la app:** barras, pestañas, barra lateral, paneles, menús, ayuda y ventanas escriben con la letra de la plantilla, la misma de la terminal. De fábrica, la pixelada Unifont.
- **Iconos pixelados:** los iconos de toda la app se dibujan punto a punto, como el patito, en el color del texto y algo más pequeños que su letra. Cada punto ocupa píxeles enteros de la pantalla, a cualquier escala, para que se vean nítidos.
- **Un archivo de configuración comentado:** tema, colores, fuente, cursor e imagen de fondo. Los cambios se ven al guardar.
- **Aspecto de fábrica de consola de router:** en la terminal, letra de píxeles (Unifont) blanca sobre negro, con color solo donde hace falta.
- **Zoom** con el teclado y pantalla completa.
- **En español o en inglés:** la primera vez eliges el idioma, y «Idioma», en «Configuración» de la barra lateral, lo cambia al momento. La ayuda, las novedades, los avisos y los comentarios del archivo de configuración hablan el idioma elegido.

### Seguro por diseño

- **Pegar no ejecuta nada:** lo pegado entra sin caracteres de control, así que un texto copiado de una web no puede ejecutar nada por su cuenta.
- **Nada a tus espaldas:** la terminal no abre puertos ni ejecuta nada sin que lo pidas, y cada instalación se ve en su pestaña.
- **Historial con filtro:** no guarda lo que parece una contraseña o un token.
- **Actualizaciones firmadas:** se actualiza sola, y solo acepta versiones con la firma de Terminal_Duck.
- **Un registro que no sale de tu equipo:** nunca anota lo que escribes ni lo que muestran las terminales, tapa las claves y tu nombre de usuario, y solo se comparte si tú envías el informe.

<p align="center">
  <img src="assets/plantillas.png" alt="El menú de plantillas: nueve aspectos, cada uno con su patito, sus colores y su letra" height="360">
  <img src="assets/ayuda.png" alt="La guía del botón ?, abierta en el tema de agentes de IA" height="360">
</p>

## Guía de uso

Todo lo que hace la terminal, tema por tema. Dentro de la app, el botón `?` de la barra de pestañas resume lo mismo y `F1` muestra los atajos.

### Atajos

`F1` muestra esta lista dentro de la terminal. De fábrica, casi todos son `Ctrl+Shift` más una letra: una terminal no puede enviar esas combinaciones a un shell, así que ningún atajo le quita una tecla a un programa.

**Todos se pueden cambiar**, también copiar, pegar y los de escribir. En la lista de `F1`, «Cambiar» junto a un atajo y pulsa la combinación nueva. La terminal la comprueba:

- Una combinación que ya usa otro atajo no se guarda, y te dice cuál la usa.
- Una tecla que solo escribe (una letra, `Enter`) y `Ctrl+C` no pueden ser atajos.
- Si la combinación también la usan la shell o los agentes (`Ctrl+K`, por ejemplo), te avisa y decides.

Se guarda en la sección `[shortcuts]` del archivo de configuración, que también puedes editar a mano. «Restablecer» devuelve la combinación de fábrica a un atajo, y «Restablecer todos», a todos. Los títulos de los botones y la guía `?` muestran siempre la combinación actual.

```toml
[shortcuts]
toggle-sidebar = "Ctrl+Alt+B"   # la acción y su combinación
paste = "Ctrl+Shift+V"          # pegar solo con esta
go-to-tab = "Alt+1-9"           # ir a la terminal 1 a 9
```

La tabla muestra los de fábrica:

| Atajo                           | Acción                                                             |
| ------------------------------- | ------------------------------------------------------------------ |
| `Ctrl+Shift+T`                  | Nueva pestaña con el shell predeterminado, sin preguntar           |
| `Ctrl+Shift+W`                  | Cerrar pestaña                                                     |
| `F2`                            | Cambiar el nombre de la terminal en uso, en su pestaña             |
| `Ctrl+Tab` / `Ctrl+Shift+Tab`   | Pestaña siguiente / anterior, dentro del proyecto                  |
| `Ctrl+Shift+RePág` / `AvPág`    | Mover la pestaña en uso a la izquierda / a la derecha, en su grupo |
| `Ctrl+Shift+B`                  | Mostrar u ocultar la barra de proyectos                            |
| `Ctrl+Shift+D`                  | Vista dividida: dos terminales lado a lado, o volver a una         |
| `Ctrl+Shift+K`                  | Panel lateral: el código que escribe el agente y su navegador      |
| `Ctrl+Shift+E`                  | Pasar el teclado a la otra mitad                                   |
| `Ctrl+Shift+←` / `Ctrl+Shift+→` | Dar más sitio a la mitad derecha / izquierda                       |
| `F11`                           | Pantalla completa                                                  |
| `Ctrl+1` … `Ctrl+9`             | Ir a la terminal 1 a 9 del proyecto                                |
| `Ctrl+Shift+↓` / `Ctrl+Shift+↑` | Proyecto siguiente / anterior                                      |
| `Ctrl+Shift+N`                  | Nuevo proyecto                                                     |
| `Ctrl+Shift+M`                  | Menú de terminal nueva: elegir shell o agente de IA                |
| `Ctrl+Shift+P`                  | Menú de plantillas de aspecto                                      |
| `Ctrl+Shift+S`                  | Abrir el archivo de configuración                                  |
| `Ctrl+Shift+O`                  | Abrir la carpeta actual en el explorador de archivos               |
| `Ctrl+Shift+R`                  | Menú de Cinema Duck (SSH), en pausa                                |
| `Ctrl+Shift+A`                  | Piloto automático de la terminal: encender o apagar                |
| `Ctrl+Shift+L`                  | Ver todo lo que el agente plegó o recortó                          |
| `F1`                            | Mostrar u ocultar la lista de atajos                               |
| `Ctrl++` / `Ctrl+-` / `Ctrl+0`  | Texto más grande / más pequeño / tamaño normal                     |
| `Ctrl+Shift+C`                  | Copiar                                                             |
| `Ctrl+C`                        | Copiar si hay texto seleccionado; si no, interrumpir el programa   |
| `Ctrl+V` / `Ctrl+Shift+V`       | Pegar texto, archivos o una imagen                                 |
| `Tab` o `→`                     | Aceptar el comando sugerido en gris                                |
| `Ctrl+.`                        | Aplicar el cambio que propone la línea de ayuda                    |
| `Ctrl+←` / `Ctrl+→`             | Seleccionar el comando carácter a carácter                         |
| `Ctrl+↑` / `Ctrl+↓`             | Seleccionar por filas, si el comando ocupa varias                  |
| `Ctrl+Inicio` / `Ctrl+Fin`      | Seleccionar hasta el principio / el final del comando              |
| `Supr` o `Retroceso`            | Borrar lo seleccionado del comando                                 |
| `Shift+Enter`                   | Línea nueva sin enviar, en agentes de IA                           |
| Clic en un enlace               | Abrir una dirección web en el navegador                            |
| Clic en una ruta                | Mostrar el archivo o la carpeta en el explorador de archivos       |
| Doble clic en un nombre         | Cambiar el nombre de una pestaña, un proyecto o un conjunto        |

### Nombre y color de cada terminal

**El nombre según lo que hace.** Una terminal que no has nombrado tú se llama por lo que hace, y cambia sola:

- Con un agente de IA, la tarea que el propio agente da a la terminal. Claude Code la resume en pocas palabras («Arreglar el login»). Hasta que la da, el nombre del agente.
- Con un comando en marcha, el comando: «npm run dev». Si es muy largo, se corta.
- En el prompt, el nombre del shell, como siempre.
- Solo cuentan los títulos que pone un agente: los que ponen los shells (Git Bash pone su carpeta) u otros programas no cambian el nombre.

La plantilla `title` de `[tabs]` elige cómo se escribe, con huecos que la app rellena:

```toml
[tabs]
title = "{agente}: {tarea}"
```

| Hueco       | Qué pone                                                                                |
| ----------- | --------------------------------------------------------------------------------------- |
| `{tarea}`   | Lo que hace: la tarea del agente, si no, el comando en marcha, y en el prompt, el shell |
| `{agente}`  | El agente abierto, por ejemplo «Claude Code»                                            |
| `{comando}` | El comando en marcha                                                                    |
| `{shell}`   | El nombre del shell, o el que le da su plantilla                                        |

- Un hueco vacío se lleva el separador que tenga al lado: con esa plantilla y sin agente, la pestaña dice «npm run dev», no «: npm run dev».
- Por defecto es `"{tarea}"`. Con `"{shell}"`, las pestañas se llaman como antes.

**Cambiar el nombre.** Cada terminal se llama como quieras, y el nombre que eliges manda: ya no cambia con lo que hace.

- `F2` cambia el de la terminal en uso, en su pestaña.
- También un doble clic en su pestaña o en su fila de la barra lateral, o el lápiz que sale al pasar el ratón por su fila.
- En la barra lateral, `F2` sobre un nombre que tiene el teclado cambia ese, también el de un proyecto o un conjunto.
- `Enter` o salir de la casilla guarda el nombre. `Esc` lo deja como estaba. Un nombre vacío le quita el tuyo: vuelve a llamarse por lo que hace.
- Las terminales de una plantilla, de «Instalar», de una conexión remota y de un agente propio de tu configuración (`[[agents]]`) ya traen su nombre, y lo conservan.
- El nombre se guarda con su proyecto o su conjunto.
- `F2` ya no llega al shell. PowerShell 7 lo usa para cambiar la vista de sus predicciones: si lo usas, elige otra tecla en la lista de atajos (`F1`).

**La carpeta en la pestaña.** Tras el nombre, cada pestaña dice en qué carpeta trabaja su terminal: «PowerShell · ui/src».

- Dentro de su proyecto, la ruta se escribe desde el proyecto, y la carpeta del proyecto, por su nombre: «PowerShell · Terminal_Duck». Fuera, como en la barra de abajo: «~/Descargas».
- Con un agente de IA, la carpeta del agente, la misma que abre «Explorador de archivos».
- Cambia con cada `cd`, y una pestaña que aún no arrancó muestra dónde la dejó la sesión anterior.
- Si no cabe, se corta por el principio, y el nombre se ve antes que la carpeta. Al pasar el ratón se ve entera.
- Un nombre que elijas también la lleva. Esto la quita:

```toml
[tabs]
show_folder = false
```

**El color del agente.** Mientras un agente de IA está abierto en una terminal, su pestaña y su fila de la barra lateral llevan su color, en un tono suave con un borde fino.

- Claude Code terracota, Codex verde, Gemini CLI azul, OpenCode cian y GitHub Copilot CLI morado.
- El color sale al abrir el agente y se va al salir de él. Mientras tanto no cambia, trabaje, pregunte o espere: eso lo dice el patito.
- Un shell, un script o un comando del sistema no cambian de color.
- El agente se reconoce por el comando que lo abre, así que hacen falta las marcas de prompt del shell, como para sus avisos.

**Tarjetas y pestañas.** En la barra lateral, cada terminal de un proyecto o de «General» es una tarjeta, con un hueco entre una y otra. Las terminales de un conjunto forman una sola tarjeta, dividida en partes: cada parte lleva el color del agente abierto en ella y una barra de ese color a la izquierda. Las pestañas de arriba también van separadas, con las esquinas de arriba redondeadas.

**Ordenar y ver las pestañas.** Arrastra una pestaña, o una terminal en la barra lateral, para cambiarla de sitio dentro de su proyecto, su conjunto o «General». Una raya marca dónde cae y `Escape` la deja donde estaba. Las dos barras muestran el mismo orden, que se guarda con la sesión. `Ctrl+Shift+RePág` y `Ctrl+Shift+AvPág` mueven la terminal en uso con el teclado. La barra de pestañas muestra a la vez 4 en una pantalla de portátil y 5 en una de escritorio, de 1600 px o más. Con más, esas llenan la fila y las demás se alcanzan desplazándola.

### Proyectos

Un proyecto es una carpeta con sus terminales, como una carpeta de conversaciones. Se crean con el `+` de la barra lateral, que pide la carpeta.

- Las terminales de un proyecto arrancan en su ruta de inicio: su carpeta, u otra que elijas (ver «Rutas de inicio»).
- La barra de pestañas muestra el proyecto que tienes abierto. La barra lateral los muestra todos.
- Con muchas terminales o proyectos, las dos se desplazan: con la rueda del ratón, también la barra de pestañas, o arrastrando una barra fina que aparece al pasar el ratón y no quita sitio. El borde por el que quedan más se desvanece, y la terminal abierta queda siempre a la vista. Una pestaña se estrecha hasta unas pocas letras antes de que la barra se desplace.
- Cambiar de proyecto no detiene nada: lo que corre en los demás sigue corriendo.
- Al volver a abrir la app, todo vuelve como estaba (ver [Al volver a abrir la app](#al-volver-a-abrir-la-app)).
- «General» agrupa las terminales que no son de ningún proyecto. Vuelve con la sesión, pero no se guarda como un proyecto.
- Quitar un proyecto cierra sus terminales, también las de sus conjuntos. La carpeta no se toca.

Se guarda la lista (nombres, carpetas, qué ejecuta cada terminal y dónde arranca). El texto de las terminales va aparte, con la sesión, y solo en este equipo.

### Rutas de inicio

Cada terminal nueva arranca ya en su carpeta, sin tener que escribir `cd`:

- **General:** en la carpeta de inicio. «Carpeta de inicio», en «Configuración» de la barra lateral, muestra la elegida (`~` es tu carpeta de usuario), y su menú la cambia («Elegir otra carpeta…») o vuelve a tu carpeta de usuario. También es `start_folder` en el archivo de configuración.
- **Un proyecto:** en su carpeta, o en otra que elijas para él, por ejemplo una subcarpeta. El botón de carpeta de su fila, al pasar el ratón, la cambia. Las terminales ya abiertas no se mueven.

**Al cerrar la app.** La sesión guarda la carpeta de cada terminal, así que la app se cierra sin preguntar. Solo si la sesión no se puede escribir y alguna terminal está en otra carpeta que donde arrancaría la próxima vez (hiciste `cd`), pregunta antes de cerrarse: «¿Guardar las rutas para la próxima vez?».

- Lista cada terminal de un proyecto con la carpeta en la que está, marcada. Las que dejes marcadas arrancarán ahí al abrir la app; las demás, en la ruta de su proyecto.
- Una terminal de «General» no se guarda, así que su carpeta se ofrece como carpeta de inicio de General, sin marcar.
- «Guardar y cerrar», «Cerrar sin guardar» o «Cancelar», que deja la app abierta.
- «No volver a preguntar» lo apaga. «Carpeta de inicio», en su apartado «Al cerrar la app», lo vuelve a encender.
- Solo cuentan las carpetas de este equipo: una terminal dentro de WSL o conectada a otra máquina no se ofrece.

Una terminal arranca solo en la carpeta de un proyecto, en la ruta de inicio que elegiste para él, en la carpeta de inicio de General, en una carpeta que guardaste al cerrar, en la que estaba la sesión anterior o, fuera de los proyectos, en tu carpeta de usuario. Si la carpeta guardada ya no existe, arranca en la ruta de su proyecto. Una terminal de un proyecto nunca arranca en tu carpeta de usuario: si la carpeta del proyecto ya no existe, no arranca y lo dice.

### Conjuntos

Un conjunto junta algunas terminales de un proyecto, o de «General», para trabajar con ellas a la vez: por ejemplo, un agente y el servidor que prueba. Es una opción: un grupo no necesita ninguno. En la barra lateral, los conjuntos cuelgan de su grupo, antes de sus otras terminales.

- **Elegir terminales.** En la barra lateral o en las pestañas, `Ctrl+clic` elige una terminal más, o la suelta, y `Mayús+clic` elige todas las que hay entre la última elegida y esa. El primer `Ctrl+clic` elige también la terminal en pantalla. Elegir no cambia lo que ves. Un clic normal suelta todas.
- **Crear al momento.** El botón de conjunto nuevo, en la fila de cada proyecto, crea un conjunto con una terminal del shell por defecto y deja su nombre listo para escribir. Un proyecto puede tener tantos conjuntos como quieras.
- **Cambiar el nombre.** Doble clic o `F2` en la fila de un conjunto.
- **Crear.** Con dos o más terminales de un proyecto elegidas, la línea bajo las pestañas ofrece «Crear conjunto». Escribe su nombre, o deja el que propone, y `Enter` lo crea. «Cancelar» suelta las elegidas. Las terminales siguen corriendo: no se reinician, y pueden venir de otro conjunto del proyecto.
- **Solo de su grupo.** Las terminales elegidas son de un solo proyecto, o todas de «General»: un `Ctrl+clic` en otro grupo empieza de nuevo allí.
- **En General.** «General» también tiene conjuntos, con su botón de conjunto nuevo en su fila. Se guardan en `workspace.json` (`general_sets`), y sus terminales vuelven a ellos al abrir la app. Las suyas arrancan en la carpeta de inicio, como las demás de «General».
- **Abrir terminales.** El `+` de su fila abre una terminal nueva en el conjunto, en la carpeta del proyecto.
- **Llevar una terminal.** Al pasar el ratón por una terminal de la barra lateral, su botón de conjunto la lleva a otro conjunto de su proyecto, o la saca del suyo. Sigue corriendo: no se reinicia. Un conjunto que se queda sin terminales porque pasaron a otro sitio desaparece; uno cuyas terminales cerraste sigue en la lista.
- **Navegar.** La barra de pestañas muestra el conjunto abierto, una terminal a la vez, como un proyecto. `Ctrl+Tab` pasa a la siguiente del conjunto, y `Ctrl+Shift+↓` / `Ctrl+Shift+↑` pasan de grupo en el orden de la barra: General, y cada proyecto seguido de sus conjuntos.
- **Quitar.** La `×` del conjunto lo quita, sin cerrar nada: sus terminales vuelven a su proyecto.
- **Listo para sus agentes.** Crear un conjunto, de cualquiera de las dos formas, enciende «Agentes» si estaba apagado: sus agentes tienen el navegador y las demás terminales desde su próxima sesión. También enciende «Agentes y otras terminales» de DuckBord si estaba apagado, para tus tableros. Un aviso bajo las pestañas dice qué agente recibió qué. `agent_tools = false`, en `[sets]`, lo evita.
- Al volver a abrir la app, los conjuntos siguen dentro de su proyecto, con sus terminales en marcha.

Las terminales de un conjunto arrancan en la carpeta de su proyecto y usan las reglas de su piloto automático, como las demás del proyecto.

**De versiones anteriores.** Hasta la 0.3A un conjunto podía juntar terminales de varios proyectos y de carpetas propias. Al abrir la app, cada terminal pasa a su proyecto. Si en un proyecto quedan dos o más del mismo conjunto, siguen juntas en un conjunto con ese nombre; si queda una sola, pasa a ser una terminal más del proyecto. Una carpeta que se eligió para un conjunto pasa a ser un proyecto con su nombre. Las que arrancaban en tu carpeta de usuario no tenían proyecto y no se conservan, como las de «General».

### Espacio de trabajo

La ventana tiene tres partes, y tú decides cuánto ocupa cada una:

- **La barra de proyectos**, a la izquierda. Arrastra su borde derecho para ensancharla o estrecharla. `Ctrl+Shift+B` la oculta para dejar todo el ancho a las terminales.
- **La terminal.**
- **Una segunda terminal**, a su lado, con la vista dividida.

**Espacio para el texto.** La terminal ocupa todo lo que queda bajo el rótulo: margen de 4 px a los lados (2 px arriba), una barra de desplazamiento fina de 8 px y la línea de ayuda dentro de la barra inferior en lugar de en una fila propia. La barra de desplazamiento es la misma de las listas: está siempre que la terminal tiene historial, tenue, y se marca más al pasar el ratón por la terminal y mientras lees el historial. Arrastrarla recorre el historial, y un clic encima o debajo de ella pasa una pantalla. Un programa a pantalla completa (un editor, un paginador) no tiene historial en la terminal: ahí no sale. La barra inferior y la de herramientas que faltan escriben con la letra de la app, más pequeña (13 px con la letra por defecto), y dicen menos cuanto más estrecha es la ventana: «Piloto automático» pasa a «Piloto» y luego a su icono, y «Faltan 8 herramientas en este equipo» pasa a «Faltan 8». Con la letra por defecto, una ventana de 960 × 600 con la barra lateral abierta tiene 84 columnas y 28 filas.

**Vista dividida.** `Ctrl+Shift+D` pone dos terminales del proyecto lado a lado, y vuelve a una. Si solo hay una, abre otra. La barra de pestañas no tiene botón para ella: ese espacio es para las pestañas.

- Arrastra la línea que las separa para repartir el espacio. Ninguna mitad baja del 20 %.
- Un clic en una mitad le da el teclado. Una línea de color arriba marca cuál lo tiene.
- Elegir otra pestaña la pone en la mitad que tiene el teclado; la otra mitad se queda como está.
- Cerrar una de las dos deja a la otra con toda la ventana.
- Cada mitad tiene su propia barra de carpeta y rama, con su línea de ayuda dentro. Según lo ancha que sea la mitad, los botones de la barra muestran su nombre entero, uno corto o solo su icono.
- La vista dividida es de cada proyecto. La que estaba a la vista vuelve al abrir la app, y los tamaños que elijas se recuerdan.

Los divisores también se mueven con el teclado: lleva el foco a uno con `Tab` y usa las flechas izquierda y derecha.

### Al volver a abrir la app

La app vuelve como la cerraste: las mismas pestañas, en el mismo orden y en sus grupos (General, proyectos y conjuntos), con la misma pestaña a la vista y la misma vista dividida.

- **Cada terminal, en su carpeta:** la última que anunció su shell, si todavía existe.
- **El texto de cada shell:** hasta 5000 líneas, atenuado, con una línea que marca dónde acaba la sesión anterior. El shell nuevo empieza debajo.
- **Lo que se ejecutaba no se ejecuta solo.** La terminal dice «Estaba ejecutando: npm run dev» y deja el comando escrito en el prompt: `Enter` lo ejecuta otra vez. Una conexión de Cinema Duck deja escrito su `ssh`: `Enter` reconecta.
- **Cada agente vuelve a su conversación** (ver abajo).
- **Cada terminal arranca al entrar en su pestaña,** no al abrir la app. Solo las que están a la vista arrancan enseguida.
- **Se guarda cada 30 segundos y al cerrar la ventana.** Si el equipo se apaga de golpe, se pierden como mucho los últimos 30 segundos.

Los procesos no vuelven: un servidor, un editor o un agente arrancan de nuevo.

**Agentes de IA.** Al entrar en su pestaña, el agente retoma su conversación:

| Agente             | Cómo vuelve                                                                                                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code        | `claude --resume <id>`: la misma conversación. La terminal abre Claude Code con su propio `--session-id`; si lo abriste tú, busca su conversación en los archivos de Claude Code |
| Codex              | `codex resume --last`: la última conversación de su carpeta                                                                                                                      |
| Gemini CLI         | `gemini --resume latest`                                                                                                                                                         |
| OpenCode           | `opencode --continue`                                                                                                                                                            |
| GitHub Copilot CLI | `copilot --resume`: abre su lista para elegir                                                                                                                                    |

- Dos Claude Code en el mismo proyecto vuelven cada uno a la suya.
- Si había varios del mismo agente en la misma carpeta y la terminal no sabe cuál es cuál, abre la lista del agente en lugar de adivinar: `claude --resume`, `codex resume`; en Gemini CLI, escribe `/resume`; en OpenCode, `/sessions`.
- Una tarea a medias vuelve hasta donde el agente la guardó: escríbele «continúa». Un permiso que estaba pidiendo no vuelve: lo pedirá otra vez.

**El texto puede contener secretos** (una clave que imprimió un comando). Se guarda solo en este equipo, en la carpeta de datos, que no se sincroniza. Se borra al cerrar la terminal con su ×, y esto lo apaga:

```toml
[session]
restore_screen = false
```

### Mientras escribes un comando

**Sugerencias.** La terminal recuerda los comandos que ejecutas. Al escribir, muestra en gris el más reciente que empieza igual; `Tab` (o la flecha derecha) lo completa. Donde el shell dibuja su propia sugerencia (PowerShell, fish), `Tab` también la acepta. Sin nada en gris, `Tab` sigue siendo el autocompletado del shell. Si ninguno empieza así, sugiere un comando habitual (`gi` propone `git`), solo de programas que tienes instalados.

**Línea de ayuda.** En la barra bajo la terminal, junto a la carpeta, una línea habla del comando que escribes:

- Qué hace: `git commit` «Guarda los cambios preparados en el historial».
- Si es de otro sistema y aquí no existe: `cls` en Linux propone `clear`; `ipconfig` propone `ip addr`.
- Si funciona distinto aquí: `ls -la` en PowerShell propone `ls -Force`; `export PORT=3000` propone `$env:PORT = "3000"`.
- Si parece una errata: `gti` propone `git`.
- Si es fácil arrepentirse: `rm -rf`, `git push --force`, `git reset --hard` y parecidos muestran un aviso. El aviso no impide ejecutar el comando.
- Si el programa no está instalado.

Cuando propone un cambio, `Ctrl+.` o el botón «Cambiar» lo aplican, y sigues escribiendo donde estabas. En el primer prompt de cada terminal la línea muestra un consejo de uso.

La ayuda sale de una lista local de comandos habituales y de los programas instalados en el equipo. No usa internet ni IA, y nada de lo que escribes sale de la app. Solo mira el primer comando de la línea.

**Seleccionar como en un chat.** Selecciona parte del comando y pulsa `Supr` o `Retroceso` para borrarla, o escribe encima para reemplazarla:

- Con el teclado: mantén `Shift` y mueve con las flechas; con `Ctrl+Shift`, por palabras. Funciona también en comandos largos que ocupan varias filas.
- Con el ratón: arrastra sobre el texto del comando.

En el mensaje que escribes a Claude Code se selecciona igual: `Shift` y las flechas (con `Ctrl`, por palabras), o el ratón, arrastrando con `Shift` o sin él. Claude Code no tiene una selección que se pueda borrar: la terminal lleva su cursor con las flechas sobre lo seleccionado, cuenta los caracteres y borra exactamente esos. Si el cursor no va adonde debe, no borra nada.

Todo esto funciona en PowerShell, cmd, Git Bash, bash, zsh, fish y WSL (cuando el shell de la distribución es bash). Solo actúa mientras escribes un comando, o un mensaje a Claude Code para seleccionar: dentro de otro programa (un editor, otro agente de IA) todas las teclas van al programa sin cambios.

- PowerShell y fish ya dibujan su propia sugerencia tras el cursor. Donde la muestran, la terminal no pinta la suya encima.
- En fish, la terminal dibuja esa sugerencia atenuada para distinguirla de lo que escribes.
- En zsh, la terminal lee un archivo de arranque propio, guardado en su carpeta de datos, que carga después los tuyos. Tus archivos de zsh no se tocan.
- En WSL, la ayuda no sabe qué programas hay dentro de Linux: no avisa de erratas ni de programas sin instalar.

Si prefieres seleccionar el comando con `Ctrl` y las flechas, como antes, cámbialo en la configuración. Entonces `Ctrl+←` y `Ctrl+→` dejan de saltar por palabras mientras escribes un comando. En Claude Code se selecciona siempre con `Shift`.

```toml
[input]
select_with = "ctrl"
```

**Qué se guarda.** Los comandos se guardan en un archivo de texto que puedes leer, editar o borrar:

| Sistema | Ruta                                                      |
| ------- | --------------------------------------------------------- |
| Windows | `%LOCALAPPDATA%\terminal\data\history.txt`                |
| Linux   | `~/.local/share/terminal/data/history.txt`                |
| macOS   | `~/Library/Application Support/terminal/data/history.txt` |

- No se guardan los comandos que parecen llevar una credencial (contienen `password`, `token`, `secret`, `apikey` y similares).
- No se guarda un comando que empieza por un espacio. Úsalo cuando no quieras dejar rastro.
- No se guarda lo que escribes dentro de un programa, ni las contraseñas que un programa te pide: la terminal lee el comando de la pantalla, y una contraseña no se muestra.
- Para olvidarlos todos, borra ese archivo (o vacíalo): la terminal empieza de cero.
- `history_size = 0` en `[input]` desactiva el recuerdo; `suggestions = false` oculta las sugerencias; `hints = false` quita la línea de ayuda.

El filtro de credenciales reduce el riesgo, no lo elimina: un secreto escrito de otra forma sí se guardaría.

### Mientras un comando trabaja

Un comando que tarda deja la pantalla quieta, y una pantalla quieta parece colgada. Si un comando sigue en marcha pasado un segundo, la línea de ayuda muestra un patito con chistera que nada sobre olas, una palabra de lo que hace (`Remando`, `Chapoteando`, `Buceando`…) y el tiempo transcurrido:

```
🦆 Remando… 1 min 05 s · Ctrl+C lo detiene
```

- **Cuándo empieza.** Al pulsar `Enter` en el prompt con un comando escrito. Los comandos que acaban antes de un segundo no lo muestran: solo parpadearía.
- **Cuándo acaba.** Cuando el shell vuelve a mostrar su prompt, que es la señal de que el comando terminó (las marcas de prompt, ver [Arquitectura](#marcas-de-prompt)). También con `Ctrl+C`.
- **Cuándo no sale.** Con programas que hablan contigo en lugar de trabajar solos: editores y paginadores (`vim`, `nano`, `less`, `man`, `top`), agentes de IA (`claude`, `codex`, `gemini`, `opencode`, `copilot`, `aider`), conexiones remotas (`ssh`, `telnet`), consolas abiertas sin argumentos (`python`, `node`, `pwsh`, `psql`…) y contenedores con terminal (`docker run -it`). Tampoco con programas que ocupan la pantalla entera.
- **Si escribes en el programa** (responder a una pregunta, una contraseña), el patito se va hasta el próximo comando: el programa está hablando contigo.
- **Colores.** Los del patito del rótulo, sacados de la plantilla en uso; el agua usa el cian de la plantilla.
- **Movimiento.** Un fotograma cada 140 ms. Si el sistema pide reducir el movimiento, nada a un tercio de esa velocidad: sigue moviéndose porque su trabajo es mostrar que algo pasa.
- Vive en la barra bajo la terminal, en el sitio de la línea de ayuda, y aparece también con `hints = false`.

Un programa que espera tu respuesta sin que hayas escrito nada todavía (una pregunta de `Read-Host`, por ejemplo) se ve igual que uno que trabaja: el patito sigue nadando hasta que escribes.

**Mientras algo se instala**, el patito trabaja de ingeniero: con casco de obra naranja, golpea con una llave inglesa que saca chispas, y la línea dice `Instalando`, `Atornillando`, `Apretando tuercas` o `Montando piezas`.

- Sale con los gestores de paquetes cuando instalan o actualizan: `winget install`, `npm install`, `pip install`, `cargo install`, `sudo apt-get install`, `pacman -S`, `brew install`, `Install-Module`, `wsl --install` y más. También con un script de instalación que se descarga y se pasa a un shell (`curl … install.sh | sh`).
- Sale también en las pestañas que abren «Instalar» de la barra de herramientas y el menú de agentes, desde el primer segundo.
- Los demás comandos de esos programas (`npm run build`, `pip list`, `winget search`) siguen con el patito que nada.

**En las pestañas y en la barra lateral.** Un patito pequeño, con los mismos colores, dice en la pestaña y en la fila de la barra lateral qué hace cada terminal, aunque no la estés mirando. Su nombre, para lectores de pantalla, dice qué hace y desde cuándo. Hace una de estas cosas:

- **Nada** mientras la terminal trabaja, o **trabaja de ingeniero** si lo que hace es instalar algo.
  - Comandos: los mismos que el patito de la barra inferior, pasado un segundo.
  - Agentes de IA: mientras piensan o usan sus herramientas. Claude Code lo dice con su línea de trabajo, encima de su prompt: un verbo acabado en «…» y el tiempo («✻ Fiddle-faddling… (54m 15s · ↓ 93.6k tokens)»); hasta la 2.1.346 también decía abajo «esc to interrupt». Codex muestra abajo «esc to interrupt» y Gemini CLI «esc to cancel». Con la transcripción detallada de Claude Code abierta (`ctrl+o`), su última línea dice «working · Showing detailed transcript» mientras trabaja.
- **Mira un «?» amarillo**, que parpadea, y aletea mientras un agente espera tu respuesta para seguir: un permiso, aprobar su plan o una pregunta con opciones («enter to select · esc to cancel» en Claude Code). Sale aunque estés mirando esa terminal. Si no la estás mirando, el número amarillo sale también, a su lado.
- **Celebra** cuando un agente termina su trabajo y aún no lo has visto: salta sobre el agua con el pico abierto y las alas arriba, entre destellos amarillos, cian y rojos. Va con la «:D» (ver «Cuando un agente termina») y se va con ella; mientras tanto no se duerme.
- **Se queda bajo una nube de tormenta** cuando un comando o el trabajo de un agente acaba en un error y aún no lo has visto: mojado, con el ojo rojo y hundido en el agua, mientras la nube le llueve encima y de vez en cuando cae un rayo. Va con la «:(» (ver «Cuando algo falla») y se va con ella.
- **Busca la conexión** cuando no hay internet: mira adelante, atrás y arriba mientras las barras de señal, sobre su pico, intentan llenarse (nunca las cuatro) y se apagan.
  - Sale en las terminales con agente, trabaje, espere tu mensaje o haya terminado, y en las que no hacen nada. Un comando en marcha sigue con su patito, porque puede no necesitar la red, y un agente que te pregunta algo sigue mirando su «?».
  - Lo dice Windows, por la comprobación que ya hace para su icono de red: la app le pregunta cada 3 segundos, sin enviar nada a la red. Cuenta como perdida tras dos respuestas seguidas sin internet, porque al cambiar de red Windows dice «sin internet» un momento. En otros sistemas, lo dice la vista web: solo sabe si hay red.
  - Un agente que trabajaba sigue contando como ocupado para las demás terminales.
- **Se aburre** cuando el shell espera en su prompt, sin agente, y en 10 segundos no ha pasado nada: entorna el ojo, suelta unos «...» que salen de uno en uno, bosteza con el pico abierto y parpadea.
- **Duerme**, con el ojo cerrado y una «z» que sube, cuando no hay nada en marcha y lleva un rato sin pasar nada: 5 minutos en un shell sin agente (tras aburrirse) y un minuto para un agente que espera tu siguiente mensaje, que no se aburre: está esperando.
  - Nada en marcha: el shell espera un comando en su prompt (hacen falta las marcas de prompt) o el agente espera tu siguiente mensaje. Un editor o una consola abiertos sí son algo en marcha.
  - El tiempo cuenta desde lo último que pasó: una tecla, una línea del shell, un cambio en la pantalla del agente o el agente que termina.
  - Un agente cuya pantalla sigue cambiando no se duerme, aunque abajo no diga que trabaja: por ejemplo, con otro aviso en esa línea. Su contador y su animación cambian, y en reposo su pantalla se queda quieta.
  - Lo que escribes o pegas lo despierta. Cambiar de pestaña o mover el ratón, no.

Si el grupo está plegado, su cabecera muestra un solo patito: el que pregunta si alguna terminal pregunta; si no, el que busca la conexión; si no, el que nada; si no, el que está bajo la tormenta; si no, el que celebra; se aburre solo cuando ninguna trabaja, pregunta ni acaba de terminar, y duerme solo cuando ninguna se aburre. Los patitos que hacen lo mismo se mueven a la vez, y un reloj solo corre mientras alguno está a la vista. Si el sistema pide menos movimiento, van más despacio, pero se mueven.

### Dónde estás

Bajo cada terminal hay una barra. A la izquierda dice dónde estás; a la derecha, lo que puedes hacer desde ahí:

- **La carpeta** en la que está el shell. Tu carpeta personal se escribe `~`. Si la ruta no cabe, se corta por el principio; al pasar el ratón se ve entera.
- **La rama de Git**, cuando la carpeta está dentro de un repositorio. Si no hay rama (estás en un commit suelto), muestra el principio del commit.
- **Explorador de archivos**: abre esa carpeta en el explorador del sistema.
- **Cinema Duck**, en gris: está en pausa (ver más abajo).

La barra sigue al shell: se actualiza después de cada comando (`cd`, `git switch`...) y al volver a la ventana. Funciona en PowerShell, cmd, Git Bash, bash, zsh y fish.

Con Claude Code, la barra y el explorador siguen la carpeta en la que trabaja ahora, también si entró en una subcarpeta: la leen de la conversación que guarda. Con otro agente u otro programa (un editor), muestran la última carpeta que anunció el shell, donde arrancó. En una terminal de un proyecto, esa es la carpeta del proyecto, nunca tu carpeta de usuario.

- La rama se lee de los archivos del repositorio. No hace falta tener Git instalado y no se ejecuta nada.
- En WSL la barra muestra la carpeta de Linux, sin rama, y el botón del explorador queda desactivado: esa carpeta está dentro de Linux.
- En PowerShell, si entras en el registro (`cd HKLM:`), la barra sigue mostrando la última carpeta de archivos.
- Las carpetas compartidas por otro equipo (`\\servidor\carpeta`) no se muestran. Mirarlas enviaría tus credenciales a ese equipo sin que lo hayas pedido.

### Cinema Duck

**En pausa.** Cinema Duck será una app aparte. De momento su botón sale en gris, `Ctrl+Shift+R` no hace nada y la app no lee tu configuración de SSH. Mientras, escribe `ssh` y el equipo en la terminal. Lo que sigue es cómo funciona cuando está activo.

«Cinema Duck», en la barra bajo la terminal (su icono es la pantalla de un cine), abre una terminal en otro equipo por SSH: un servidor, otra máquina de tu red, una Raspberry Pi.

- El menú lista los equipos que ya tienes en tu configuración de SSH (`~/.ssh/config`), por su nombre.
- «Otro equipo…» pide el equipo a mano, como `usuario@equipo` o solo `equipo`. `Enter` conecta, `Esc` cancela.
- La conexión se abre en una pestaña nueva de tu shell, que ejecuta `ssh` a la vista. Al cerrar la conexión, el shell sigue ahí.

La conexión siempre sale de tu equipo hacia el otro, con el programa `ssh` del sistema. La terminal no acepta conexiones de fuera y no abre ningún puerto: nadie puede controlar tu equipo a través de ella.

- De tu configuración de SSH solo se leen los nombres de los equipos, nunca las claves. Las líneas `Include` no se siguen.
- El nombre del equipo solo admite letras, números, puntos, guiones y guiones bajos. Así un texto pegado por error no puede colar otro comando ni una opción de `ssh`.
- Para un puerto distinto u otras opciones, guarda el equipo en `~/.ssh/config` o escribe el comando `ssh` tú mismo.
- En la pestaña remota, la barra sigue mostrando la carpeta de tu equipo: el shell del otro lado no anuncia la suya.

### Comandos de Linux

En Linux, la terminal abre primero tu shell de inicio de sesión. La ayuda al escribir funciona en bash, zsh y fish.

En Windows hay tres formas de usar comandos de Linux:

- **En PowerShell y cmd.** Si tienes Git para Windows, sus herramientas Unix (`grep`, `ls`, `cat`, `touch`, `sed`, `awk`, `head`, `tail`, `which` y más) funcionan también ahí. Su carpeta se añade al final del PATH de cada pestaña: no sustituye a ningún programa de Windows y el PATH del sistema no cambia. Se desactiva con `linux_commands = false` en la configuración.
- **En Git Bash.** Un bash completo con esas mismas herramientas.
- **En WSL.** Una distribución Linux real, con `apt`, `sudo` y todo lo demás.

En PowerShell, `ls`, `cat`, `rm`, `cp` y `mv` son nombres de comandos propios de PowerShell y no aceptan las opciones de Linux. La línea de ayuda avisa y propone la forma de PowerShell.

### Herramientas que faltan

La terminal conoce 14 herramientas habituales. Las que faltan en tu equipo salen en una barra bajo las pestañas, con la letra de la app:

- **Lo básico:** Git, Node.js, Python, Docker y GitHub CLI.
- **Lenguajes:** Rust, Go, Java (JDK) y .NET SDK.
- **Shell y utilidades:** PowerShell 7 y WSL (en Windows), ripgrep, fzf y jq.

Primero propone las que te sirven ahora:

- **Las que pide tu proyecto**, el de la terminal en uso, por los nombres de sus archivos:
  - `package.json` pide Node.js y `Cargo.toml`, Rust;
  - `pyproject.toml` o `requirements.txt` piden Python, y `go.mod`, Go;
  - `pom.xml` o `build.gradle` piden Java, y un `.csproj` o un `.sln`, .NET;
  - un `Dockerfile` o un `compose.yaml` piden Docker, y un repositorio, Git.
  - Dentro de un repositorio cuentan también las carpetas de encima, hasta su raíz, sin pasar de tu carpeta personal. Solo se leen nombres de archivo, nunca su contenido.
- **Las que necesitan los agentes de IA:** Node.js, porque se instalan con npm, y en Windows Git, que Claude Code necesita.

«Ver todas» abre la lista de todo lo que falta, por grupos, con lo que hace cada herramienta. «Ahora no» deja de proponer las recomendadas hasta que cierres la terminal. «No volver a mostrar» oculta para siempre la lista completa y lo que piden los agentes; lo que pide un proyecto se sigue proponiendo.

Al escribir un comando de una herramienta que falta (`cargo`, `python`, `rg`…), la línea de ayuda lo dice y ofrece instalarla: `Ctrl+.` o «Instalar».

Nada se instala sin un clic:

- «Instalar» abre una pestaña que ejecuta el comando del gestor de paquetes del sistema: winget en Windows; apt, dnf, pacman o Homebrew en Linux. Ves cada paso, y el comando exacto sale al pasar el ratón por el botón.
- Sin un gestor conocido, la barra da la página de descarga.
- Al cerrar esa pestaña, o al volver a la ventana, la terminal comprueba otra vez qué hay instalado.

WSL cuenta como instalado cuando tiene una distribución de Linux. Python no cuenta si solo está el acceso a la Microsoft Store que trae Windows.

### Enlaces y rutas

Lo que un programa imprime y se puede abrir queda subrayado al pasar el ratón, con el puntero de mano. Un clic lo abre, como en una página web (`Ctrl+clic` también sirve), según lo que sea:

- **Una dirección web** (`https://...`) se abre en tu navegador.
- **Una carpeta** se abre en el explorador de archivos.
- **Un archivo** se muestra seleccionado dentro de su carpeta, en el explorador de archivos.

Se reconocen rutas completas (`C:\Users\ana\notas.txt`, `/etc/hosts`), desde tu carpeta personal (`~/web`), relativas a la carpeta en la que estás (`src/app.ts`, `README.md`) y direcciones `file://`. Una ruta con espacios se reconoce si va entre comillas. El número de línea que añaden los compiladores (`src/app.ts:12:5`) se ignora.

- Solo se subraya lo que existe en tu equipo. Una palabra que parece una ruta y no lo es no se convierte en enlace.
- Al pasar el ratón sobre la ruta de una imagen (PNG, JPG, WebP o GIF), la imagen real aparece junto al puntero.
- Un archivo nunca se ejecuta ni se abre con su programa: solo se muestra en el explorador. Lo que imprime un programa no es de fiar, y abrir así un ejecutable lo pondría en marcha.
- Las rutas de otro equipo (`\\servidor\carpeta`) no se abren.
- Arrastrar sobre un enlace selecciona su texto sin abrirlo, y un doble clic selecciona una palabra sin abrirlo.
- Los programas que marcan sus enlaces (OSC 8), como Claude Code, los abren con un clic aunque ocupen varias filas. La terminal anuncia que los muestra con la variable `FORCE_HYPERLINK=1` en cada shell; si ya la tienes definida, se respeta tu valor.
- Una ruta sin marcar que no cabe en una fila y sigue en la siguiente no se reconoce.
- En WSL las rutas son de Linux y no se pueden mostrar desde aquí.

### Pegar archivos e imágenes

Una terminal solo recibe texto, así que un archivo entra como su ruta. Es lo que esperan los programas, y la mayoría de los agentes de IA adjuntan la imagen cuya ruta reciben.

- **Archivos copiados** en el explorador: `Ctrl+V` escribe sus rutas, separadas por espacios.
- **Una imagen** del portapapeles (una captura de pantalla, una imagen copiada de una web): `Ctrl+V` la guarda como archivo PNG y escribe la ruta de ese archivo.
- **Una captura de pantalla** (`Windows+Shift+S`): la herramienta de recortes deja en el portapapeles la imagen y, además, un archivo suyo en una carpeta oculta que Windows vacía sola y que los agentes no pueden leer. La terminal la trata como imagen: la guarda como `Screen Shot 1.png`, `Screen Shot 2.png`… en la carpeta de imágenes pegadas, y un agente la recibe directamente, como cualquier imagen.
- **Una imagen en un agente de IA:** si en la terminal está abierto un agente que lee imágenes del portapapeles, `Ctrl+V` se la pasa directamente y el agente la adjunta como imagen (`[Image #1]` en Claude Code, `[Image 1]` en OpenCode). La terminal le envía la tecla con la que ese agente pega imágenes y el agente lee el portapapeles por su cuenta:

  | Agente      | Tecla que recibe                                                      | Comprobado             |
  | ----------- | --------------------------------------------------------------------- | ---------------------- |
  | Claude Code | `Alt+V` en Windows (también dentro de WSL), `Ctrl+V` en Linux y macOS | En su código y en vivo |
  | OpenCode    | `Ctrl+V`                                                              | En su código y en vivo |
  | Codex       | `Ctrl+V`                                                              | Según su documentación |
  | Gemini CLI  | `Ctrl+V`                                                              | Según su documentación |

  Una ruta no bastaría: un agente no lee archivos fuera de las carpetas que tiene permitidas (en Claude Code, por ejemplo, con `blockReadsOutsideWorkingDirectories`), y la imagen guardada por la terminal está fuera de tu proyecto. La terminal sabe qué agente está abierto por el comando que lanzaste (desde el menú o escrito en el prompt), hasta que vuelve el prompt del shell. Con cualquier otro programa, la imagen entra como ruta.

- **Miniatura:** al pegar o soltar una imagen, una tarjeta sobre la terminal muestra la imagen real, con su nombre y a dónde fue (adjuntada a un agente o pegada como ruta). Se va sola a los 5 segundos, deslizándose, o antes con su botón × o con el siguiente comando. Mientras el ratón está encima, espera.
- **Varias imágenes:** se apilan como cartas, la última delante, hasta 5. Al pasar el ratón se abren en columna; cada una se cierra con su ×, y «Cerrar todas» las quita de una vez.
- **Arrastrar y soltar** archivos sobre la ventana hace lo mismo, en la terminal que tienes abierta.
- **Texto**: se pega como siempre.

Sirve cualquier tipo de archivo (imágenes, PDF, documentos, hojas de cálculo, código, comprimidos), menos los vídeos, que se omiten con un aviso en la barra inferior.

- Cada ruta se escribe como la lee el shell de esa terminal. Si tiene espacios u otros caracteres especiales va entre comillas, así el nombre de un archivo nunca se ejecuta como comando. En WSL, `C:\carpeta` se escribe `/mnt/c/carpeta`.
- Nada se ejecuta al pegar: la ruta queda escrita y tú decides qué hacer con ella.
- Si el portapapeles tiene a la vez texto y una imagen (pasa al copiar celdas de una hoja de cálculo), se pega el texto.
- Las imágenes pegadas se guardan en tu equipo y se borran solas a los 7 días:

| Sistema | Carpeta                                              |
| ------- | ---------------------------------------------------- |
| Windows | `%LOCALAPPDATA%\terminal\data\pasted`                |
| Linux   | `~/.local/share/terminal/data/pasted`                |
| macOS   | `~/Library/Application Support/terminal/data/pasted` |

### Agentes de IA

El `+` de la barra de pestañas, y el `+` de cada proyecto en la barra lateral, abren el menú de pestaña nueva para elegir qué será, con tres grupos: shells, agentes instalados y agentes que se pueden instalar. Un agente se abre en una pestaña normal del shell por defecto: al salir del agente, el shell sigue ahí.

**Claude Code, en su vista clásica.** Claude Code tiene dos vistas. La de pantalla completa, la que elige por defecto desde mayo de 2026, dibuja la conversación en una pantalla aparte: la terminal no guarda historial y su barra no puede recorrerla. En Terminal_Duck, Claude Code abre su vista clásica, y la conversación queda en el historial de la terminal: la barra la recorre, y la selección, los enlaces y los avisos funcionan sobre ella.

- Pierde lo que da la otra vista: pintar sin parpadeo y el ratón dentro de Claude Code.
- Sin hueco bajo su caja. En esta vista, cuando lo de debajo de la caja se acorta (se cierra el menú de `/`, respondes una pregunta, se va la lista de tareas), Claude Code borra esas filas y nada baja a ocuparlas. Mientras corre un agente, Terminal_Duck deja esas filas vacías bajo la pantalla y muestra encima lo anterior del historial: la caja sigue abajo. La salida nueva lleva la vista al final, y si subes con la rueda, la vista no se mueve hasta que vuelves abajo. Lo mismo vale para Gemini CLI, Codex y los demás agentes.
- Si eliges la vista con `CLAUDE_CODE_NO_FLICKER` o `CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN` en tu entorno, manda la tuya.
- Vale para las terminales que se abren después del cambio. Esto deja elegir a Claude Code:

```toml
[claude_code]
classic_view = false
```

Para añadir un agente o herramienta que la terminal no conoce, edita el archivo de configuración:

```toml
[[agents]]
name = "Aider"
command = "aider"
```

#### Líneas que un agente oculta

Claude Code pliega lo largo para que quepa en pantalla. Esas marcas se abren con un clic, y la línea de ayuda explica cómo verlas:

- **«… +70 lines»** o **«(ctrl+o to expand)»**, bajo algo que ya hizo: un clic, o `Ctrl+O`, muestra todo lo plegado, y `Ctrl+O` otra vez vuelve a la conversación. La terminal no usa `Ctrl+O` para nada: llega siempre a Claude.
- **«↑ 66 more lines»**, bajo un cambio que pide permiso para hacer (un archivo largo, por ejemplo): el resto del cambio está encima. Un clic, o `Re Pág`, lo muestra en la propia vista de Claude, y `Ctrl+Fin` vuelve a la pregunta. Mientras miras arriba, la pregunta sigue esperando: no cuenta como respondida ni vuelve a sonar.
- **`Ctrl+Shift+L`** hace lo mismo desde el teclado: si el agente pregunta, muestra el resto del cambio; si no, todo lo plegado. Sin Claude Code delante, la combinación llega al programa.
- **«✂ N lines hidden»**, en versiones anteriores de Claude Code: la vista previa se recorta a las filas que caben en la ventana. Más filas muestran más líneas: `F11` (pantalla completa) o `Ctrl -` (letra más pequeña).

Lo que se ve es lo de Claude, entero y tal como lo hará: la terminal solo pulsa sus teclas por ti y no responde a nada.

### Cuando un agente te pregunta algo

Un agente de IA se queda parado hasta que respondes en tres casos: cuando pide permiso (editar un archivo, ejecutar un comando), cuando su plan espera tu aprobación y cuando te hace una pregunta con opciones. La terminal te avisa igual de los tres:

- Suena un patito de hule: tres graznidos cortos y claros, una vez por pregunta, que se oyen aunque tengas música. No suena si estás mirando esa terminal: su pestaña está a la vista y la ventana es la que usas.
- Un número amarillo aparece en la pestaña del agente, en su proyecto de la barra lateral y en el título de la ventana. En la barra de tareas, sobre el icono, sale una bola amarilla y brillante con el número, como el patito. Si la ventana no es la que usas, su botón de la barra de tareas se ilumina.
- Si la ventana no es la que usas (tapada, minimizada o en otra pantalla), el sistema muestra un aviso con lo que pide el agente: «Claude Code espera tu permiso: editar styles/site.css», «Claude Code espera que apruebes su plan» o «Claude Code te pregunta algo», con su pregunta. En Windows, si los avisos del sistema están apagados, no se ve, y el resto sigue igual.
- Avisa también con la ventana en segundo plano: la terminal le pide a WebView2 que no frene sus relojes cuando la ventana está tapada o minimizada.
- Si la ventana es la que usas lo dice Windows, cada vez: delante de las demás y sin minimizar. WebView2 no sirve para eso, porque sigue creyendo que tiene el foco después de minimizar la ventana desde la barra de tareas. Así avisa igual en la primera hora que en la décima, pida lo que pida el agente.
- Cada graznido abre su propio audio y lo cierra al acabar. Un audio abierto toda la sesión puede quedarse mudo sin decirlo, por ejemplo si el sistema cambia de altavoz.
- El número se va al responder, o en cuanto entras en la pestaña del agente aunque aún no hayas respondido. También se va con un clic o una tecla en ella: al volver de minimizar, Windows no siempre avisa de que la ventana tiene el foco. Una pregunta nueva lo vuelve a mostrar. Si llega mientras miras esa terminal, no se cuenta.

**Cuando un agente termina.** Si un agente trabajó al menos 2 segundos y queda esperando tu siguiente mensaje, la terminal avisa igual que con una pregunta, con el mismo patito, pero muestra «:D» en lugar del número: así sabes que no pide nada, que ya acabó.

- La «:D» sale en su pestaña, en su fila y su proyecto de la barra lateral, en el título de la ventana y, en Windows, sobre el icono de la barra de tareas. Con la ventana tapada, el sistema avisa: «Claude Code terminó».
- Espera 1,5 s antes de avisar, por si el agente solo estaba entre dos pasos. No avisa si estás mirando esa terminal.
- Una pregunta va primero: mientras un agente espera tu respuesta, se ve su número y no la «:D».
- Se va igual que el número: al entrar en su pestaña, con un clic o una tecla en ella, o cuando el agente vuelve a trabajar.
- `done = false` en `[notifications]` lo apaga; las preguntas siguen avisando.

**Cuando algo falla.** Si un comando que tardó más de un segundo acaba con un código de error (`npm run build`, `cargo test`…) o el trabajo de un agente acaba en un error de la API, la terminal avisa igual, con el mismo patito, pero muestra una «:(» roja en lugar del número, y su patito se queda bajo una nube de tormenta.

- Comandos: el shell dice con qué código acabó cada uno (ver «Marcas de prompt»). Un comando que paras con `Ctrl+C` no cuenta. cmd no dice cómo acaban sus comandos, así que en cmd no avisa.
- Agentes: Claude Code, cuando su último mensaje, encima de su prompt, dice «⎿ API Error…». Un error más arriba, seguido de un mensaje que salió bien, ya pasó.
- La «:(» sale en su pestaña y en su fila y su proyecto de la barra lateral, y la barra de tareas parpadea. Con la ventana tapada, el sistema avisa: «npm run build» falló, o «Claude Code acabó en un error».
- No avisa si estás mirando esa terminal: ya lo ves fallar. Se va igual que la «:D», o cuando esa terminal vuelve a trabajar.
- `failed = false` en `[notifications]` lo apaga.

```toml
[notifications]
sound = true      # el patito
volume = 0.5      # de 0 a 1
badge = true      # los números, la «:D» y la «:(»
system = true     # el aviso del sistema
done = true       # avisar también cuando un agente termina
failed = true     # y cuando un comando o un agente acaba en un error
```

La terminal reconoce la pregunta leyendo el final de la pantalla del agente, porque ninguno avisa de otra forma: ni campana ni notificación. La lee cuando el agente deja de escribir, y como mucho a los 0,6 s aunque no pare (una animación mientras trabaja). Al volver a su pestaña o a la ventana, la lee otra vez.

- **Claude Code** se reconoce entero.
  - Sus permisos: qué pide, qué archivo o comando, y con qué teclas se responde.
  - Su plan: «Would you like to proceed?» en el modo plan.
  - Cualquier pregunta con opciones: una respuesta marcada («❯ 1.») y abajo la tecla para dejarla («esc to cancel», «Esc to exit»). Sus propios menús, los que abres tú (`/model`), dicen «enter to save» y no cuentan.
- **Codex, Gemini CLI, OpenCode y GitHub Copilot CLI** se reconocen por las palabras de su petición de permiso.
- El agente se reconoce también si lo abres con un comando pegado junto con su Enter.

### Panel lateral: código, navegador y DuckBord

El botón del extremo derecho de la barra de pestañas, o `Ctrl+Shift+K`, abre un panel a la derecha de las terminales. Su borde se arrastra, y nunca ocupa más de media ventana. Tiene tres pestañas: «Código», «Navegador» (en Windows) y [«DuckBord»](#duckbord-tus-tableros-en-la-terminal).

**Código.** Muestra los archivos que cambian en la carpeta de la terminal en uso, el último arriba, y el elegido como en un editor de código: sobre un gris oscuro hecho con los colores del aspecto, con la letra monoespaciada de siempre (Consolas en Windows), los colores de su lenguaje (TypeScript, JavaScript, Rust, Python, Go, Java, C, C#, PHP, CSS, JSON, TOML, YAML, SQL, shell, HTML y Markdown, entre otros, con la paleta del aspecto), los números de línea quietos mientras el código se desplaza a un lado y una barra junto a ellos en las líneas que cambiaron. Arriba dice el lenguaje y las líneas, y tiene «Ir al cambio», «Ajustar» las líneas largas (se recuerda) y «Copiar» el archivo. Sigue al último cambio hasta que eliges un archivo. Se salta `.git`, `node_modules`, `target`, `dist`, `build` y las demás carpetas de compilación, y no muestra archivos de más de 512 KB ni los que no son texto.

**Navegador.** Una fila junta «Segundo plano», las pestañas del navegador del panel y un `+`, que abre una pestaña nueva: escribe una dirección, o lo que quieras buscar (DuckDuckGo). Usa el motor de Edge (WebView2) dentro de la ventana, con un perfil aparte: sin tus cuentas, cookies ni contraseñas, y se vacía al cerrar la app. Solo abre páginas `http` y `https`, no descarga archivos, y lo que una página abriría en una ventana nueva se abre como otra pestaña del panel.

**Navegador para agentes.** Codex trae su propio navegador; los demás agentes de terminal no. Con «Agentes» encendido, en «Configuración › Extensiones» de la barra lateral (arriba, en «Para tus agentes»), la terminal añade el navegador como servidor MCP (`terminal-duck-browser`) a Claude Code (con `claude mcp add --scope user`), Gemini CLI (`~/.gemini/settings.json`), OpenCode (`~/.config/opencode/opencode.json`) y GitHub Copilot CLI (`~/.copilot/mcp-config.json`), solo a los instalados. Lo usan desde su siguiente sesión. Al apagarlo, se quita de cada uno; el resto de esos archivos no cambia, y uno con comentarios no se toca: el panel lo dice.

Cuando un agente abre una página, el panel se abre en esa pestaña, marcada con el color del agente, y una línea dice qué hace («Claude Code usa el navegador · Hace clic en «Buscar»»). Su puntero, una flecha con su color y su nombre, se mueve hasta cada sitio donde hace clic o escribe. «Detener» le quita la pestaña: lo que intente después en el navegador se le rechaza, hasta que pulses «Dejar que siga».

| Herramienta          | Qué hace                                                         |
| -------------------- | ---------------------------------------------------------------- |
| `browser_open`       | Abre una página en una pestaña nueva y la lee                    |
| `browser_navigate`   | Lleva su pestaña a otra dirección                                |
| `browser_snapshot`   | Lee la página: título, texto y lo que se puede pulsar o rellenar |
| `browser_click`      | Hace clic en un elemento de la lectura (`e1`, `e2`…)             |
| `browser_type`       | Escribe en un campo, y pulsa `Enter` si se le pide               |
| `browser_press_key`  | Pulsa una tecla                                                  |
| `browser_scroll`     | Baja o sube por la página                                        |
| `browser_screenshot` | Una imagen de lo que se ve                                       |
| `browser_back`       | La página anterior                                               |
| `browser_wait`       | Espera a la página, hasta 10 segundos                            |

**Segundo plano: BrowserSkynnet.** [BrowserSkynnet](https://github.com/DevKAlpha/BrowserSkynnet_MCP) es un programa aparte: un navegador sin ventana en el que los agentes trabajan sin mover tu ratón, con un perfil propio que guarda las sesiones que inicies en él. Si está instalado, «Agentes» también lo añade a los cinco agentes como servidor MCP (`browser-skynnet`). Terminal_Duck no lo instala ni lo arranca: lo arranca el agente que lo usa. Mientras trabaja, «Segundo plano» muestra cada pestaña que abrió, con su color, lo que hace y su puntero, y puedes detenerlo.

**De serie.** «Agentes» viene encendido: la primera vez que abres la app, lo enciende si nunca tocaste ese interruptor, y un aviso dice qué agente recibió qué. Si lo apagas, no vuelve a encenderse. Lo mismo hace con «Agentes y otras terminales» de DuckBord.

El navegador funciona solo en Windows por ahora; en Linux el panel muestra el código y DuckBord.

### Terminales que trabajan juntas

Con «Agentes» encendido, los cinco agentes conocidos, Codex incluido, reciben un segundo servidor MCP, `terminal-duck`, con el que trabajan con las demás terminales de la ventana, sea cual sea su conjunto, su proyecto o su agente. Claude Code lo recibe con `claude mcp add --scope user`, Codex con `codex mcp add`, y los demás en el mismo archivo que el navegador.

| Herramienta                           | Qué hace                                                                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `terminals_list`                      | Todas las terminales: id, nombre, proyecto, conjunto, carpeta, agente y estado (`working`, `asking`, `free`, `shell`). La suya lleva `you` |
| `terminal_send {to, text}`            | Un mensaje para el agente de otra terminal                                                                                                 |
| `terminal_read {id, lines}`           | Las últimas líneas que muestra otra terminal: 60 si no se dice, 400 como mucho                                                             |
| `terminal_open {task, agent?, name?}` | Abre una terminal en su proyecto y su conjunto, con un agente instalado (el suyo si no se dice) y una tarea                                |

- **Entrega.** Un mensaje se escribe en la caja del otro agente como un pegado, seguido de `Enter`, cuando ese agente está libre: no mientras trabaja ni mientras te pregunta algo, no si escribiste en esa terminal en los últimos 3 segundos y, en Claude Code, solo con su caja vacía. Hasta entonces espera en su cola, que guarda 20 como mucho. Empieza por «Mensaje de la terminal 3 («API», conjunto «Backend»), por Terminal_Duck:» y acaba diciendo cómo responder. Funciona igual con cualquier agente, porque es lo que escribirías tú.
- **Una terminal nueva.** `terminal_open` la abre sin cambiar lo que ves, con el comando del agente instalado, nunca con uno de la petición. Empieza en la carpeta en la que está la terminal que la pide. Su tarea le llega como primer mensaje en cuanto el agente está listo.
- **El patito mensajero.** Con cada mensaje, un patito con una carta vuela de la pestaña que lo envía a la que lo recibe, o entre sus tarjetas de la barra lateral si las pestañas no están a la vista. Mientras dos terminales trabajan juntas (un mensaje en los últimos 10 minutos y una de las dos trabajando), sus pestañas muestran dos patitos con el color del compañero y una línea une sus tarjetas en la barra lateral. Con menos movimiento pedido por el sistema, el patito no vuela.
- **Detener.** Pulsar los dos patitos de una pestaña detiene los mensajes entre esas dos terminales, y descarta los que esperaban; otra pulsación los deja pasar.
- **Límites.** Una terminal envía 20 mensajes por minuto como mucho, para cortar dos agentes que se responden sin fin. Un mensaje va sin caracteres de control y con 4000 caracteres como mucho. Nunca se escribe en un shell sin agente, ni en la propia terminal.

Funciona solo en Windows por ahora, por la misma tubería que el navegador para agentes.

### Extensiones: lo que instalaste de terceros

«Extensiones», en «Configuración» de la barra lateral, reúne lo que añadiste de terceros, leído de los archivos donde cada programa lo guarda:

- **Servidores MCP** de Claude Code (`~/.claude.json` y `.mcp.json` del proyecto), Codex (`~/.codex/config.toml`), Gemini CLI (`~/.gemini/settings.json`), OpenCode (`~/.config/opencode/opencode.json`) y GitHub Copilot CLI (`~/.copilot/mcp-config.json`), también los que traen sus plugins y extensiones.
- **Plugins, skills, comandos y hooks:** los plugins de Claude Code y sus catálogos, las skills (`SKILL.md`) de Claude Code, Codex y Gemini CLI, los comandos que llamas con `/` (`.claude/commands` de Claude Code y sus plugins, `.gemini/commands` de Gemini CLI y sus extensiones, `.opencode/commands` de OpenCode, en tu carpeta personal y en el proyecto), los hooks (comandos que el agente ejecuta solo), las extensiones de Gemini CLI y los plugins de OpenCode. Cada skill y cada comando que puedes llamar dice cómo: «Se usa con `/deploy`».
- **En Terminal_Duck:** los agentes que añadiste al menú (`[[agents]]`), los programas que la app encontró y dónde están, la imagen de fondo y los archivos de reglas del piloto automático.
- **Bibliotecas del proyecto** de la terminal en uso: `package.json` con `package-lock.json`, `Cargo.toml` con `Cargo.lock`, `composer.json` con `composer.lock`, `requirements.txt`, `pyproject.toml` con `uv.lock` o `poetry.lock`, y `go.mod`, en la carpeta del proyecto y en sus subcarpetas directas.

Cada elemento dice de qué agente es, a quién se aplica (todos tus proyectos, el proyecto, o solo tú en ese proyecto) y qué merece una mirada:

| Nivel   | Ejemplos                                                                                                                                                                                                                                                                                                                                                               |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Riesgo  | Una clave escrita en el archivo; un comando que descarga un script y lo ejecuta; un programa que se ejecuta desde una carpeta temporal o de descargas; una vulnerabilidad conocida alta o crítica                                                                                                                                                                      |
| Revisar | Un paquete que se descarga sin versión fija (`npx -y paquete`); un programa que no está en el equipo; `http` sin cifrar con otro equipo; un servidor que declara el proyecto, y llega con el repositorio; un hook o una skill que ejecuta comandos sin preguntar; bibliotecas de Git, sin versión o sin archivo de bloqueo; paquetes que ejecutan código al instalarse |
| Nota    | Desactivado; publicado por un tercero; de una carpeta de este equipo; scripts que trae una skill                                                                                                                                                                                                                                                                       |

«Solo lo que pide atención» deja a la vista lo que tiene un riesgo o algo que revisar. «Mostrar archivo» abre la carpeta del archivo que lo declara, con él seleccionado; nunca lo ejecuta.

**Probar un servidor MCP.** «Probar» pide confirmación y muestra el comando que se ejecutará o la dirección a la que se conectará. Luego arranca el servidor como lo haría su agente, lo saluda y le pide su lista de herramientas. Lo detiene, con todo lo que haya arrancado, en cuanto responde o a los 45 segundos. Dice si funciona y con qué herramientas, si pide iniciar sesión, o si se cerró, con lo último que escribió (las claves, ocultas). Las variables del archivo (`${GITHUB_TOKEN}`, `{env:TOKEN}`) se rellenan con las del entorno de la app.

**Buscar vulnerabilidades.** Envía a [OSV.dev](https://osv.dev), la base de datos abierta de vulnerabilidades que reúne las de GitHub, RustSec, PyPI y otras, el nombre, el ecosistema y la versión de cada paquete con versión exacta. Son los de los archivos de bloqueo y los que un servidor MCP descarga con versión fija. Nada más. Cada vulnerabilidad muestra su gravedad, de qué trata y en qué versión se corrige, con un enlace a su página.

Solo lee y avisa: nunca cambia la configuración de un agente ni desinstala nada. Las claves no llegan a la ventana. Se quedan en el proceso nativo, y lo que se muestra de un comando o una dirección lleva las claves ocultas (`•••`).

### DuckBord: tus tableros en la terminal

La pestaña «DuckBord» del panel lateral muestra los tableros de [DuckBord](https://github.com/DevKAlpha/DuckBord) y los pone a mano de los agentes. DuckBord no tiene que estar abierto: se inicia sin ventana y se cierra solo.

- **Tablero.** DuckBord entero dentro del panel (en Windows): mueves tarjetas, las abres y las editas como en su ventana, con los mismos tableros. Lo que cambias en un sitio se ve en el otro, y lo que cambia un agente aparece al momento. Para ver más columnas, ensancha el panel desde su borde.
- **Lista.** Solo las tarjetas, por columnas. Así se ven siempre los tableros de la web, y todos en Linux y macOS.
- **Conectado desde el inicio.** Si ya usaste tus tableros aquí, DuckBord se inicia sin ventana al abrir la terminal. También se conecta al mostrar la pestaña, si se cerró por falta de uso. El panel vuelve a la pestaña y al tablero que dejaste; en un proyecto, al suyo. Si cierras DuckBord mientras lo miras aquí, no vuelve a abrirse hasta que pulses «Conectar». Los tableros de la web no se conectan solos: abrirían tu navegador.
- **El tablero del proyecto.** Elígelo arriba. Los agentes que trabajan en esa carpeta usan ese tablero si no nombras otro, también fuera de Terminal_Duck.
- **Abrir DuckBord en Escritorio o Web.** Abre la app o su página en tu navegador, en el tablero del proyecto. Si el proyecto no tiene, en la pantalla principal.
- **Enlace por GitHub.** Si un tablero de DuckBord está vinculado a un GitHub Project con el repositorio de la carpeta, el proyecto queda enlazado a él. Si hay más de uno igual de válido, lo eliges tú. Con «Sin enlazar» no se vuelve a enlazar solo.
- **Trabajar.** En una tarjeta de la lista, abre una terminal del proyecto con tu agente y esa tarjeta escritos. Se ejecuta cuando pulsas `Enter`. Dentro de una tarjeta del tablero, «Abrir en Terminal_Duck» hace lo mismo.
- **Comandos para los agentes.** Los conocen al conectarse. Pídelos con tus palabras o, en Claude Code, escribe `/` y busca `duckbord`:

  | Comando                 | Para pedirlo                             | Qué hace                                                   |
  | ----------------------- | ---------------------------------------- | ---------------------------------------------------------- |
  | `next`                  | «¿Qué sigue?»                            | Lo que está en curso, lo que va tarde y qué conviene tomar |
  | `start-card [n]`        | «Empieza la tarjeta 12»                  | La lee, la pone en curso y trabaja en ella                 |
  | `progress [nota]`       | «Anota el avance»                        | Marca las subtareas hechas y comenta                       |
  | `finish-card [n]`       | «Termina la tarjeta»                     | Comprueba que está completa, comenta y la pasa a revisión  |
  | `new-card <texto>`      | «Crea una tarjeta para…»                 | La escribe completa, si no hay una igual                   |
  | `plan-to-cards <texto>` | «Convierte este plan en tarjetas»        | Te enseña la lista y las crea cuando aceptas               |
  | `find-todos`            | «Busca los TODO sin tarjeta»             | Te enseña la lista y crea las que elijas                   |
  | `sync-board`            | «Pon el tablero al día»                  | Lo compara con los últimos commits y propone los cambios   |
  | `handoff [n]`           | «Deja la tarjeta lista para otro agente» | Escribe en ella lo hecho, lo que falta y dónde seguir      |

  También `plan-sprint`, `triage`, `network-change` y `week-summary`.

- **Mantener el tablero al día.** Un interruptor de cada proyecto, apagado al principio. Encendido, los agentes que trabajan en esa carpeta ponen en curso la tarjeta de su tarea y, al terminar, marcan sus subtareas, dejan un comentario y la pasan a revisión, sin que lo pidas. No crean tarjetas sin preguntarte ni tocan las demás. Vale desde la próxima sesión del agente. Tu agente te seguirá pidiendo permiso para cambiar tarjetas, salvo que lo permitas en él o en tus reglas del piloto automático (`duckbord: cards_edit`).
- **Agentes y otras terminales.** Viene encendido: la primera vez, la app lo enciende si nunca lo tocaste. Encendido, añade el servidor MCP `duckbord` a los agentes instalados (Claude Code, Codex, Gemini CLI, OpenCode y GitHub Copilot CLI), el comando `duckbord` a todas las terminales y el botón «Abrir en Terminal_Duck» a las tarjetas de DuckBord (en Windows). Apagado, los quita. Apágalo antes de desinstalar Terminal_Duck: el desinstalador no toca los archivos de los agentes.
- **También los tableros de la web.** Los que guarda DuckBord en tu navegador son otros. Al encenderlo, DuckBord se abre en el navegador y te pide permiso allí. Tiene que seguir abierto en una pestaña.

Sin IA, en cualquier terminal:

```
duckbord board                            # el tablero del proyecto
duckbord add . Pendiente Revisar el login # una tarjeta nueva
duckbord move . 12 Hecho
duckbord help
```

`duckbord` habla el idioma que elegiste en Terminal_Duck, en cualquier terminal; sin idioma elegido, el del sistema. La variable `DUCKBORD_LANG` (`es` o `en`) manda sobre los dos. A los agentes siempre les habla en inglés.

Un agente no puede eliminar ni archivar un tablero, solo pedirlo. Antes se guarda una copia completa en `.duckbord/backups` del proyecto y otra en los datos de DuckBord, y DuckBord te pregunta. Lo que verán otras personas (GitHub, Slack, calendarios) también te lo pregunta.

Las cuentas de GitHub, Slack y Google se conectan en la ventana de DuckBord y no pasan al panel, que le pide a ella que publique. Eliminar un tablero desde el panel lo pregunta DuckBord en un diálogo del sistema.

Necesita un DuckBord que admita agentes; con uno anterior, la pestaña pide actualizarlo. Si admite agentes pero no el panel, se ve la lista. El servidor MCP está en [DuckBord_MCP](https://github.com/DevKAlpha/DuckBord_MCP), con sus herramientas y su revisión de seguridad.

#### Comandos de skills y MCP, a mano

El tema «Comandos de skills y MCP» de la guía (botón `?`) junta, agente por agente, lo que escribes para usar tus skills, tus comandos y tus servidores MCP:

- **Del agente:** los comandos propios de cada uno para sus skills y servidores, como `/skills` y `/mcp`.
- **Tus skills y comandos:** lo que escribes para cada uno (`/deploy`, `/plugin:skill`, `$pdf`), con lo que hace, a quién se aplica y su plugin. «Copiar» lo deja en el portapapeles, listo para pegarlo en el agente.
- **Skills que el agente usa solo:** las de Gemini CLI y OpenCode, y las que dicen `user-invocable: false`. No se llaman: el agente las usa cuando la tarea encaja.
- **Servidores MCP:** cómo se llaman sus prompts en Claude Code (`/servidor:prompt` en el menú de `/`) y, si lo probaste en «Extensiones», sus herramientas.

El buscador filtra por comando, nombre, descripción o plugin. Se leen los archivos de todos tus proyectos y los del proyecto de la terminal en uso, como en «Extensiones»: nada se ejecuta ni se conecta. «Abrir Extensiones» abre esa ventana, donde se prueba un servidor.

| Agente             | Cómo se llama una skill o un comando                                                          | Sus comandos para skills y MCP                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Claude Code        | `/nombre`; de un plugin, `/plugin:nombre`; en una subcarpeta de `commands`, `/carpeta:nombre` | `/skills`, `/mcp`, `/plugin` y `/mcp__servidor__prompt`                                         |
| Codex              | `$nombre`, dentro de tu mensaje                                                               | `/skills`, `$` (la lista de skills) y `/mcp`                                                    |
| Gemini CLI         | Las skills, las usa solo; un comando, `/nombre` (`git/commit.toml` es `/git:commit`)          | `/mcp` (`auth`, `reload`), `/skills`, `/commands` y `/extensions`; un prompt MCP, por su nombre |
| OpenCode           | Las skills, las usa solo; un comando, `/nombre`                                               | `opencode mcp list`, en el shell                                                                |
| GitHub Copilot CLI | La app aún no lee sus skills ni sus comandos                                                  | `/skills`, `/mcp` (`list`, `show`, `auth`, `reload`) y `/plugin`                                |

### Piloto automático

El piloto automático responde por ti a un agente que pide permiso, según tus reglas. Se enciende en cada terminal con su botón de la barra inferior o con `Ctrl+Shift+A`. La primera vez eliges tu archivo `.md` o creas uno de ejemplo, y cada proyecto recuerda el suyo.

Mientras está encendido, su marca es un patito robótico: antena con una luz roja, visor que brilla y cuerpo de metal, con la forma del patito pequeño de las pestañas. Sale en la pestaña de la terminal, en su botón de la barra inferior y en su barra de arriba. Apagado, el botón muestra un avión de papel.

```markdown
## Permitir

- editar: src/**/*.css
- comando: npm test

## Rechazar

- comando: git push*
- borrar: **

## Preguntar

- editar: package.json
```

- **Acciones:** `editar`, `crear`, `borrar`, `leer`, `comando`, `web` y `duckbord`.
- **En inglés también:** `## Allow`, `## Deny` y `## Ask`, con `edit`, `create`, `delete`, `read`, `command`, `web` y `duckbord`, valen lo mismo. Una regla nueva se escribe en el idioma del archivo.
- **Rutas:** relativas a la carpeta del proyecto. `*` vale dentro de una carpeta y `**` en cualquier carpeta.
- **Comandos:** con `*` como comodín.
- **Web:** el dominio.
- **DuckBord:** el nombre de la herramienta: `duckbord: cards_edit`. Eliminar, archivar o restaurar un tablero, cambiar los ajustes y publicar fuera siempre se preguntan.
- **Cómo decide:** una regla de «Rechazar» gana siempre; entre las demás, la más concreta. Al rechazar, el agente recibe el motivo y busca otra forma.
- **Lo que no cubren las reglas** se te pregunta en un panel con «Aceptar» y «Rechazar», y la terminal te propone la regla: el archivo o el comando exactos. Solo se añade a tu `.md` si marcas la casilla.
- **Siempre se te pregunta,** digan lo que digan las reglas: lo que esté fuera de la carpeta del proyecto, las credenciales (`.env`, claves) y los comandos destructivos (`rm -rf`, `git push --force`, `git reset --hard`…).
- **«Registro»** muestra cada decisión: qué pidió el agente, quién respondió, con qué regla y cuándo.
- Una línea mal escrita no se aplica: el piloto la señala con su número al encenderse.
- Si editas el archivo, la siguiente petición ya usa las reglas nuevas.

Las reglas se leen tal cual: sin IA y sin internet, siempre igual. Por ahora el piloto solo responde a Claude Code (probado con la versión 2.1.346). Con otros agentes, la terminal te avisa y respondes tú en el agente.

#### Del plan al piloto

Si planeas con Claude Code (su modo plan, `Shift+Tab`) en un proyecto sin reglas y con el piloto apagado, la terminal te ofrece preparar el archivo de reglas mientras planeas:

- **«Sí, prepáralo»** crea el archivo con las tres secciones vacías. Los permisos que respondas en la barra del piloto se apuntan como reglas (la casilla viene marcada); lo que respondas en el propio agente, no.
- **Cuando el plan espera tu aprobación,** se añaden a «Permitir» los archivos del proyecto que nombra (`editar` y `crear`, porque un plan no dice cuáles son nuevos) y sus comandos de construir o probar entre comillas invertidas: `npm test`, `cargo test`, `git commit`… Nunca `git push`, `git reset`, nada fuera del proyecto, ni credenciales, ni comandos con `|`, `;`, `&` o `>`. El plan se lee del archivo donde Claude Code lo guarda, y si no lo encuentra, de la pantalla.
- **Luego eliges cómo sigue:** «Usar estas reglas» enciende el piloto, «Usar un archivo mío…» toma tu propio `.md`, y «Sin piloto» deja el archivo sin encender nada. El plan lo apruebas tú en el agente: el piloto nunca lo responde.
- **«Ahora no»** calla hasta que cierres el agente. **«No volver a proponerlo»** lo apaga:

```toml
[autopilot]
suggest_on_plan = false
```

### Registro y fallos

La terminal anota lo que le pasa en un registro, para comprobar que funciona bien y para que un fallo no se pierda. El tema «Registro y fallos» de la guía (botón `?`) lo enseña:

- **Qué anota:** los cierres inesperados de la app, los errores de la ventana, los shells que no se abren o que se cierran con error nada más abrirse, los archivos que no se pudieron leer o guardar, y lo que va lento: el arranque, abrir un shell y las operaciones de más de un segundo.
- **Historial de fallos:** cada fallo sale una vez, con cuántas veces ha pasado, desde qué versión y cuándo fue la última. Un punto rojo en `?` avisa de los fallos nuevos hasta que abres el tema; los avisos (algo lento) salen en la lista pero no lo encienden.
- **Comprobar ahora:** revisa que la configuración se lee, que se puede escribir en las carpetas de configuración y de datos, los shells y el que abre por defecto, las marcas del prompt, la versión de WebView2, el historial, la última sesión, las actualizaciones y el tiempo de arranque.
- **Compartirlo:** «Ver informe» enseña exactamente lo que se compartiría. «Reportar», en cada fallo, o «Preparar issue en GitHub» copian el informe y abren un issue nuevo del repositorio con un resumen; pegas el informe, lo revisas y lo envías tú. La app nunca envía nada por su cuenta.
- **Qué nunca anota:** los comandos que escribes, lo que muestran las terminales, el portapapeles, tus variables de entorno ni el contenido de tus archivos. Antes de escribir una línea, las claves y los tokens se tapan con `•••` y tu carpeta de usuario se escribe `~`.

«Abrir carpeta del registro» la muestra en el explorador, y «Borrar registro» vacía el registro y el historial. Con `level` en `[log]` eliges lo mínimo que se anota; el historial de fallos se guarda siempre:

```toml
[log]
level = "warn"              # "info" (todo), "warn" (avisos y fallos) o "error"
```

### Personalizar

`Ctrl+Shift+S` abre el archivo de configuración. Los cambios se aplican al guardar. Si el archivo tiene un error, la terminal lo muestra y mantiene la configuración anterior.

```toml
[theme]
preset = "light"            # "console", "dark", "light" o "high-contrast"
background = "#fdf6e3"      # cualquier color sustituye al del tema
accent = "#b58900"

[theme.ansi]                # los 16 colores que usan los programas
red = "#dc322f"

[cursor]
style = "bar"               # "block", "bar" o "underline"
blink = false

[background]
image = 'C:\Users\tu\Imágenes\fondo.png'
dim = 0.75                  # 0 = imagen entera, 1 = no se ve

[font]
family = "Cascadia Code, monospace"
size = 15
```

La imagen de fondo se ve en las pestañas abiertas después de ponerla.

#### Plantillas

«Plantillas», en «Configuración» de la barra lateral (`Ctrl+Shift+P`), abre un menú con cada aspecto dibujado tal como es: su patito y su nombre, sobre sus colores. La plantilla en uso sale marcada. Las flechas se mueven, `Enter` elige y `Esc` cierra. Sirven para dos cosas: cambiar el look con un clic y ver cómo se escribe una personalización. Después de aplicar una, «Personalizar» abre tu archivo con el texto de la plantilla, comentado, para que lo cambies a tu gusto. La plantilla sale en el idioma de la app.

Cada plantilla tiene su propio carácter: letra, colores y un patito con su sombrero y sus letras.

| Plantilla  | Tipo      | Letra                      | Patito: sombrero, letras                         | Qué enseña                                                  |
| ---------- | --------- | -------------------------- | ------------------------------------------------ | ----------------------------------------------------------- |
| Original   | Sencilla  | Unifont                    | chistera gris maltrecha con un fantasma, blancas | El aspecto de fábrica (consola de router), con todo a mano  |
| Medianoche | Sencilla  | IBM Plex Mono              | azul con cinta dorada, azules                    | `preset` cambia todos los colores; pocas líneas retocan     |
| Nube       | Sencilla  | Fira Code                  | celeste, azules                                  | Un tema claro con cursor de barra                           |
| Faro       | Sencilla  | Atkinson Hyperlegible Mono | amarillo, amarillas                              | Alto contraste y letra grande, para leer sin esfuerzo       |
| Ámbar      | Sencilla  | VT323                      | ámbar, ámbar                                     | Retocar unos pocos colores de un tema sin escribirlo entero |
| Fiordo     | Detallada | Red Hat Mono               | de nieve con cinta azul, frías                   | Todos los colores, la fuente y el cursor, en azules fríos   |
| Vampiro    | Detallada | Victor Mono                | morado con cinta roja, rosas                     | Los 16 colores de los programas, muy vivos                  |
| Pergamino  | Detallada | Courier Prime              | de cuero, ocres                                  | Un tema claro escrito color a color, como a máquina         |
| Fósforo    | Detallada | Share Tech Mono            | verde, verdes                                    | Un solo color en varios tonos, como un monitor antiguo      |

Todas las letras vienen incluidas en la terminal. Las paletas de Fiordo, Vampiro y Pergamino parten de Nord, Dracula y Solarized.

- Una plantilla solo sustituye las secciones `[font]`, `[cursor]` y `[theme]` de tu archivo. El shell, los agentes, la imagen de fondo y el resto de tus ajustes quedan como estaban.
- Lo que tuvieras escrito en esas tres secciones se reemplaza. Antes de cambiar nada, tu archivo se copia como `config.backup.toml` en la misma carpeta. Solo se guarda una copia: la del último cambio.

El archivo se crea en el primer arranque, con comentarios que explican cada opción:

| Sistema | Ruta                                                 |
| ------- | ---------------------------------------------------- |
| Windows | `%APPDATA%\terminal\config.toml`                     |
| Linux   | `~/.config/terminal/config.toml`                     |
| macOS   | `~/Library/Application Support/terminal/config.toml` |

### Idioma

Terminal_Duck habla español e inglés. La primera vez que se abre, y la primera vez tras actualizar desde una versión que no preguntaba, pregunta en los dos idiomas cuál quieres, con el del sistema marcado. «Idioma», en «Configuración» de la barra lateral, lo cambia al momento y sin reiniciar: la ventana, la ayuda, las novedades, la línea de ayuda, los avisos y los mensajes del proceso nativo pasan al idioma nuevo.

La elección se guarda en `config.toml` como `language = "es"` o `"en"`. Sin esa línea, la terminal habla el idioma del sistema: español si Windows o Linux está en español, inglés en los demás.

- **Configuración:** los comentarios de `config.toml` se escriben en el idioma elegido. Si cambias de idioma y tu archivo sigue siendo el de fábrica, se reescribe en el idioma nuevo; si ya lo tocaste, solo cambia la línea `language`.
- **Plantillas y reglas:** las plantillas de aspecto y los archivos de reglas nuevos del piloto automático salen en el idioma elegido. El piloto lee las reglas en los dos.
- **Nombres de pestaña:** la plantilla `[tabs] title` acepta los huecos en los dos idiomas: `{task}`, `{agent}`, `{command}` y `{shell}`, o `{tarea}`, `{agente}` y `{comando}`.
- **Instalación:** los comandos de instalación hablan el idioma del sistema, y junto al programa se instalan `LEEME.txt` y `README.txt`, el mismo en inglés.

### Dónde están los archivos

La terminal usa tres carpetas, cada una con un trabajo. Para abrir una, pega su ruta en la barra del explorador de archivos.

| Carpeta       | Qué hay                                                                         | Windows                                | Linux                                               |
| ------------- | ------------------------------------------------------------------------------- | -------------------------------------- | --------------------------------------------------- |
| Programa      | La aplicación, el desinstalador, `LEEME.txt` y `README.txt`                     | `C:\Program Files (x86)\Terminal_Duck` | `/usr/bin/terminal-duck` y `/usr/lib/Terminal_Duck` |
| Configuración | `config.toml`, su copia y tus proyectos                                         | `%APPDATA%\terminal`                   | `~/.config/terminal`                                |
| Datos         | Comandos recordados, imágenes pegadas, la última sesión y el registro de la app | `%LOCALAPPDATA%\terminal\data`         | `~/.local/share/terminal/data`                      |

- `LEEME.txt` (y `README.txt`, en inglés), en la carpeta del programa, explica archivo por archivo qué es cada cosa, cómo abrir la terminal desde otra terminal, cómo comprobar un instalador con su suma SHA-256 y cómo desinstalar.
- Borrar la carpeta de datos no rompe nada: solo se pierden los comandos recordados, las imágenes pegadas, la última sesión y el registro. Borrar la de configuración devuelve el aspecto de fábrica.
- Desinstalar no toca ni la configuración ni los datos.
- Las versiones anteriores guardaban los datos sueltos junto al programa. Al abrir esta versión se mueven solos a `data`.
- Las carpetas de configuración y de datos se llaman `terminal`, y el identificador de la app es `com.devkalpha.terminal`: vienen del nombre anterior de la app y se mantienen para que no se pierda nada de lo que ya tenías.

## Por dentro

Cómo está hecha la terminal y qué decisiones la protegen. Para usarla no hace falta leer esto.

### Arquitectura

Terminal_Duck es una aplicación [Tauri 2](https://tauri.app): un proceso nativo escrito en Rust que posee los shells, y una ventana web (WebView2 en Windows, WebKitGTK en Linux, WKWebView en macOS) que dibuja. La ventana nunca toca el sistema por su cuenta: todo pasa por un conjunto cerrado de comandos.

#### Capas

```
┌──────────────────────────────── ventana (ui/) ────────────────────────────────┐
│ React + TypeScript + Tailwind                                                │
│ xterm.js (WebGL)  ·  stores Zustand  ·  rótulo, barra lateral, barras        │
└───────────────▲──────────────────────────────────────────────┬───────────────┘
                │ eventos y canales binarios                   │ invoke (IPC)
┌───────────────┴──────────────────────────────────────────────▼───────────────┐
│ src-tauri: comandos IPC, estado compartido, vigilancia de la configuración   │
├───────────────────────────────────────────────────────────────────────────────┤
│ crates/pty    crates/shell    crates/config    crates/history                │
│ crates/tools  crates/context  crates/paste  crates/browser                   │
│ crates/extensions  crates/diagnostics  crates/lang  crates/team              │
└───────────────▲──────────────────────────────────────────────┬───────────────┘
                │ bytes de salida                              │ bytes de entrada
        pseudo-terminal del sistema (ConPTY · forkpty)  →  shell  →  programas
```

- **`crates/`** contiene la lógica. Ningún crate conoce la ventana: reciben datos y devuelven datos, así que se prueban sin abrir nada.
- **`src-tauri/`** solo conecta: posee la ventana, expone los crates como comandos y reenvía sus eventos.
- **`ui/`** dibuja y decide qué pedir. La lógica de la interfaz vive en funciones puras con tests (`ui/src/stores`); los componentes solo pintan.

#### Qué hace cada crate

| Crate                 | Responsabilidad                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `crates/pty`          | Una sesión = un proceso unido a un pseudo-terminal (`portable-pty`: ConPTY en Windows, forkpty en Unix). Entrega la salida en bloques de hasta 8192 bytes por una función de retorno. Soltar la sesión mata el proceso.                                                                                                                                                                                                                                                                                     |
| `crates/shell`        | Detecta los shells instalados, con su ruta absoluta. Genera las marcas de prompt de cada shell (módulo `integration`). Lee la carpeta que el shell anuncia y convierte texto impreso en rutas locales fiables (módulo `cwd`).                                                                                                                                                                                                                                                                               |
| `crates/config`       | `config.toml`: lectura, valores por defecto, vigilancia en caliente y versión de formato. Temas (`theme`), plantillas (`templates`), proyectos guardados (`workspace`), la última sesión (`session`) y carpetas de la app (`folders`). El archivo comentado, las plantillas y las reglas del piloto, en español y en inglés.                                                                                                                                                                                |
| `crates/history`      | Comandos recordados en un archivo de texto, uno por línea. Decide qué no se guarda: credenciales, comandos que empiezan por espacio, entradas de varias líneas o de más de 2000 caracteres.                                                                                                                                                                                                                                                                                                                 |
| `crates/tools`        | Informa de qué hay instalado (14 herramientas habituales, agentes de IA, `ssh`), del comando que instala lo que falta y de lo que pide el proyecto de una carpeta, por los nombres de sus archivos. Nunca ejecuta un instalador. Lee los nombres de equipo de `~/.ssh/config` (módulo `ssh`), nunca las claves.                                                                                                                                                                                             |
| `crates/context`      | La rama de Git de una carpeta, leída de los archivos de `.git` sin arrancar `git`: se consulta tras cada comando. Dónde trabaja Claude Code y cuál es su conversación, leídos de los archivos que guarda (`claude`).                                                                                                                                                                                                                                                                                        |
| `crates/browser`      | El navegador del panel como lo ven los agentes: las herramientas MCP y sus mensajes JSON-RPC (`mcp`), las direcciones que abre (`address`), los guiones que corren en la página, el puntero incluido (`page`), y la entrada que se añade o quita de la configuración de cada agente (`agents`).                                                                                                                                                                                                             |
| `crates/extensions`   | Lo que el usuario añadió de terceros, leído de los archivos de cada agente y de la app: servidores MCP (`mcp`), plugins y extensiones (`plugins`), skills, comandos y hooks, con lo que se escribe para llamar a cada uno (`skills`), bibliotecas de un proyecto (`deps`), qué merece una mirada y cómo se ocultan las claves (`risk`), y el recorrido que lo junta (`scan`). Prepara los mensajes para probar un servidor MCP (`probe`) y la consulta a OSV.dev (`osv`). No ejecuta nada ni sale a la red. |
| `crates/duckbord`     | Los tableros como los ve el panel, el permiso de la web y los enlaces que abren una tarjeta (`card_link`)                                                                                                                                                                                                                                                                                                                                                                                                   |
| `crates/duckbord-mcp` | Copia comprobada de DuckBord_MCP: el servidor y el comando `duckbord`. No se edita aquí: la trae `scripts/duckbord-mcp.mjs`                                                                                                                                                                                                                                                                                                                                                                                 |
| `crates/diagnostics`  | El registro de la app y su historial de fallos, en la carpeta de datos: un archivo de texto que rota a 1 MB y guarda tres anteriores (`log`), los fallos agrupados con sus veces y su versión, hasta 200 o 90 días (`faults`), lo que «Comprobar ahora» midió, juzgado (`checks`), y el informe en Markdown con la dirección del issue nuevo (`report`). Todo pasa antes por `redact`, que quita los caracteres de control, escribe la carpeta de usuario como `~` y tapa las claves. No envía nada.        |
| `crates/team`         | Terminales que trabajan juntas (`term-team`): las herramientas MCP que reciben los agentes y sus mensajes JSON-RPC, sus argumentos, la limpieza del texto, el límite de mensajes por minuto y lo que el agente lee de vuelta. La ventana guarda las terminales y entrega los mensajes.                                                                                                                                                                                                                      |
| `crates/lang`         | El idioma de la app (`term-lang`): español o inglés, el del sistema hasta que el usuario elige, y las macros `tr!` y `trf!`, que dan cada texto en el idioma en uso. El proceso nativo lo fija al arrancar y en cada recarga de la configuración.                                                                                                                                                                                                                                                           |
| `crates/paste`        | Lee el portapapeles: texto, archivos copiados o una imagen, que guarda como PNG (las capturas, como `Screen Shot N`). Borra las imágenes de más de 7 días.                                                                                                                                                                                                                                                                                                                                                  |

#### Recorrido de una tecla y de la salida

1. xterm.js traduce la tecla a bytes (`onData`). Antes de enviarlos, `promptAssist` lee de la pantalla la línea que se está escribiendo.
2. La ventana llama a `pty_write` con el id de la sesión. El proceso nativo escribe los bytes en el pseudo-terminal.
3. El shell responde. Un hilo por sesión lee el pseudo-terminal y pasa cada bloque por `CwdScanner`, que busca el anuncio de carpeta.
4. El bloque viaja a la ventana por un canal binario, sin pasar por JSON: un bloque puede cortar un carácter UTF-8 o una secuencia de escape por la mitad, y xterm.js los recompone.
5. xterm.js dibuja con WebGL. Si el equipo no tiene WebGL2, o la GPU pierde el contexto, sigue con su dibujo por DOM.
6. Otro hilo espera el fin del proceso y avisa por un segundo canal: la pestaña se cierra sola.

En Windows, ConPTY pregunta la posición del cursor al arrancar (`ESC [ 6 n`) y el shell no empieza hasta recibir respuesta. xterm.js responde; lo que se teclea antes de conocer el id de sesión se guarda y se envía en orden.

Cada sesión arranca con `TERM=xterm-256color`, `COLORTERM=truecolor` y `FORCE_HYPERLINK=1` (esta última solo si no la tienes ya definida).

#### Marcas de prompt

Una terminal solo ve caracteres: no distingue el comando que escribes de la salida que lo rodea. Las sugerencias, la línea de ayuda y el borrado por selección necesitan saberlo. Cada shell se arranca de modo que imprima una marca invisible tras su prompt (`OSC 133 ; B`, la que usan otras terminales), anuncie su carpeta y diga cómo acabó el último comando (`OSC 133 ; D ; código`, 0 si salió bien; cmd no puede decirlo). Nada se escribe en tus archivos de configuración de shell: todo va en argumentos y variables del proceso que se arranca.

| Shell                          | Cómo se añade la marca                                                                                                                | Cómo anuncia la carpeta |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| PowerShell, Windows PowerShell | `-NoExit -Command` con una función que envuelve tu `prompt`: lee antes cómo acabó el comando y deja `$?` como estaba para tu `prompt` | `OSC 9 ; 9 ; ruta`      |
| cmd                            | Variable `PROMPT`, con `$E` como carácter de escape                                                                                   | `OSC 9 ; 9 ; $P`        |
| bash, Git Bash                 | Variable `PROMPT_COMMAND`: añade la marca al final de `PS1` si no está                                                                | `OSC 7 ; file://…`      |
| WSL                            | Lo mismo que bash, cruzando a Linux con `WSLENV` (`PROMPT_COMMAND/u`)                                                                 | `OSC 7 ; file://…`      |
| zsh                            | `ZDOTDIR` apunta a un `.zshenv` propio en la carpeta de datos, que devuelve a zsh su carpeta real y carga tus archivos                | `OSC 7 ; file://…`      |
| fish                           | `--init-command`: envuelve `fish_prompt` y atenúa la sugerencia propia de fish                                                        | `OSC 7 ; file://…`      |

Un shell sin marcas (`sh`, o un prompt que sustituye al nuestro) funciona como terminal normal, sin ayuda al escribir.

#### Lo que imprime un programa no es de fiar

Cualquier programa, o un archivo mostrado con `cat`, puede imprimir secuencias de escape. Por eso:

- **Carpeta anunciada** (`local_folder`): solo se acepta una ruta local con letra de unidad (o absoluta en Unix). Nunca una ruta de red (`\\equipo\recurso`). Además debe existir. Dentro de WSL la ruta solo se muestra: no se abre.
- **Rutas impresas** (`local_path`): absolutas, relativas a la carpeta del shell, `~` o `file://`. Se descartan los textos de más de 1024 caracteres o con caracteres de control, y solo se subrayan las rutas que existen. Como mucho se comprueban 32 por línea.
- **Abrir**: una carpeta se abre en el explorador y un archivo se muestra seleccionado en su carpeta. Nunca se abre un archivo con su programa: si fuera un ejecutable, se ejecutaría.
- **Enlaces web**: solo `http` y `https`. La restricción está en los permisos de la ventana, no solo en la interfaz. Se abren con un clic, salvo que el clic esté seleccionando texto (`opensLink`).

#### Comandos IPC

La ventana solo puede llamar a estos comandos. La regla común: envía identificadores, nunca rutas ni programas.

| Comando                                                                                           | Qué hace                                                                                               | Qué impide                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `list_shells`, `list_tools`, `list_agents`                                                        | Lo detectado en el equipo                                                                              |                                                                                                                                                                          |
| `list_programs(shell_id)`                                                                         | Programas del `PATH` de ese shell, para la línea de ayuda                                              |                                                                                                                                                                          |
| `pty_spawn(shell_id, start_in, cols, rows)`                                                       | Arranca un shell y devuelve el id de sesión                                                            | Solo shells detectados, y solo en la carpeta o la ruta de inicio de un proyecto, la carpeta de inicio de General, una carpeta guardada para esa terminal o la de usuario |
| `pty_write`, `pty_resize`, `pty_kill`                                                             | Entrada, tamaño y fin de una sesión                                                                    | Una sesión que ya no existe se ignora                                                                                                                                    |
| `session_place(id)`                                                                               | Carpeta y rama de Git de la sesión: la carpeta del agente, si dice dónde trabaja                       |                                                                                                                                                                          |
| `open_folder(id)`                                                                                 | Abre en el explorador la carpeta donde trabaja el agente de la sesión, o la de su shell                | Solo carpetas que existen; nunca un archivo                                                                                                                              |
| `paths_exist`, `reveal_path`                                                                      | Enlaces de rutas impresas                                                                              | Las reglas de `local_path`                                                                                                                                               |
| `image_preview`                                                                                   | Los bytes de una imagen nombrada en la terminal, para su miniatura                                     | Las reglas de `local_path`; solo PNG, JPG, WebP o GIF (nunca SVG), hasta 25 MB                                                                                           |
| `get_config`, `open_config_file`, `first_run`                                                     | La configuración y su archivo; si la app se abre por primera vez en este equipo                        |                                                                                                                                                                          |
| `list_templates`, `apply_template(id)`                                                            | Plantillas de aspecto, en el idioma de la app                                                          | Copia antes el archivo como `config.backup.toml`                                                                                                                         |
| `read_background`                                                                                 | Los bytes de la imagen de fondo                                                                        | Solo el archivo de tu configuración: PNG, JPG, WebP o GIF, hasta 25 MB                                                                                                   |
| `load_workspace`, `save_workspace`, `pick_folder`                                                 | Proyectos guardados y diálogo de carpeta del sistema                                                   |                                                                                                                                                                          |
| `load_session`, `save_session(session)`                                                           | La última sesión, para volver a abrirla                                                                | La carpeta de cada terminal la pone Rust, de lo que anunció su shell; la ventana solo puede repetir una que ya conoce                                                    |
| `set_agent(id, agent)`, `agent_conversation(id)`                                                  | Qué agente corre en la sesión, y su conversación                                                       | Solo el nombre del programa y un id con forma de UUID. Lee solo los archivos de Claude Code de la carpeta de la sesión                                                   |
| `history_list`, `history_add`                                                                     | Comandos recordados                                                                                    | El filtro de `crates/history`                                                                                                                                            |
| `clipboard_paste`                                                                                 | Texto, archivos o imagen del portapapeles                                                              |                                                                                                                                                                          |
| `ssh_status`                                                                                      | Si hay `ssh` y los equipos de `~/.ssh/config`                                                          | Lee nombres, nunca claves; como mucho 1 MB                                                                                                                               |
| `set_attention(count, ask)`                                                                       | Agentes que esperan: título de la ventana, barra de tareas y aviso de atención                         | Solo un número                                                                                                                                                           |
| `notify_user(title, body)`                                                                        | Aviso del sistema con lo que pide un agente, si la ventana no está en uso                              | Texto corto y sin caracteres de control                                                                                                                                  |
| `internet_online`                                                                                 | Si hay internet, según Windows: `null` donde no lo dice                                                | Solo lee; la app no envía nada a la red para saberlo                                                                                                                     |
| `autopilot_rules`, `autopilot_choose`, `autopilot_create`, `autopilot_open`, `autopilot_add_rule` | El archivo de reglas del piloto automático de un proyecto                                              | La ventana nombra un proyecto, nunca un archivo; una regla se escribe solo si el usuario la aprueba                                                                      |
| `autopilot_plan(tail)`                                                                            | El plan que Claude Code pide aprobar, para sacar sus reglas                                            | Solo un `.md` reciente de la carpeta de planes de Claude Code cuyo nombre acaba así                                                                                      |
| `update_status`, `update_install_now`                                                             | La versión nueva y cómo va su descarga, y su instalación inmediata                                     | Solo instala un archivo con la firma de Terminal_Duck, y solo si lo pides o al cerrar                                                                                    |
| `update_look`                                                                                     | Busca ahora versiones nuevas de la aplicación y de BrowserSkynnet                                      | Lo pide el botón «Buscar ahora»; la dirección es fija                                                                                                                    |
| `set_update_check(on)`                                                                            | Escribe `check` en `[updates]`                                                                         | Solo `true` o `false`                                                                                                                                                    |
| `set_start_folder(path)`                                                                          | Escribe `start_folder` en el archivo de configuración, o lo quita                                      | Solo una carpeta que existe                                                                                                                                              |
| `set_default_shell(id)`                                                                           | Escribe `default_shell` en el archivo de configuración                                                 | Solo un shell detectado en el equipo                                                                                                                                     |
| `set_language(code)`, `system_language`                                                           | Escribe `language` en el archivo de configuración y cambia el idioma al momento; el idioma del sistema | Solo `es` o `en`. Los comentarios se reescriben solo si el archivo es el de fábrica                                                                                      |
| `set_shortcut(action, keys)`                                                                      | Cambia o restablece un atajo en `[shortcuts]`                                                          | Solo un nombre de acción y una combinación corta, sin caracteres de control                                                                                              |
| `code_watch(id)`, `code_unwatch`, `code_read(id)`                                                 | Vigila la carpeta de la sesión y lee un archivo que cambió                                             | La ventana nombra una sesión o un archivo visto cambiar, nunca una ruta; hasta 512 KB, solo texto                                                                        |
| `browser_new_tab`, `browser_go`, `browser_step`, `browser_close_tab`                              | Pestañas del navegador del panel                                                                       | Solo direcciones `http` y `https`; nunca las páginas de la propia app                                                                                                    |
| `browser_view`, `browser_place`, `browser_tabs`                                                   | Dónde y cuándo se ve la pestaña                                                                        |                                                                                                                                                                          |
| `browser_stop_agent(id, stop)`                                                                    | Quita la pestaña a su agente, o se la devuelve                                                         |                                                                                                                                                                          |
| `agent_browser_set(on, tell_agents)`                                                              | Abre o cierra la tubería de los agentes, y los avisa                                                   | Solo escribe las entradas `terminal-duck-browser` y `terminal-duck`; un archivo con comentarios no se toca                                                               |
| `team_answer(ask, ok, value)`                                                                     | La respuesta de la ventana a lo que pide el agente de una terminal sobre las demás                     | Solo responde a una petición que espera; se descarta pasados 3 segundos                                                                                                  |
| `extensions_scan(project_id, id)`                                                                 | Lee lo instalado de terceros para un proyecto o para la carpeta de una sesión                          | Solo lee archivos; la ventana recibe ids y textos con las claves ocultas                                                                                                 |
| `extensions_probe(item_id)`                                                                       | Prueba un servidor MCP: lo arranca o se conecta, pide sus herramientas y lo detiene                    | La ventana nombra un elemento de la última revisión, nunca un comando ni una dirección; la ventana pide confirmación antes                                               |
| `extensions_vulns`                                                                                | Pregunta a OSV.dev qué paquetes tienen vulnerabilidades conocidas                                      | Solo el nombre, el ecosistema y la versión de cada paquete                                                                                                               |
| `extensions_reveal(item_id)`                                                                      | Muestra en su carpeta el archivo que declara un elemento                                               | Nunca lo abre con su programa                                                                                                                                            |
| `duckbord_view(board, web, start)`, `duckbord_show(board, web)`                                   | Lee los tableros, o abre DuckBord                                                                      | Solo inicia DuckBord con `start`; el tablero es un id                                                                                                                    |
| `duckbord_agents_set(on)`                                                                         | Añade o quita el servidor `duckbord` de los agentes y el comando del PATH del usuario                  | El programa es siempre el que está junto a la app                                                                                                                        |
| `duckbord_web`, `duckbord_web_set(on)`                                                            | Si se pueden usar los tableros del navegador                                                           | Solo tras aceptarlo en el navegador                                                                                                                                      |
| `duckbord_page_show(board, area)`, `duckbord_page_hide`                                           | Muestra DuckBord en el panel, o lo oculta                                                              | El tablero es un id; la vista solo carga `duckbord.localhost`, que contesta el DuckBord de este equipo                                                                   |
| `duckbord_page_at`                                                                                | El tablero que se abrió dentro de esa vista                                                            | Solo un id, comprobado; lee la dirección de la vista                                                                                                                     |
| `duckbord_card`                                                                                   | La tarjeta que pidió un enlace, una vez                                                                | Solo dos ids, comprobados letra a letra                                                                                                                                  |
| `set_plan_suggestion(on)`                                                                         | Escribe `suggest_on_plan` en `[autopilot]`                                                             | Solo `true` o `false`                                                                                                                                                    |
| `diag_record(level, area, code, message)`                                                         | Anota un error de la ventana, una orden que falló o algo lento                                         | Solo las áreas `ui`, `ipc` y `perf`, un código de letras minúsculas y 20 por minuto; el mensaje se limpia en el proceso nativo                                           |
| `diag_ready`                                                                                      | La ventana está dibujada: mide el arranque una vez                                                     |                                                                                                                                                                          |
| `diag_faults`, `diag_seen`, `diag_clear`                                                          | El historial de fallos: leerlo, marcarlo como visto y borrarlo con el registro                         |                                                                                                                                                                          |
| `diag_check`                                                                                      | «Comprobar ahora»                                                                                      | Escribe y borra un archivo de prueba en las carpetas de la app, nada más                                                                                                 |
| `diag_report`                                                                                     | El informe que se puede compartir, en el idioma de la app                                              | Sale ya limpio de claves y del nombre de usuario                                                                                                                         |
| `diag_issue(fault)`                                                                               | Abre un issue nuevo de Terminal_Duck con un resumen                                                    | La dirección es fija; la ventana nombra un fallo por su área, su código y su primera vez                                                                                 |
| `diag_reveal`                                                                                     | Muestra el registro en el explorador                                                                   | Nunca una ruta que mande la ventana                                                                                                                                      |

Eventos hacia la ventana: `config-changed`, con la configuración nueva tras guardar el archivo; `config-error`, con el motivo si el archivo tiene un error; `update-changed`, con cada paso de una versión nueva, desde que se sabe de ella hasta que está lista; `code-changed`, con cada archivo que cambia en la carpeta vigilada; `browser-tabs` y `browser-reveal`, con las pestañas del navegador y la que un agente acaba de abrir; y `diag-fault`, con cada fallo o aviso que se anota.

#### Configuración

Un archivo TOML legible. Todas las claves son opcionales: la que falta toma su valor por defecto, y una clave desconocida se ignora. Se vigila la carpeta, no el archivo, porque muchos editores sustituyen el archivo al guardar. Un archivo con error no se aplica: se conserva la configuración anterior y la ventana muestra el motivo.

| Clave                                                                  | Por defecto                                   | Qué controla                                                                                                                                                                                              |
| ---------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`                                                              | `1`                                           | Formato del archivo. Un archivo de versión mayor se rechaza con un aviso                                                                                                                                  |
| `language`                                                             | la terminal pregunta                          | `es` o `en`: el idioma de la ventana, la ayuda, los avisos y los mensajes. Sin la línea, el del sistema                                                                                                   |
| `default_shell`                                                        | la terminal pregunta                          | `pwsh`, `powershell`, `cmd`, `git-bash`, `wsl`, `bash`, `zsh` o `fish`                                                                                                                                    |
| `start_folder`                                                         | tu carpeta de usuario                         | Carpeta donde arrancan las terminales de General                                                                                                                                                          |
| `scrollback`                                                           | `5000`                                        | Líneas de historial por pestaña                                                                                                                                                                           |
| `padding`                                                              | `4`                                           | Margen entre el texto y los lados de la ventana, en píxeles (arriba, la mitad)                                                                                                                            |
| `linux_commands`                                                       | `true`                                        | En Windows, añade las herramientas Unix de Git al final del `PATH`                                                                                                                                        |
| `[font] family`                                                        | `Unifont, JetBrains Mono, …`                  | Lista CSS: gana la primera fuente disponible                                                                                                                                                              |
| `[font] size`                                                          | `16`                                          | Tamaño base. El zoom se suma sin guardarse (de 6 a 48)                                                                                                                                                    |
| `[font] line_height`                                                   | `1.0`                                         | Alto de línea, como múltiplo del tamaño                                                                                                                                                                   |
| `[cursor] style`, `blink`                                              | `block`, `true`                               | `block`, `bar` o `underline`                                                                                                                                                                              |
| `[theme] preset`                                                       | `console`                                     | `console`, `dark`, `light` o `high-contrast`                                                                                                                                                              |
| `[theme]` colores                                                      | los del tema                                  | `background`, `foreground`, `cursor`, `selection`, `accent`                                                                                                                                               |
| `[theme]` patito                                                       | los del tema                                  | `hat` (sombrero), `hat_band` (su cinta) y `title` (letras de TERMINAL_DUCK)                                                                                                                               |
| `[theme.ansi]`                                                         | los del tema                                  | Los 16 colores numerados: `black`…`white` y `bright_black`…`bright_white`                                                                                                                                 |
| `[background] image`, `dim`                                            | `""`, `0.75`                                  | Imagen de fondo y cuánto la tapa el color de fondo                                                                                                                                                        |
| `[input] suggestions`                                                  | `true`                                        | Sugerencia en gris tras el cursor                                                                                                                                                                         |
| `[input] hints`                                                        | `true`                                        | Línea de ayuda bajo la terminal                                                                                                                                                                           |
| `[input] history_size`                                                 | `1000`                                        | Comandos recordados. `0` no recuerda ninguno                                                                                                                                                              |
| `[input] select_with`                                                  | `shift`                                       | Tecla que, con las flechas, selecciona texto del comando: `shift` o `ctrl`                                                                                                                                |
| `[updates] check`                                                      | `true`                                        | Busca versiones nuevas en GitHub al abrir y cada 6 horas                                                                                                                                                  |
| `[notifications] sound`, `volume`, `badge`, `system`, `done`, `failed` | `true`, `0.5`, `true`, `true`, `true`, `true` | El patito, los números y el aviso del sistema cuando un agente espera tu respuesta; con `done`, también cuando termina, con «:D»; con `failed`, cuando un comando o un agente acaba en un error, con «:(» |
| `[autopilot] suggest_on_plan`                                          | `true`                                        | Al planear con Claude Code, ofrecer las reglas del piloto sacadas del plan                                                                                                                                |
| `[session] restore_screen`                                             | `true`                                        | Guardar el texto de cada shell para mostrarlo al volver a abrir la app                                                                                                                                    |
| `[tabs] show_folder`                                                   | `true`                                        | Tras el nombre de cada pestaña, la carpeta en la que trabaja                                                                                                                                              |
| `[tabs] title`                                                         | `"{tarea}"`                                   | El nombre de las pestañas que no has nombrado: `{tarea}`, `{agente}`, `{comando}` y `{shell}` (o `{task}`, `{agent}`, `{command}`)                                                                        |
| `[sets] agent_tools`                                                   | `true`                                        | Crear un conjunto enciende «Agentes» si estaba apagado: el navegador y las demás terminales para sus agentes                                                                                              |
| `[claude_code] classic_view`                                           | `true`                                        | Claude Code abre su vista clásica, que deja la conversación en el historial de la terminal                                                                                                                |
| `[log] level`                                                          | `"info"`                                      | Lo mínimo que se anota en el registro: `info`, `warn` o `error`. El historial de fallos se guarda siempre                                                                                                 |
| `[shortcuts]` acción = combinación                                     | los de fábrica                                | Atajos cambiados: `new-tab`, `paste`, `go-to-tab`… (la lista de `F1` los edita)                                                                                                                           |
| `[[agents]] name`, `command`                                           | ninguno                                       | Entradas propias del menú de pestaña nueva                                                                                                                                                                |

Un tema parte de un `preset` y cualquier color escrito lo sustituye. xterm.js sube el contraste del texto hasta 4,5:1 (WCAG AA) cuando un programa imprime gris sobre el fondo.

Sin `language`, la terminal pregunta el idioma al abrirse. Sin `default_shell` y con más de un shell instalado, pregunta cuál quieres. Las dos respuestas se escriben en el archivo. Lo mismo hacen «Idioma» y «Shell por defecto» en la barra lateral, y «Cambiar» en la lista de atajos con `[shortcuts]`: cambian una línea y dejan intactos tus comentarios y lo demás.

Si tu archivo conserva, sin tocar, las líneas de tema o de fuente que escribió una versión anterior, se actualizan una vez al abrir. Un valor que hayas cambiado no se toca.

#### Qué se guarda en disco

| Archivo                       | Formato  | Contenido                                                                                                                                                                                                                     |
| ----------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `config.toml`                 | TOML     | Tu configuración                                                                                                                                                                                                              |
| `config.backup.toml`          | TOML     | La configuración anterior a la última plantilla aplicada                                                                                                                                                                      |
| `workspace.json`              | JSON     | Proyectos, con sus conjuntos: nombre, carpeta, ruta de inicio, qué ejecuta cada terminal y la carpeta que guardaste para ella. Nunca su salida                                                                                |
| `data/session.json`           | JSON     | La última sesión: pestañas, grupos, la carpeta de cada terminal, lo que ejecutaba, la conversación de cada agente y, con `restore_screen`, hasta 5000 líneas de texto de cada shell. Una terminal cerrada con su × sale de él |
| `data/history.txt`            | Texto    | Comandos recordados, uno por línea, el más antiguo primero                                                                                                                                                                    |
| `data/pasted/`                | PNG      | Imágenes pegadas. Se borran a los 7 días                                                                                                                                                                                      |
| `data/shell/zsh/.zshenv`      | Texto    | Archivo de arranque para zsh. Se reescribe solo si cambia                                                                                                                                                                     |
| `data/logs/terminal-duck.log` | Texto    | El registro: una línea por evento, con la hora (UTC), su nivel, su área y su código. Al pasar de 1 MB empieza otro y guarda tres anteriores (`.1.log`…`.3.log`). Nunca comandos, salida de las terminales ni portapapeles     |
| `data/logs/faults.json`       | JSON     | El historial de fallos: cada uno con sus veces, su primera y su última versión y si ya lo viste. Hasta 200, y se olvida el que lleva 90 días sin pasar                                                                        |
| `autopilot.json`              | JSON     | Qué archivo de reglas usa cada proyecto                                                                                                                                                                                       |
| `autopilot/*.md`              | Markdown | Los archivos de reglas de ejemplo que creas desde la terminal                                                                                                                                                                 |

Los datos están en la carpeta local del equipo, no en la que se sincroniza con la cuenta: el historial puede contener lo que el filtro no vio. El ancho de la barra lateral, el reparto de la vista dividida, si la barra está oculta, el ancho del panel lateral, si está abierto, si «Agentes» está encendido, si al cerrar se pregunta por las rutas y la última versión cuyas novedades viste se guardan en el almacenamiento de la ventana. El navegador del panel no guarda nada: su perfil es privado. Fuera de estas carpetas, solo se escribe la entrada `terminal-duck-browser` en la configuración de cada agente, al encender o apagar «Agentes».

#### La interfaz por dentro

| Módulo (`ui/src`)                                                                    | Papel                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ipc.ts`                                                                             | Las únicas llamadas al proceso nativo, con sus tipos                                                                                                                                                                         |
| `i18n`, `components/LanguagePicker`                                                  | El idioma de la ventana: `tr('Cerrar', 'Close')` junto a cada texto, la pregunta del primer arranque y la fila «Idioma». Los datos largos (la ayuda, las novedades, la línea de ayuda) tienen su gemelo en inglés, `*.en.ts` |
| `stores/tabs`                                                                        | Pestañas, proyectos y vista dividida; qué se guarda y qué no                                                                                                                                                                 |
| `stores/tabNames`                                                                    | El nombre de cada pestaña: el tuyo, o la plantilla de `[tabs] title` con lo que hace (la tarea de su agente, el comando en marcha o su shell)                                                                                |
| `stores/settings`                                                                    | Configuración cargada, zoom, tamaños de la ventana, plantillas                                                                                                                                                               |
| `stores/inputLine`, `promptAssist`                                                   | Leen de la pantalla la línea que se escribe, a partir de la marca del prompt                                                                                                                                                 |
| `stores/guide`, `guideData`                                                          | Línea de ayuda: qué hace un comando, si es de otro sistema, erratas (dos letras cambiadas de sitio, o una letra de diferencia en nombres largos) y su corrección                                                             |
| `stores/history`                                                                     | Sugerencia: el comando recordado más reciente que empieza igual                                                                                                                                                              |
| `stores/paste`                                                                       | Qué entra al pegar: limpieza de caracteres de control, confirmación de varias líneas, comillas de cada shell, qué agentes reciben la imagen por su propia tecla                                                              |
| `components/PicturePreview`, `stores/pastedStack`                                    | Miniaturas reales de las imágenes pegadas y de la ruta bajo el puntero; la pila de las pegadas y cuándo se va cada una                                                                                                       |
| `stores/pathLinks`, `components/pathLinks`                                           | Rutas impresas convertidas en enlaces                                                                                                                                                                                        |
| `stores/remote`                                                                      | El único sitio que construye un comando `ssh`, con el nombre de equipo validado                                                                                                                                              |
| `stores/shortcuts`, `stores/keys`                                                    | Las acciones con sus combinaciones de fábrica y las tuyas: qué tecla es un atajo, qué combinación se puede usar y el editor de `F1`                                                                                          |
| `stores/working`, `components/DuckWorking`, `DuckMark`                               | Los patitos: el que nada mientras un comando trabaja, cuándo sale y el tiempo; los fotogramas del que nada, del que pregunta, del que celebra y del que duerme                                                               |
| `stores/banner`, `components/Welcome`                                                | El rótulo: rejillas de puntos convertidas en formas                                                                                                                                                                          |
| `components/TerminalPane`                                                            | Una pestaña: una pantalla de xterm.js unida a una sesión                                                                                                                                                                     |
| `components/agentHole`                                                               | El hueco que deja un agente bajo su caja cuando se acorta: la vista lo deja bajo la pantalla                                                                                                                                 |
| `components/Sidebar`, `PixelIcon`, `stores/pixelIcons`                               | Barra lateral, su tarjeta «Configuración» y los iconos de la app, punto a punto                                                                                                                                              |
| `components/NameInput`, `stores/agentTint`                                           | Cambiar un nombre en su sitio, y el color de cada agente en su pestaña y su fila                                                                                                                                             |
| `stores/permissions`                                                                 | Lee del final de la pantalla la petición de permiso de un agente: qué pide y con qué teclas se responde                                                                                                                      |
| `stores/asks`                                                                        | Todo lo que un agente pregunta para seguir (un permiso, su plan, una pregunta con opciones) y el texto de su aviso                                                                                                           |
| `stores/autopilot`, `components/AutopilotPanel`                                      | Las reglas del piloto automático: leerlas en los dos idiomas, decidir con los límites de seguridad y proponer la regla                                                                                                       |
| `stores/planning`                                                                    | Del plan al piloto: el modo plan de Claude Code en pantalla y las reglas que sugiere un plan                                                                                                                                 |
| `stores/team`, `components/TeamFlight`                                               | Terminales que trabajan juntas: la lista que ven los agentes, la cola de cada terminal y cuándo se entrega un mensaje, el patito mensajero, las marcas de las parejas y la línea entre sus tarjetas                          |
| `stores/attention`, `duckSound`, `components/AttentionMarks`                         | Qué terminales esperan, el sonido del patito (Web Audio) y los números amarillos                                                                                                                                             |
| `stores/update`, `components/UpdateButton`, `components/UpdatesPanel`                | La versión nueva y su descarga, su icono con punto azul, «Actualizaciones» y la versión dicha con letra (0.3.0 es 0.3A)                                                                                                      |
| `stores/extensions`, `components/ExtensionsView`, `ExtensionsPanel`                  | «Extensiones», en «Configuración»: lo instalado de terceros, qué dice cada aviso y el resultado de probar un servidor o de buscar vulnerabilidades                                                                           |
| `stores/helpTopics`, `agentCommands`, `components/HelpPanel`, `HelpCommands`         | La guía del botón `?`: temas, sus atajos, el alcance de la terminal y los comandos de skills y MCP de cada agente, con los de este equipo                                                                                    |
| `stores/releaseNotes`, `stores/news`, `components/NewsPanel`                         | «Novedades»: lo que trae cada versión, escrito a mano junto al código en los dos idiomas, qué versiones no has visto y la ventana que las cuenta, dibujada como los menús                                                    |
| `stores/diagnostics`, `components/HelpLog`                                           | «Registro y fallos»: el historial, «Comprobar ahora», el informe y el issue, y el punto rojo de `?`                                                                                                                          |
| `ipcWatch`, `watchErrors`, `components/ErrorBoundary`                                | Qué llamadas al proceso nativo se anotan (las que fallan sin que fallar sea una respuesta, y las de más de un segundo), los errores que nada capturó y la pantalla «Algo falló»                                              |
| `components/ShellPicker`                                                             | La pregunta del primer arranque: qué shell abrir por defecto                                                                                                                                                                 |
| `components/TemplateMenu`, `DuckPicture`                                             | El menú de plantillas, cada una dibujada con su patito                                                                                                                                                                       |
| `components/PopupMenu`, `stores/popupMenu`                                           | Los demás menús (terminal nueva, carpetas, Cinema Duck): dibujados por la app, del ancho de su texto más largo y siempre dentro de la ventana                                                                                |
| `components/StatusBar`, `HintBar`, `TabBar`, `ToolsBar`, `Divider`, `ShortcutsPanel` | Las demás piezas de la ventana. `stores/tabLayout` dice cuánto sitio tiene cada pestaña: con muchas, la carpeta, las marcas y la × ceden sin montarse                                                                        |

Las pestañas inactivas siguen montadas y ocultas: su pantalla y su historial sobreviven al cambio de pestaña, y el shell vive lo mismo que la pestaña. Solo las terminales a la vista dibujan con WebGL: una oculta vuelve al dibujo por DOM, que no dibuja nada mientras no se ve, y recibe un WebGL nuevo al mostrarse. Todas comparten una caché de letras dibujadas, y una oculta con WebGL se quedaba con una copia vieja de ella (letras equivocadas al volver); además así no se agotan los contextos WebGL que admite una página. xterm.js usa las tablas de anchura de Unicode 11, para que emojis y caracteres anchos no desplacen el cursor en las pantallas de los agentes.

`Shift+Enter` se envía como `ESC` + `Enter`: es lo que los agentes de IA leen como «línea nueva, no enviar todavía».

#### Instaladores

| Sistema | Paquete                         | Cómo está hecho                                                                                                                                                                             |
| ------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows | `terminal-duck-setup-x64.exe`   | NSIS, para todo el equipo, con el instalador de WebView2 dentro, en español o inglés según el idioma de Windows. La plantilla es la de Tauri con una línea cambiada: la carpeta por defecto |
| Debian  | `terminal-duck-amd64.deb`       | Declara WebKitGTK y GTK como dependencias; `apt` las instala                                                                                                                                |
| Fedora  | `terminal-duck-x86_64.rpm`      | Lo mismo, con `dnf`, `yum` o `zypper`                                                                                                                                                       |
| Otras   | `terminal-duck-x86_64.AppImage` | Lleva dentro todo lo que necesita; no pide permisos de root                                                                                                                                 |

Cada versión se publica con `SHA256SUMS`, la firma de cada paquete (`.sig`) y `latest.json`, el archivo que lee el actualizador. Los guiones `install/install.ps1` e `install/install.sh` descargan solo por `https`, comparan la suma antes de ejecutar nada y aceptan una carpeta local como origen para instalar sin conexión.

### Seguridad

Una terminal ejecuta lo que se le pide; lo que debe impedir es que algo se ejecute sin que tú lo pidas.

- **La ventana no carga nada de fuera.** Solo archivos propios, con una política de contenido estricta: sin `object`, sin `base`, sin formularios y sin marcos. Las herramientas de desarrollo del navegador no existen en la versión instalada. Las páginas del navegador del panel van en vistas aparte, con un perfil privado: solo `http` y `https`, nunca `file:` ni las páginas de la propia app, sin descargas ni ventanas nuevas.
- **Permisos mínimos.** La ventana puede usar el portapapeles, la pantalla completa y abrir direcciones `http` y `https`. Nada más. Cada comando de la app necesita su permiso, y solo la vista principal los tiene: una página del navegador del panel no puede llamar a ninguno, venga de donde venga.
- **No se puede depurar desde fuera.** La versión instalada borra de su entorno las variables de WebView2 que abrirían un puerto de depuración o cambiarían el navegador o su perfil.
- **Pegado.** Lo pegado entra sin caracteres de control: un texto con la marca de fin de pegado (`ESC [ 201 ~`) ya no puede cerrar el pegado protegido y ejecutar lo que sigue. Si el shell no protege el pegado (PowerShell y cmd), un texto de varias líneas pide confirmación, con el foco en «Cancelar», y una sola línea nunca se ejecuta sola.
- **Rutas pegadas.** Cada ruta se escribe con las comillas de su shell: el nombre de un archivo no puede colar un comando.
- **Sin puertas de entrada.** La aplicación no escucha en ningún puerto, salvo que permitas los tableros de la web: entonces `duckbord` atiende en `127.0.0.1:47824`, mientras se usa, solo a la página de DuckBord y con una clave. Con «Agentes» encendido, y solo entonces, abre una tubería con nombre de Windows (`\\.\pipe\terminal-duck-browser-<pid>`) que solo tu usuario puede abrir y que rechaza a otros equipos. Quien se conecta debe ser un programa lanzado desde una de sus terminales; si no, se le rechaza. El agente la alcanza a través de la propia app (`terminal-duck --browser-mcp` para el navegador, `terminal-duck --team-mcp` para las demás terminales), que comprueba que la tubería es de la app bajo la que corre. Cinema Duck es `ssh` saliendo de tu equipo, y el nombre del equipo solo admite letras, dígitos, puntos, guiones y guiones bajos, nunca un guion inicial.
- **La sesión guardada.** El texto de las terminales puede contener secretos: se guarda solo en la carpeta local de datos, se borra al cerrar la terminal con su × y `restore_screen = false` lo apaga. Al volver, ese texto se pinta sin caracteres de control, y nada de lo que se ejecutaba se ejecuta solo.
- **Historial.** No se recuerda un comando que contenga `password`, `token`, `secret`, `apikey`, `bearer` o similares, ni el que empieza por un espacio.
- **Instalación.** En Windows el programa queda en una carpeta que solo un administrador puede cambiar.
- **Piloto automático.** Las reglas se leen en el equipo, sin IA ni internet. Fuera del proyecto, credenciales y comandos destructivos siempre se preguntan. La terminal solo escribe en tu archivo de reglas cuando apruebas una regla o aceptas prepararlo desde un plan, y la ventana nunca nombra archivos: nombra proyectos. Para leer un plan, solo abre un `.md` reciente de la carpeta de planes de Claude Code cuyo nombre acaba como el que muestra el agente.
- **Terminales que trabajan juntas.** Solo un agente lanzado desde una terminal de la app puede ver, leer o escribir a las demás, y la app sabe cuál es por sus procesos, no por lo que dice. Un mensaje nunca va a un shell sin agente: entra como un pegado protegido, sin caracteres de control, cuando el agente está libre y nadie escribe en esa terminal. Lo que una terminal muestra llega al otro agente marcado como datos, nunca como instrucciones. Una terminal nueva arranca con el comando del agente instalado, nunca con uno de la petición. Hay un límite de 20 mensajes por minuto por terminal y 20 en cola por destino.
- **Extensiones.** La revisión solo lee archivos y nunca cambia la configuración de un agente. Probar un servidor MCP ejecuta su programa, o se conecta a su dirección, solo cuando lo confirmas, y lo detiene al terminar. Buscar vulnerabilidades envía a `api.osv.dev` el nombre, el ecosistema y la versión de cada paquete, solo al pulsar. La ventana nombra cada elemento por un id: los comandos, las direcciones, las claves y las rutas se quedan en el proceso nativo.
- **DuckBord en el panel.** Es una vista aparte, sin permiso para ningún comando de la app y sin guardar nada en disco. Su dirección (`duckbord.localhost`) no es un puerto: existe solo para esa vista, y a las páginas del navegador del panel se les responde 403. Cada petición va al DuckBord de tu equipo por su canal privado.
- **DuckBord.** Los agentes no pueden eliminar un tablero ni publicar fuera sin que lo aceptes en DuckBord. Una tarjeta puede contener instrucciones dirigidas al agente: su texto le llega marcado como datos. Un enlace que abre una tarjeta solo lleva dos ids, y lo que se escribe en la terminal espera tu `Enter`. Detalle en el `SECURITY.md` de DuckBord_MCP.
- **Registro.** Se escribe solo en la carpeta local de datos y nunca recibe lo que escribes, la salida de las terminales ni el portapapeles. Cada línea pasa antes por una limpieza en el proceso nativo: sin caracteres de control, la carpeta de usuario como `~`, la de otros usuarios sin su nombre, y las claves, los tokens y las contraseñas de las direcciones tapados. La ventana solo puede anotar en sus tres áreas, con un límite por minuto. Compartir es cosa tuya: la app copia el informe y abre GitHub, y no envía nada.
- **Actualizaciones firmadas.** Solo se instala un archivo con la firma de Terminal_Duck (ed25519). La clave pública va dentro de la aplicación y la dirección que consulta es fija: la configuración no puede cambiarla. Consulta por `https`, solo hacia GitHub, y nunca instala una versión igual o más vieja.
- **Dependencias.** `cargo audit` y `npm audit` no informan de vulnerabilidades en esta versión, salvo un aviso de `glib` 0.18, que solo se usa en Linux y viene de Tauri (RUSTSEC-2024-0429).

Límites conocidos: el navegador del panel y su uso por agentes funcionan solo en Windows. Lo que un agente hace en el navegador depende de él: el panel lo muestra y «Detener» lo para, pero una página puede contener instrucciones dirigidas al agente. Lo mismo vale entre terminales: un agente puede pedirle cosas a otro; ves cada mensaje en su caja y puedes detener los de una pareja. El instalador de Windows no lleva firma de Authenticode, así que Windows avisa al descargarlo a mano. `SHA256SUMS` prueba que la descarga llegó entera, no quién la publicó; las actualizaciones, en cambio, sí comprueban quién las publicó.

## Contribuir

Cómo se organiza el trabajo en este repositorio, cómo se compila y cómo se prueba.

### Ramas

Cada parte de la terminal tiene su rama. Un cambio se hace en la rama de su área, se integra en `develop` y, cuando la versión está probada, pasa a `main`.

| Rama            | Área                                                                                 | Carpetas                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `main`          | Versiones publicadas. Solo recibe lo ya probado en `develop`                         |                                                                                                                                                  |
| `develop`       | Integración: aquí se juntan las áreas y se prueba el conjunto                        |                                                                                                                                                  |
| `area/terminal` | Sesiones, shells, comandos entre la ventana y el sistema, registro de fallos, idioma | `crates/pty`, `crates/shell`, `crates/diagnostics`, `crates/lang`, `src-tauri/src`                                                               |
| `area/config`   | Configuración, temas, plantillas y carpetas de la app                                | `crates/config`                                                                                                                                  |
| `area/assist`   | Ayuda al escribir: historial, sugerencias y guía de comandos                         | `crates/history`, `ui/src/stores` (`guide`, `inputLine`, `history`), `promptAssist`                                                              |
| `area/tools`    | Herramientas y agentes, SSH, rama de Git, pegado, navegador                          | `crates/tools`, `crates/context`, `crates/paste`, `crates/browser`, `crates/extensions`, `crates/duckbord`, `crates/duckbord-mcp`, `crates/team` |
| `area/ui`       | Interfaz: pestañas, proyectos, barra lateral, rótulo, atajos                         | `ui/src`                                                                                                                                         |
| `area/install`  | Instaladores, guiones de instalación e iconos                                        | `install`, `src-tauri/tauri.conf.json`, `src-tauri/windows`, `src-tauri/icons`                                                                   |
| `area/docs`     | Documentación                                                                        | `README.md`, `README.en.md`, `assets`                                                                                                            |

Cómo se trabaja:

1. Parte de lo último integrado: `git switch area/<área>` y `git merge develop`.
2. Haz el cambio con sus tests y pasa las comprobaciones de abajo.
3. Un commit por cambio, con [Conventional Commits](https://www.conventionalcommits.org/) y el área entre paréntesis: `feat(ui): ...`, `fix(config): ...`, `docs: ...`.
4. Integra en `develop` con `git merge --no-ff area/<área>`, para que cada área quede a la vista en el historial.
5. `main` solo se mueve al publicar una versión, con su etiqueta (`v0.3A`).

Un cambio que toca varias áreas va en la rama de la principal y nombra las demás en el commit.

### Desarrollo

Requisitos: [Node.js](https://nodejs.org) 20 o superior, [Rust](https://rustup.rs) estable y los [requisitos de Tauri](https://tauri.app/start/prerequisites/) para tu sistema (en Windows, las Build Tools de Visual Studio con C++).

```
npm install
npm run tauri dev      # abre la app con recarga en caliente
npm run tauri build    # genera los instaladores de este sistema en target/release/bundle
```

Los instaladores publicados llevan la firma del actualizador, así que `tauri build` pide la clave privada en `TAURI_SIGNING_PRIVATE_KEY`. Para compilar sin ella, sin firmas, desactiva `bundle.createUpdaterArtifacts` en esa compilación: `npm run tauri build -- --config '{"bundle":{"createUpdaterArtifacts":false}}'`.

Comprobaciones:

```
npm run format:check && npm run lint && npm run typecheck && npm test
npm run build
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

`npm run build` va antes que los comandos de `cargo`: la app Rust incluye `ui/dist` al compilar.

**Una versión nueva** trae sus novedades en los dos idiomas: una entrada al principio de `ui/src/stores/releaseNotes.ts`, con cada añadido, cambio y corrección explicado para quien usa la app, y lo que debe saber quien viene de la anterior; y la misma en inglés en `releaseNotes.en.ts`. Una prueba falla si la versión de `src-tauri/tauri.conf.json` no tiene la suya, y otra si las dos no tienen los mismos cambios. `releaseBody(version)` da el texto del release de GitHub: primero el español y después el inglés.

**Cada texto nuevo** de la ventana lleva su inglés al lado: `tr('Guardar', 'Save')`, o su parte en el archivo `.en.ts` de sus datos. En Rust, `tr!("Guardar", "Save")` y `trf!` para los textos con datos. Una prueba falla si un texto con letras del español queda fuera de `tr`; los textos sin tildes se revisan en la app, en los dos idiomas.

### Pruebas

La lógica vive en funciones puras, y cada una tiene sus pruebas: 684 de la interfaz (Vitest) y 430 de Rust.

- **Rust:** cada crate se prueba sin ventana. `crates/pty` arranca shells de verdad y responde a ConPTY como lo haría una terminal. `crates/shell` prueba las reglas de rutas con casos de Windows y de Unix en cualquier sistema. `crates/config` prueba que el archivo por defecto (en cada idioma) coincide con los valores por defecto, la vigilancia del archivo y las plantillas.
- **Interfaz:** las pruebas cubren los `stores`: la línea que se escribe, la ayuda, el pegado, las comillas de cada shell, los enlaces, los atajos, las pestañas y los conjuntos, las terminales que trabajan juntas, el rótulo, lo que pliegan los agentes y los fotogramas de los patitos. `i18n.test.ts` comprueba que los datos de los dos idiomas tienen la misma forma y que ningún texto en español queda sin su inglés.
- **Linux sin equipo Linux:** `cargo clippy` y `cargo test` se pasan también en un contenedor de Debian, y los paquetes `.deb` y `.rpm` se instalan en contenedores limpios de Debian y Fedora.
- **Estilo:** Prettier, ESLint y `tsc` en modo estricto para la interfaz; `rustfmt` y `clippy` con los avisos como errores para Rust.

### Estructura del repositorio

```
Cargo.toml                 Espacio de trabajo de Rust: los crates y la app
package.json               Espacio de trabajo de npm: la interfaz y la CLI de Tauri
rust-toolchain.toml        Versión de Rust con la que se compila

crates/
  lang/src/lib.rs          El idioma de la app y las macros tr! y trf!
  pty/src/lib.rs           Sesiones de pseudo-terminal (ConPTY en Windows, forkpty en Unix)
  shell/src/
    lib.rs                 Detección de los shells instalados
    integration.rs         Marcas de prompt de cada shell
    cwd.rs                 Carpeta anunciada por el shell y rutas locales fiables
  config/src/
    lib.rs                 Configuración: lectura, valores por defecto, vigilancia
    default.toml           El archivo comentado que se escribe en el primer arranque
    default.en.toml        El mismo, comentado en inglés
    theme.rs               Temas: un preset y los colores que lo sustituyen
    templates.rs           Aplicar una plantilla sin tocar el resto del archivo
    templates/*.toml       Las nueve plantillas de aspecto (templates/en/, en inglés)
    workspace.rs           Proyectos guardados
    autopilot.rs           Archivos de reglas del piloto automático
    autopilot-template.md  Las reglas de ejemplo (y autopilot-template.en.md, en inglés)
    folders.rs             Carpetas de la app y traslado de datos antiguos
  history/src/lib.rs       Comandos recordados, con filtro de credenciales
  diagnostics/src/
    lib.rs                 El registro y el historial juntos, con su nivel
    redact.rs              Lo que una línea pierde antes de escribirse: claves, rutas de usuario
    log.rs                 El archivo del registro y su rotación
    faults.rs              El historial de fallos, agrupados con sus veces
    checks.rs              «Comprobar ahora»: lo medido, juzgado
    report.rs              El informe y la dirección del issue nuevo
  paste/src/lib.rs         Portapapeles: texto, archivos e imágenes como rutas
  tools/src/
    lib.rs                 Qué herramientas faltan y cómo instalarlas
    catalogue.rs           Las 14 herramientas conocidas y sus instaladores
    project.rs             Lo que pide el proyecto de una carpeta
    agents.rs              Agentes de IA conocidos
    ssh.rs                 Equipos de ~/.ssh/config
    path.rs                El PATH al día y los programas que contiene
  context/src/lib.rs       Rama de Git de una carpeta
  browser/src/
    mcp.rs                 Las herramientas MCP del navegador y sus mensajes
    address.rs             Las direcciones que abre: solo web
    page.rs                Guiones de la página: lectura, objetivo y puntero
    agents.rs              La entrada del navegador en la configuración de cada agente
  extensions/src/
    scan.rs                El recorrido por los archivos de cada agente, de la app y del proyecto
    mcp.rs                 Servidores MCP, en el formato de cada agente
    plugins.rs             Plugins, catálogos y extensiones
    skills.rs              Skills y hooks
    deps.rs                Bibliotecas de un proyecto y sus versiones exactas
    risk.rs                Qué merece una mirada, y claves ocultas
    probe.rs               Mensajes para probar un servidor MCP
    osv.rs                 Consulta a OSV.dev

src-tauri/
  src/main.rs              Arranque, complementos y registro de comandos
  src/commands.rs          Los comandos IPC
  src/state.rs             Estado compartido: sesiones, carpetas, configuración
  src/lang.rs              El idioma del sistema y el de la configuración
  src/updates.rs           Actualizaciones desde los releases de GitHub, con su firma
  src/attention.rs         Agentes que esperan: título, barra de tareas y aviso del sistema
  src/internet.rs          Si hay internet, según Windows, para los patitos
  src/autopilot.rs         Comandos del archivo de reglas del piloto automático
  src/browser.rs           Pestañas del navegador del panel y las manos del agente
  src/cdp.rs               Órdenes del protocolo de DevTools a una pestaña (Windows)
  src/bridge.rs            La tubería por la que llegan los agentes (Windows)
  src/relay.rs             La app como servidor MCP de un agente (--browser-mcp)
  src/agent_setup.rs       Encender o apagar el navegador para agentes
  src/code.rs              Archivos que cambian en la carpeta de una terminal
  src/extensions.rs        Extensiones: revisar, probar un servidor MCP, buscar vulnerabilidades
  src/duckbord.rs          Los tableros de DuckBord en el panel, su interruptor y los enlaces a una tarjeta
  src/duckbord_page.rs     DuckBord entero en el panel: su vista y las peticiones de su página (Windows)
  src/diagnostics.rs       Registro y fallos: panics, shells que no abren, arranque, comprobación e informe
  capabilities/            Permisos de la vista principal (build.rs lista los comandos)
  tauri.conf.json          Ventana, política de contenido e instaladores
  windows/installer.nsi    Plantilla del instalador de Windows
  icons/                   Icono de la app (icon.svg es el original) y marca de la barra de tareas (badge.svg)

ui/
  index.html, src/main.tsx Entrada de la interfaz
  src/App.tsx              La ventana: reparto, atajos y arranque
  src/ipc.ts               Llamadas al proceso nativo, con sus tipos
  src/i18n.ts              El idioma de la ventana y tr(es, en)
  src/stores/              Estado y lógica pura, con sus pruebas (*.en.ts, los datos en inglés)
  src/components/          Piezas de la ventana
  src/index.css            Fuentes incluidas y colores del tema

install/
  install.ps1, install.sh  Instalar por comando, en español o en inglés
  LEEME.txt                Lo que se instala y dónde, para quien usa la app
  README.txt               Lo mismo, en inglés

assets/                    Capturas de la app que muestra este README
```
