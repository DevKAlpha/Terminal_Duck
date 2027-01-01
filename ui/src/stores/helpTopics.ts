/**
 * The guide of the app: what it does, the tools it has and how far it goes.
 * The `?` button of the strip of tabs shows it. Plain data: the panel only
 * draws it, and a test checks that every key named here is a real shortcut.
 */

import { tr } from '../i18n';
import { HELP_TOPICS_EN } from './helpTopics.en';
import type { ShortcutId } from './shortcuts';

/** One thing the user can do, with the keys that do it when there are some. */
export interface HelpItem {
  text: string;
  /** The shortcuts that do it: the panel shows their keys as the user set them. */
  shortcuts?: ShortcutId[];
  /** Keys of the terminal's own, exactly as `FIXED_KEYS` writes them. */
  keys?: string;
  /** What to type for it, in a shell or in an agent, shown as code. */
  command?: string;
}

export interface HelpTopic {
  id: string;
  title: string;
  /** One or two sentences: what the topic is about. */
  summary: string;
  items: HelpItem[];
}

/** The help in the language of the window (`helpTopics.en.ts` has the English). */
export const helpTopics = (): HelpTopic[] => tr(HELP_TOPICS, HELP_TOPICS_EN);

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'what',
    title: 'Qué es',
    summary:
      'Una terminal de escritorio para trabajar con los shells de tu equipo, con Git y con agentes de IA. Te explica lo que escribes mientras lo escribes.',
    items: [
      {
        text: 'Abre los shells que ya tienes: PowerShell, cmd, Git Bash, WSL, bash, zsh o fish. No trae un shell propio.',
      },
      { text: 'Cada pestaña es una sesión: un shell o un agente de IA.' },
      {
        text: 'Pensada también para quien empieza: avisa de los comandos de otro sistema, de las erratas y de los que son fáciles de lamentar.',
      },
      {
        text: 'Funciona en Windows y en Linux. Su configuración es un archivo de texto que puedes leer y editar.',
      },
      {
        text: 'Habla español e inglés. La primera vez pregunta cuál, y «Idioma», en «Configuración» de la barra lateral, lo cambia al momento, sin reiniciar. Los comentarios del archivo de configuración, las plantillas y las reglas nuevas siguen el idioma elegido; language, arriba del archivo, lo guarda.',
      },
    ],
  },
  {
    id: 'projects',
    title: 'Proyectos, conjuntos y pestañas',
    summary:
      'Un proyecto es una carpeta con sus terminales. Un conjunto junta las terminales que tú elijas, de un proyecto o de General, por ejemplo un agente y el servidor que prueba.',
    items: [
      {
        text: 'Crea un proyecto con el + de la barra lateral: te pide la carpeta.',
        shortcuts: ['new-project'],
      },
      {
        text: 'Abre una terminal nueva con el + de la barra de pestañas. La tecla la abre con el shell por defecto, sin preguntar.',
        shortcuts: ['new-tab'],
      },
      {
        text: 'Pasa a la terminal siguiente o anterior del proyecto, o ve a la 1 a 9.',
        shortcuts: ['next-tab', 'previous-tab', 'go-to-tab'],
      },
      {
        text: 'Arrastra una pestaña, o una terminal en la barra lateral, para cambiarla de sitio dentro de su proyecto, su conjunto o General. Las dos barras muestran el mismo orden, que se guarda con la sesión. Con el teclado, la terminal en uso se mueve un sitio a la izquierda o a la derecha.',
        shortcuts: ['move-tab-left', 'move-tab-right'],
      },
      { text: 'Cierra la terminal en uso.', shortcuts: ['close-tab'] },
      {
        text: 'Con muchas terminales o proyectos, la barra lateral y la de pestañas se desplazan con la rueda del ratón. El borde por el que quedan más se desvanece. La barra de pestañas muestra a la vez 4 en un portátil y 5 en un escritorio (una pantalla de 1600 px o más): con más, esas llenan la fila y las demás se alcanzan desplazándola. Con varias, la carpeta se ve solo en la pestaña en uso, y en una ventana estrecha la × de las demás aparece al pasar el ratón: los patitos y las marcas nunca se montan.',
      },
      {
        text: 'El menú de terminal nueva deja elegir el shell o el agente de IA.',
        shortcuts: ['new-tab-menu'],
      },
      {
        text: 'La primera vez, la terminal pregunta qué shell abrir por defecto. «Shell por defecto», en «Configuración» de la barra lateral, lo cambia cuando quieras.',
      },
      {
        text: 'Un proyecto, y también General, puede tener tantos conjuntos como quieras. El botón de conjunto nuevo, en su fila, crea uno al momento con una terminal y te deja escribir su nombre. Cambia el nombre de cualquier conjunto con doble clic o F2 en su fila.',
      },
      {
        text: 'Para crear un conjunto, elige varias terminales de un proyecto, o de General, con Ctrl+clic (una más) o Mayús+clic (todas las de en medio), en la barra lateral o en las pestañas, y pulsa «Crear conjunto». Sus terminales arrancan donde las demás de su grupo.',
      },
      {
        text: 'Un conjunto nuevo enciende «Agentes» si estaba apagado: sus agentes tienen el navegador y las demás terminales desde su próxima sesión, y lo mismo «Agentes y otras terminales» de DuckBord, para tus tableros. Un aviso dice qué agente recibió qué. agent_tools = false, en [sets] del archivo de configuración, lo evita.',
      },
      {
        text: 'El botón de cada terminal en la barra lateral la lleva a otro conjunto de su grupo, o la saca del suyo, sin reiniciarla.',
      },
      {
        text: 'Una terminal sin nombre tuyo se llama por lo que hace: la tarea de su agente (Claude Code la resume), el comando en marcha o su shell. title, en [tabs] del archivo de configuración, cambia cómo, con {tarea}, {agente}, {comando} y {shell}. Cambia el nombre como quieras: doble clic en su pestaña o en su fila, el lápiz de su fila, o la tecla para la terminal en uso. Tu nombre manda; vacío, vuelve el de lo que hace.',
        shortcuts: ['rename-tab'],
      },
      {
        text: 'Mientras un agente de IA está abierto en una terminal, su pestaña y su fila llevan el color del agente: Claude Code terracota, Codex verde, Gemini CLI azul, OpenCode cian y GitHub Copilot CLI morado. Un shell o un comando del sistema no cambian de color.',
      },
      {
        text: 'En la barra lateral, cada terminal es una tarjeta. Las de un conjunto forman una sola tarjeta, dividida en partes, cada una con el color de su agente.',
      },
      {
        text: 'Cada pestaña dice en qué carpeta trabaja, tras su nombre: dentro de su proyecto, desde el proyecto («PowerShell · ui/src»). show_folder = false, en [tabs] del archivo de configuración, la quita.',
      },
      {
        text: 'Cambiar de proyecto o de conjunto no detiene nada: lo que corre en los demás sigue corriendo.',
        shortcuts: ['next-project', 'previous-project'],
      },
      {
        text: 'Al volver a abrir la app, todo vuelve como estaba: las pestañas, en su orden y sus grupos, la que estaba a la vista y la vista dividida. Cada terminal arranca al entrar en su pestaña, en la carpeta en la que estaba, con su texto anterior atenuado encima.',
      },
      {
        text: 'Lo que se ejecutaba no se ejecuta solo: queda escrito en el prompt, y Enter lo ejecuta otra vez. Una conexión SSH queda escrita: Enter reconecta. Cada agente de IA vuelve a su conversación; una tarea a medias sigue si le escribes «continúa».',
      },
      {
        text: 'Cómo vuelve cada agente: claude --resume con su conversación, codex resume --last, gemini --resume latest, opencode --continue y copilot --resume. Si hay varios del mismo agente en la carpeta y no se sabe cuál es cuál, abre la lista del agente en lugar de adivinar.',
      },
      {
        text: 'La sesión se guarda cada 30 segundos y al cerrar la ventana. Vuelven hasta 5000 líneas del texto de cada shell; los procesos no vuelven.',
      },
      {
        text: 'El texto guardado puede contener secretos: queda solo en este equipo y se borra al cerrar la terminal con su ×. restore_screen = false, en [session] del archivo de configuración, lo apaga.',
      },
      {
        text: '«Carpeta de inicio», en «Configuración» de la barra lateral, elige la carpeta donde abren las terminales nuevas de General, sin tener que escribir cd. La fila muestra la elegida; ~ es tu carpeta de usuario. El botón de carpeta de la fila de un proyecto elige dónde arrancan las suyas.',
      },
      {
        text: 'Al cerrar la app, la sesión guarda la carpeta de cada terminal. Solo si no se puede guardar, y alguna terminal está en otra carpeta, la app pregunta si guardar esa ruta para la próxima vez. «No volver a preguntar» lo apaga; «Carpeta de inicio», en su apartado «Al cerrar la app», lo vuelve a encender.',
      },
    ],
  },
  {
    id: 'window',
    title: 'Ventana y vista dividida',
    summary:
      'La barra de proyectos, la terminal y una segunda terminal a su lado: tú decides cuánto ocupa cada una.',
    items: [
      {
        text: 'Oculta la barra lateral para dar todo el ancho a la terminal. Arrastra su borde derecho para ensancharla o estrecharla.',
        shortcuts: ['toggle-sidebar'],
      },
      {
        text: 'La vista dividida pone dos terminales del proyecto lado a lado; si solo hay una, abre otra. Arrastra la línea del medio para repartir el espacio: ninguna mitad baja del 20 %.',
        shortcuts: ['toggle-split'],
      },
      {
        text: 'Un clic en una mitad le da el teclado, y una línea de color arriba marca cuál lo tiene. Elegir otra pestaña la pone en esa mitad.',
        shortcuts: ['other-half'],
      },
      {
        text: 'Da más sitio a la mitad derecha o a la izquierda.',
        shortcuts: ['grow-left', 'grow-right'],
      },
      {
        text: 'Los divisores también se mueven con el teclado: Tab lleva el foco a uno y las flechas lo mueven.',
      },
      {
        text: 'Cada mitad tiene su barra de carpeta y rama. Cuanto más estrecha es, menos dicen sus botones: «Piloto automático» pasa a «Piloto» y luego a su icono.',
      },
      {
        text: 'La barra de desplazamiento sale siempre que la terminal tiene historial, y se marca más al pasar el ratón. Arrástrala para recorrerlo; un clic encima o debajo pasa una pantalla. Un programa a pantalla completa (un editor) no tiene historial: ahí no sale.',
      },
      {
        text: 'La vista dividida es de cada proyecto. La que estaba a la vista vuelve al abrir la app, y los tamaños que elijas se recuerdan.',
      },
    ],
  },
  {
    id: 'typing',
    title: 'Mientras escribes',
    summary:
      'La terminal lee el comando que escribes, sin enviarlo a ningún sitio, y te ayuda con él.',
    items: [
      {
        text: 'Sugiere en gris un comando anterior que empieza igual; la flecha → también lo acepta. Donde PowerShell o fish dibujan su propia sugerencia, Tab también la acepta. Sin nada en gris, Tab sigue siendo el autocompletado del shell.',
        shortcuts: ['accept-suggestion'],
      },
      {
        text: 'La línea de ayuda, en la barra inferior, dice qué hace el comando, si es de otro sistema (cls en Linux propone clear), si funciona distinto aquí (ls -la en PowerShell propone ls -Force), si parece una errata (gti propone git), si es fácil de lamentar (rm -rf, git push --force) o si el programa no está instalado.',
      },
      {
        text: 'El aviso no impide ejecutar el comando. En el primer prompt de cada terminal, la línea muestra un consejo de uso.',
      },
      {
        text: 'Cuando la línea propone un cambio, lo aplica sin borrar lo que escribiste.',
        shortcuts: ['apply-fix'],
      },
      {
        text: 'Como en un chat: Shift y las flechas seleccionan parte del comando (Ctrl+Shift, por palabras), Supr o Retroceso la borran y escribir encima la reemplaza. Lo seleccionado con el ratón, también.',
      },
      {
        text: 'select_with = "ctrl", en [input] del archivo de configuración, vuelve a seleccionar con Ctrl y las flechas. En Claude Code se selecciona siempre con Shift.',
      },
      { text: 'Copia lo seleccionado.', shortcuts: ['copy'] },
      {
        text: 'Recuerda tus comandos en un archivo de texto. No guarda los que parecen llevar una contraseña o un token, ni los que empiezan por un espacio, ni lo que escribes dentro de un programa. Para olvidarlos todos, borra ese archivo.',
      },
      {
        text: 'En [input] del archivo de configuración: history_size = 0 apaga el recuerdo, suggestions = false oculta las sugerencias y hints = false quita la línea de ayuda.',
      },
      {
        text: 'Funciona en PowerShell, cmd, Git Bash, bash, zsh, fish y WSL. Dentro de otro programa (un editor, un agente de IA) todas las teclas van al programa sin cambios.',
      },
    ],
  },
  {
    id: 'working',
    title: 'Mientras un comando trabaja',
    summary: 'Un comando que tarda deja la pantalla quieta, y una pantalla quieta parece colgada.',
    items: [
      {
        text: 'Si un comando sigue en marcha pasado un segundo, un patito nada en la barra inferior con una palabra de lo que hace (Remando, Chapoteando, Buceando…) y el tiempo que lleva.',
      },
      {
        text: 'Un patito pequeño nada también en la pestaña y en la fila de la barra lateral de cada terminal que trabaja, aunque no la mires. Con el grupo plegado, sale en su cabecera.',
      },
      {
        text: 'Mientras algo se instala (winget install, npm install, pip install…), el patito trabaja de ingeniero: casco de obra y una llave inglesa que saca chispas.',
      },
      {
        text: 'Cuando un agente te pregunta algo para seguir (un permiso, su plan o una pregunta con opciones), el patito pequeño mira un «?» amarillo hasta que respondes.',
      },
      {
        text: 'Cuando un agente termina su trabajo, el patito pequeño salta y grazna entre destellos, junto a la «:D», hasta que lo ves.',
      },
      {
        text: 'Cuando un comando que tardó o el trabajo de un agente acaba en un error, el patito pequeño se queda bajo una nube de tormenta, mojado y con el ojo rojo, junto a una «:(» roja, hasta que lo ves.',
      },
      {
        text: 'Una terminal en su prompt, sin agente, que pasa 10 segundos sin teclas ni salida se aburre: su patito entorna el ojo, suelta unos «...» y bosteza. A los 5 minutos se duerme: cierra el ojo. Un agente que espera tu mensaje no se aburre: se duerme pasado un minuto. Lo que escribes lo despierta, y un agente cuya pantalla sigue cambiando no se duerme.',
      },
      {
        text: 'Sin internet, el patito pequeño busca la conexión: mira a su alrededor mientras las barras de señal intentan llenarse y se apagan. Sale en las terminales con agente y en las que no hacen nada; un comando en marcha sigue con su patito, porque puede no necesitar la red, y un agente que te pregunta algo sigue esperando tu respuesta. Lo dice Windows, por la comprobación que ya hace: la app no envía nada para saberlo.',
      },
      {
        text: 'Para detenerlo: Ctrl+C. Si hay texto seleccionado, Ctrl+C lo copia.',
        keys: 'Ctrl+C',
      },
      {
        text: 'Con programas que hablan contigo (editores, ssh) el patito no sale. Con un agente de IA, el patito pequeño nada mientras piensa o usa sus herramientas.',
      },
      {
        text: 'Si escribes en el programa (una respuesta, una contraseña), el patito se va hasta el próximo comando: el programa está hablando contigo.',
      },
      {
        text: 'Con el grupo plegado, su cabecera muestra un solo patito: el que pregunta; si no, el que nada; si no, el que celebra. Duerme solo cuando ninguna terminal trabaja, pregunta ni acaba de terminar.',
      },
    ],
  },
  {
    id: 'agents',
    title: 'Agentes de IA',
    summary:
      'Claude Code, Codex, Gemini CLI, OpenCode y GitHub Copilot CLI se abren como una pestaña más.',
    items: [
      {
        text: 'Los instalados salen en el menú de terminal nueva. Los que faltan se instalan desde ahí, en una pestaña donde ves el comando.',
      },
      {
        text: 'Claude Code abre su vista clásica: la conversación queda en el historial de la terminal y la barra de desplazamiento la recorre. Cuando su caja se acorta (se cierra el menú de /), la terminal no deja un hueco negro debajo: muestra encima lo anterior. classic_view = false, en [claude_code] del archivo de configuración, deja elegir a Claude Code.',
      },
      {
        text: 'Puedes añadir cualquier otro agente o herramienta en la configuración, en [[agents]], con su name y su command.',
      },
      {
        text: 'Si eliges la vista de Claude Code con CLAUDE_CODE_NO_FLICKER o CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN en tu entorno, manda la tuya.',
      },
      {
        text: 'Pega una imagen o una captura y el agente la recibe como imagen ([Image #1] en Claude Code).',
        shortcuts: ['paste'],
      },
      { text: 'Escribe varias líneas sin enviar el mensaje.', shortcuts: ['newline'] },
      {
        text: 'En el mensaje a Claude Code se selecciona como en un chat: Shift y las flechas, o el ratón. Supr o Retroceso borran lo seleccionado y escribir encima lo reemplaza.',
      },
      {
        text: 'Lo que Claude Code pliega se abre con un clic: «… +70 lines» muestra todo lo que hizo (Ctrl+O), y «↑ 66 more lines» muestra el resto del cambio que pide (Re Pág; Ctrl+Fin vuelve a la pregunta).',
        shortcuts: ['show-folded'],
      },
      {
        text: 'Cuando un agente espera tu respuesta (un permiso, su plan o una pregunta con opciones), suena un patito de hule y un número amarillo aparece en su pestaña, en su proyecto y en la barra de tareas. El número se va al entrar en su pestaña. No suena si estás mirando esa terminal.',
      },
      {
        text: 'Con la ventana tapada o minimizada también avisa, siempre, y el sistema muestra lo que pide el agente. Se quita con «system = false» en [notifications].',
      },
      {
        text: 'Cuando un agente termina su trabajo y espera tu siguiente mensaje, suena el mismo patito y aparece «:D» en lugar del número: no pide nada, ya acabó. Se quita con «done = false» en [notifications].',
      },
      {
        text: 'Cuando un comando que tardó más de un segundo acaba con un código de error, o el trabajo de un agente acaba en un error de la API, suena el mismo patito y aparece «:(» en lugar del número. Un comando que paras con Ctrl+C no cuenta, y cmd no dice cómo acaban sus comandos. Se quita con «failed = false» en [notifications].',
      },
      {
        text: 'En [notifications]: sound = false calla el patito, volume (de 0 a 1) cambia su volumen y badge = false quita los números, la «:D» y la «:(».',
      },
      {
        text: 'Claude Code se reconoce entero: sus permisos, su plan y sus preguntas con opciones. Codex, Gemini CLI, OpenCode y GitHub Copilot CLI, por las palabras de su petición de permiso.',
      },
      {
        text: 'La terminal abre el agente y le pasa lo que pegas, pero no lo controla ni lee lo que hace: es un programa aparte, con sus propios permisos.',
      },
    ],
  },
  {
    id: 'panel',
    title: 'Panel lateral y navegador',
    summary:
      'A la derecha de las terminales: el código que escribe el agente y un navegador que los agentes pueden usar mientras miras.',
    items: [
      {
        text: 'Ábrelo con el botón de la derecha de la barra de pestañas. Tiene tres pestañas: «Código», «Navegador» y «DuckBord». Su borde se arrastra para darle más o menos sitio.',
        shortcuts: ['toggle-side-panel'],
      },
      {
        text: '«Código» muestra los archivos que cambian en la carpeta de la terminal en uso, el último arriba. Se ve como en un editor de código: sobre gris oscuro, con la letra monoespaciada de siempre (Consolas en Windows), los colores de su lenguaje (TypeScript, JavaScript, Rust, Python, Go, Java, C, C#, PHP, CSS, JSON, TOML, YAML, SQL, shell, HTML y Markdown, entre otros) y los números de línea quietos mientras el código se desplaza a un lado. Una barra junto a los números marca las líneas que cambiaron. Arriba, «Ir al cambio», «Ajustar» las líneas largas (se recuerda) y «Copiar» el archivo. Los colores salen de la paleta del aspecto. Sigue al último cambio hasta que eliges un archivo. Se salta node_modules, target, .git y las carpetas de compilación.',
      },
      {
        text: 'En «Navegador», una fila junta «Segundo plano» y las pestañas del navegador del panel; su + abre una nueva. Escribe una dirección o lo que quieras buscar (DuckDuckGo).',
      },
      {
        text: '«Agentes» está en «Para tus agentes», arriba de «Extensiones» (en «Configuración» de la barra lateral), y viene encendido: la primera vez, la app lo enciende si nunca lo tocaste, y si lo apagas no vuelve a encenderse. Con él, Claude Code, Gemini CLI, OpenCode y GitHub Copilot CLI reciben el navegador como herramienta (MCP) desde su próxima sesión, y los cinco agentes, Codex incluido, las demás terminales (ver «Terminales que trabajan juntas»). Cuando un agente abre una página, el panel la muestra y ves su puntero, con su color y su nombre.',
      },
      {
        text: '«Detener» quita la pestaña al agente: lo que intente después en el navegador se le rechaza. «Dejar que siga» se la devuelve.',
      },
      {
        text: 'El navegador usa un perfil aparte, sin tus cuentas, cookies ni contraseñas, y se vacía al cerrar la app. Solo abre páginas http y https y no descarga archivos.',
      },
      {
        text: 'Los agentes llegan a él por una tubería de Windows que solo tu usuario puede abrir, y solo desde una terminal de esta app: no hay ningún puerto de red. Al apagar «Agentes», se quita de su configuración.',
      },
      {
        text: '«Navegador» muestra la página que un agente navega en segundo plano y, debajo, la actividad: lo que cada agente hace en el navegador, la tarea en la que dice que trabaja y los comandos de todas las terminales, con lo último arriba. Los comandos que un agente ejecuta por dentro no salen ahí: solo los conoce él, y los ves en su terminal.',
      },
      {
        text: 'Con BrowserSkynnet instalado (un programa aparte), «Agentes» también da a los cinco agentes un navegador en segundo plano. Trabajan en él sin abrir ventanas ni mover tu ratón, y el panel no se abre solo: un punto con el color del agente en el botón del panel avisa. En la pestaña «Navegador» ves la página y su puntero mientras navega, y puedes detenerlo.',
      },
      {
        text: 'El navegador en segundo plano recuerda las sesiones que tú inicies en él, con browser-skynnet login. Cualquier agente que lo use puede actuar con esas cuentas: inicia solo las que quieras prestarle.',
      },
      {
        text: 'El navegador funciona solo en Windows por ahora. En Linux el panel muestra el código.',
      },
    ],
  },
  {
    id: 'duckbord',
    title: 'Tableros de DuckBord',
    summary: 'Tus tableros en el panel lateral, para ti y para los agentes, sin abrir DuckBord.',
    items: [
      {
        text: 'En la pestaña «DuckBord» del panel lateral, elige el tablero del proyecto. Se ve DuckBord entero, con los mismos tableros que su ventana: mueve tarjetas, ábrelas y edítalas ahí. Lo que cambian los agentes aparece al momento. DuckBord se conecta solo, sin ventana: al abrir la terminal, si ya lo usaste aquí, y al mostrar su pestaña. El panel vuelve a la pestaña y al tablero que dejaste.',
      },
      {
        text: '«Lista» deja solo las tarjetas, por columnas. Los tableros de la web se ven siempre así. Para ver más columnas del tablero, ensancha el panel desde su borde.',
      },
      {
        text: '«Ajustes» guarda los interruptores y «Abrir DuckBord en». Las cuentas de GitHub, Slack y Google se conectan en la ventana de DuckBord, no en el panel.',
      },
      {
        text: 'Con «Agentes y otras terminales» encendido, Claude Code, Codex, Gemini CLI, OpenCode y GitHub Copilot CLI usan tus tableros desde su próxima sesión, también fuera de Terminal_Duck. Viene encendido: la primera vez, la app lo enciende si nunca lo tocaste. El tablero enlazado al proyecto es el que usan si no nombras otro.',
      },
      {
        text: '«Trabajar», en una tarjeta de la lista, abre una terminal del proyecto con tu agente y esa tarjeta escritos. Se ejecuta cuando pulsas Enter. En el tablero, abre la tarjeta y pulsa «Abrir en Terminal_Duck»: hace lo mismo.',
      },
      {
        text: 'Los agentes conocen los comandos del tablero. Pídelos con tus palabras: «¿qué sigue?», «empieza la tarjeta 12», «anota el avance», «termina la tarjeta», «crea una tarjeta para…», «convierte este plan en tarjetas», «busca los TODO sin tarjeta», «pon el tablero al día» o «deja la tarjeta lista para otro agente». En Claude Code también están en su menú: escribe / y busca duckbord.',
      },
      {
        text: '«Mantener el tablero al día» es de cada proyecto y empieza apagado. Encendido, los agentes ponen en curso la tarjeta de su tarea y, al terminar, marcan sus subtareas, dejan un comentario y la pasan a revisión, sin que lo pidas. No crean tarjetas sin preguntarte.',
      },
      {
        text: '«Abrir DuckBord en» abre la app o su página en tu navegador, en el tablero del proyecto. Si un tablero está vinculado al repositorio de GitHub de la carpeta, el proyecto queda enlazado a él. Sin tablero, se abre la pantalla principal.',
      },
      {
        text: 'El comando «duckbord» funciona en cualquier terminal, sin IA: «duckbord board» muestra el tablero del proyecto y «duckbord add . Pendiente Revisar el login» crea una tarjeta. «duckbord help» los lista todos. Habla el idioma de la terminal.',
      },
      {
        text: 'Un agente no puede eliminar ni archivar un tablero: solo pedirlo. Antes se guarda una copia completa en la carpeta .duckbord del proyecto y otra en los datos de DuckBord, y DuckBord te pregunta. Lo que verán otras personas (GitHub, Slack, calendarios) también te lo pregunta.',
      },
      {
        text: 'Los cambios de un agente se deshacen con «duckbord undo» y el nombre del tablero, o pidiéndoselo.',
      },
    ],
  },
  {
    id: 'team',
    title: 'Terminales que trabajan juntas',
    summary:
      'Los agentes de IA de tus terminales pueden verse, leerse, hablar entre sí y abrir otra terminal para repartirse el trabajo, sea cual sea su conjunto o su agente.',
    items: [
      {
        text: 'Con «Agentes» encendido (en «Configuración › Extensiones», en «Para tus agentes»; viene encendido), Claude Code, Codex, Gemini CLI, OpenCode y GitHub Copilot CLI reciben las herramientas de Terminal_Duck (MCP) desde su próxima sesión.',
      },
      {
        text: 'terminals_list muestra todas las terminales: su nombre, proyecto, conjunto, carpeta, agente y si trabaja, pregunta o está libre.',
      },
      {
        text: 'terminal_send envía un mensaje al agente de otra terminal. Se escribe en su caja cuando está libre: no mientras trabaja, ni mientras te pregunta algo, ni mientras escribes tú en ella. Hasta entonces espera en su cola. Su respuesta vuelve igual.',
      },
      {
        text: 'terminal_read lee lo que muestra otra terminal, por ejemplo el registro de un servidor o el resultado de sus pruebas.',
      },
      {
        text: 'terminal_open abre una terminal nueva en el mismo conjunto y la misma carpeta, con un agente instalado y una tarea, que recibe en cuanto está listo.',
      },
      {
        text: 'Cada mensaje lleva un patito con una carta, que vuela de una pestaña a otra, o de una tarjeta a otra de la barra lateral. Mientras trabajan juntas, sus pestañas muestran dos patitos con el color del compañero y una línea une sus tarjetas.',
      },
      {
        text: 'Pulsa los dos patitos de una pestaña para detener los mensajes entre esas dos terminales; otra pulsación los deja pasar. Lo que esperaba entre ellas se descarta.',
      },
      {
        text: 'Solo un agente que corre en una terminal de esta app puede usarlas. Nunca se escribe en un shell sin agente. El texto va sin caracteres de control, con 4000 como mucho, y una terminal envía 20 mensajes por minuto como mucho, para cortar dos agentes que se responden sin fin.',
      },
      {
        text: 'Con menos movimiento pedido por el sistema, el patito no vuela: quedan las marcas. Funciona solo en Windows por ahora, como el navegador para agentes.',
      },
    ],
  },
  {
    id: 'extensions',
    title: 'Extensiones de terceros',
    summary:
      '«Extensiones», en «Configuración» de la barra lateral, reúne lo que añadiste de terceros a tus agentes y a la app, y las bibliotecas del proyecto, con lo que merece una mirada.',
    items: [
      {
        text: 'Arriba, «Para tus agentes» tiene el interruptor «Agentes»: el navegador del panel, el de segundo plano (BrowserSkynnet) y las demás terminales para Claude Code, Codex, Gemini CLI, OpenCode y GitHub Copilot CLI. Al cambiarlo, dice qué recibió cada agente y vuelve a leer sus servidores MCP. DuckBord tiene su interruptor en su pestaña del panel lateral.',
      },
      {
        text: 'Lista los servidores MCP, plugins, skills, comandos, hooks y extensiones de Claude Code, Codex, Gemini CLI, OpenCode y GitHub Copilot CLI; los agentes que añadiste al menú y los programas que la app encontró; y las bibliotecas del proyecto de la terminal en uso.',
      },
      {
        text: 'En rojo, los riesgos: una clave escrita en un archivo, un comando que descarga un script y lo ejecuta, una vulnerabilidad grave. En amarillo, lo que conviene revisar: paquetes sin versión fija, programas que faltan, comandos que se ejecutan solos.',
      },
      {
        text: '«Probar» arranca un servidor MCP como lo haría su agente, o se conecta a su dirección, le pide sus herramientas y lo detiene. Antes te dice qué va a ejecutar.',
      },
      {
        text: '«Buscar vulnerabilidades» envía a OSV.dev el nombre y la versión de cada paquete, nada más, y solo cuando lo pulsas.',
      },
      {
        text: 'Cada skill y cada comando que puedes llamar dice cómo: «Se usa con /deploy». El tema «Comandos de skills y MCP» los junta por agente.',
      },
      {
        text: '«Solo lo que pide atención» deja a la vista lo que tiene un riesgo o algo que revisar.',
      },
      {
        text: '«Mostrar archivo» abre la carpeta del archivo que lo declara. Solo lee y avisa: nunca cambia la configuración de un agente, y las claves no llegan a la ventana.',
      },
    ],
  },
  {
    id: 'commands',
    title: 'Comandos de skills y MCP',
    summary:
      'Lo que escribes en cada agente para usar tus skills, tus comandos y tus servidores MCP. Debajo, los comandos de cada agente y lo que hay en este equipo, leído de sus archivos.',
    items: [
      {
        text: 'En Claude Code, una skill o un comando se llama con / y su nombre. Los de un plugin llevan el plugin delante, y los de una subcarpeta, la carpeta.',
        command: '/plugin:skill',
      },
      {
        text: 'En Codex, una skill se llama con $ y su nombre, dentro de tu mensaje.',
        command: '$skill',
      },
      {
        text: 'Gemini CLI y OpenCode usan sus skills solos, cuando la tarea encaja. Sus comandos se escriben con / y su nombre.',
      },
      {
        text: 'Las herramientas de un servidor MCP las usa el agente solo, cuando las necesita. Salen aquí después de probar el servidor en «Extensiones».',
      },
      {
        text: '«Copiar» deja el comando en el portapapeles, listo para pegarlo en el agente. El buscador filtra por comando, nombre, descripción o plugin.',
      },
      {
        text: 'Se leen los de todos tus proyectos y los del proyecto de la terminal en uso. Solo se leen archivos: nada se ejecuta ni se conecta.',
      },
    ],
  },
  {
    id: 'autopilot',
    title: 'Piloto automático',
    summary:
      'Responde por ti a los agentes de IA cuando piden permiso, según tus reglas, escritas en un archivo .md.',
    items: [
      {
        text: 'Enciéndelo con el botón «Piloto automático» de la barra inferior de cada terminal. La primera vez eliges tu .md o creas uno de ejemplo. Encendido, su marca es un patito robótico, también en la pestaña.',
        shortcuts: ['autopilot'],
      },
      {
        text: 'Reglas en tres secciones: «Permitir», «Rechazar» y «Preguntar», una por línea, como «- editar: src/**/*.css» o «- comando: git push*». Un archivo en inglés («Allow», «- edit: …») funciona igual.',
      },
      {
        text: 'Una regla de «Rechazar» gana siempre; entre las demás, la más concreta. Al rechazar, el agente recibe el motivo.',
      },
      {
        text: 'Lo que ninguna regla cubre se te pregunta, y la terminal te propone la regla: solo se añade al .md si la marcas.',
      },
      {
        text: 'Siempre se te pregunta lo que está fuera de la carpeta del proyecto, las credenciales y los comandos destructivos, digan lo que digan las reglas.',
      },
      {
        text: '«Registro» muestra cada decisión: qué pidió el agente, qué regla se aplicó y cuándo.',
      },
      {
        text: 'Si planeas con Claude Code en un proyecto sin reglas, la terminal te ofrece prepararlas: apunta los permisos que respondas en su barra y, cuando el plan espera tu aprobación, añade los archivos y los comandos de construir o probar que nombra.',
      },
      {
        text: 'Después eliges: usar esas reglas, usar un .md tuyo o seguir sin piloto. El plan lo apruebas tú en el agente. «No volver a proponerlo» lo apaga (suggest_on_plan en [autopilot]).',
      },
    ],
  },
  {
    id: 'files',
    title: 'Archivos, imágenes y enlaces',
    summary: 'Una terminal solo recibe texto, así que un archivo entra como su ruta.',
    items: [
      {
        text: 'Pega archivos copiados en el explorador, o suéltalos sobre la ventana: entran como rutas, con las comillas de tu shell.',
        shortcuts: ['paste'],
      },
      {
        text: 'Una captura de pantalla (Windows+Shift+S) se guarda como «Screen Shot N.png»: un agente la recibe como imagen y un shell, como ruta.',
      },
      {
        text: 'Al pegar una imagen ves su miniatura real sobre la terminal durante 5 segundos; luego se va sola, o antes con su ×. Si pegas varias, se apilan como cartas: al pasar el ratón se abren y se quedan mientras lo tengas encima, y se cierran de una en una o todas con «Cerrar todas».',
      },
      {
        text: 'Un clic en una dirección web la abre en el navegador; en una ruta, la muestra en el explorador de archivos. Nunca se ejecuta un archivo.',
        keys: 'Clic',
      },
      {
        text: 'Se reconocen rutas completas, desde ~, relativas a tu carpeta (src/app.ts) y file://. Solo se subraya lo que existe en tu equipo. Los enlaces que marca Claude Code se abren aunque ocupen varias filas.',
      },
      {
        text: 'Al pasar el ratón sobre la ruta de una imagen (PNG, JPG, WebP o GIF), la imagen aparece junto al puntero.',
      },
      {
        text: 'Sirve cualquier archivo menos los vídeos. Cada ruta va con las comillas de tu shell; en WSL, C:\\carpeta se escribe /mnt/c/carpeta.',
      },
      {
        text: 'Las imágenes pegadas se guardan en tu equipo y se borran solas a los 7 días.',
      },
      {
        text: 'Lo pegado entra sin caracteres de control: un texto copiado de una web no puede ejecutar nada por su cuenta.',
      },
    ],
  },
  {
    id: 'place',
    title: 'Dónde estás y Cinema Duck',
    summary: 'La barra bajo cada terminal dice dónde estás y qué puedes hacer desde ahí.',
    items: [
      {
        text: 'Muestra la carpeta en la que está el shell (tu carpeta personal es ~) y su rama de Git. La rama se lee de los archivos del repositorio: no hace falta Git y no se ejecuta nada.',
      },
      { text: '«Explorador de archivos» abre esa carpeta.', shortcuts: ['open-folder'] },
      {
        text: 'Con Claude Code, las dos siguen la carpeta en la que trabaja ahora, también una subcarpeta. Con otros agentes, la carpeta donde arrancaron. En un proyecto, nunca tu carpeta de usuario.',
      },
      {
        text: '«Cinema Duck», con la pantalla de un cine como icono, está en pausa: será una app aparte. Su botón sale en gris y su atajo no hace nada. Mientras, ssh y el nombre del equipo, escritos en la terminal, abren una sesión en otro equipo.',
      },
      {
        text: '«Otro equipo…» pide el equipo a mano, como usuario@equipo. Para otro puerto u otras opciones, guárdalo en ~/.ssh/config o escribe el ssh tú.',
      },
      {
        text: 'En WSL, la barra muestra la carpeta de Linux, sin rama, y el explorador queda desactivado. Las carpetas de otro equipo (\\\\servidor\\carpeta) no se muestran.',
      },
      {
        text: 'La conexión siempre sale de tu equipo: la terminal no abre ningún puerto y nadie puede entrar a través de ella.',
      },
    ],
  },
  {
    id: 'tools',
    title: 'Herramientas del equipo',
    summary: 'Lo que la terminal comprueba en tu equipo, y cómo usar comandos de Linux.',
    items: [
      {
        text: 'Una barra recomienda las herramientas que faltan: las que pide el proyecto de la terminal en uso (package.json pide Node.js, Cargo.toml pide Rust) y las que necesitan los agentes. «Ver todas» muestra las 14 que conoce, por grupos. Las instala con un clic, en una pestaña donde ves el comando.',
      },
      {
        text: 'Al escribir un comando de una herramienta que falta (cargo, python, rg), la línea de ayuda ofrece instalarla.',
        shortcuts: ['apply-fix'],
      },
      {
        text: '«Ahora no» deja de proponer las recomendadas hasta que cierres la terminal; «No volver a mostrar» oculta la lista completa. Nada se instala sin un clic.',
      },
      {
        text: 'En Windows, con Git para Windows, comandos de Linux como grep, ls o cat funcionan también en PowerShell y cmd. Git Bash y WSL son las otras dos formas.',
      },
      {
        text: 'En PowerShell, ls, cat, rm, cp y mv son comandos propios y no aceptan las opciones de Linux: la línea de ayuda propone la forma de PowerShell.',
      },
      {
        text: 'En Linux, la terminal abre tu shell de inicio de sesión, y la ayuda al escribir funciona en bash, zsh y fish.',
      },
    ],
  },
  {
    id: 'look',
    title: 'Aspecto',
    summary: 'Colores, letra, cursor y fondo, a tu gusto.',
    items: [
      {
        text: '«Plantillas», en «Configuración» de la barra lateral, cambia colores, letra y patito con un clic, entre nueve. Solo sustituye [font], [cursor] y [theme], y antes copia tu archivo como config.backup.toml.',
        shortcuts: ['templates-menu'],
      },
      {
        text: 'Su atajo abre el archivo de configuración. Los cambios se aplican al guardar. Si tiene un error, la terminal lo muestra y mantiene la configuración anterior.',
        shortcuts: ['open-config'],
      },
      {
        text: 'En el archivo: [theme] con preset, background y accent; [theme.ansi] con los 16 colores; [cursor] con style y blink; [font] con family y size; [background] con image y dim.',
      },
      {
        text: 'Texto más grande, más pequeño o normal.',
        shortcuts: ['zoom-in', 'zoom-out', 'zoom-reset'],
      },
      {
        text: 'Toda la app escribe con la misma letra: barras, pestañas, paneles, menús, ayuda, novedades y ventanas. Es la letra del aspecto, la misma de la terminal: de fábrica, la pixelada Unifont. Al cambiar de plantilla, cambia en toda la app. La barra lateral escribe algo más pequeño, para que quepan más filas.',
      },
      {
        text: 'Los iconos se dibujan punto a punto, como el patito, en el color del texto que los rodea y algo más pequeños que su letra. Cada punto ocupa píxeles enteros de tu pantalla, a cualquier escala de Windows, para que se vean nítidos.',
      },
      { text: 'Pantalla completa.', shortcuts: ['fullscreen'] },
      {
        text: 'Cualquier atajo se cambia: en la lista de atajos, «Cambiar» y pulsa la combinación nueva. Se guarda en la sección [shortcuts] del archivo de configuración.',
        shortcuts: ['help'],
      },
    ],
  },
  {
    id: 'storage',
    title: 'Dónde guarda sus archivos',
    summary:
      'Tres carpetas, cada una con su trabajo. Para abrir una, pega su ruta en la barra del explorador de archivos.',
    items: [
      {
        text: 'Configuración: config.toml, su copia y tus proyectos. En Windows, %APPDATA%\\terminal; en Linux, ~/.config/terminal.',
      },
      {
        text: 'Datos: los comandos recordados, las imágenes pegadas, la última sesión y el registro de la app (logs). En Windows, %LOCALAPPDATA%\\terminal\\data; en Linux, ~/.local/share/terminal/data.',
      },
      {
        text: 'Programa: la aplicación, el desinstalador, y LEEME.txt y README.txt (el mismo en inglés), que explican archivo por archivo qué es cada cosa, cómo comprobar un instalador y cómo desinstalar.',
      },
      {
        text: 'Borrar la carpeta de datos no rompe nada: solo se pierden los comandos recordados, las imágenes pegadas, la última sesión y el registro. Borrar la de configuración devuelve el aspecto de fábrica.',
      },
      { text: 'Desinstalar no toca ni la configuración ni los datos.' },
    ],
  },
  {
    id: 'updates',
    title: 'Actualizaciones',
    summary: 'La terminal se actualiza sola desde los releases de GitHub.',
    items: [
      {
        text: 'Busca versiones nuevas al abrirse y cada 6 horas, y solo acepta las que llevan la firma de Terminal_Duck.',
      },
      {
        text: 'En cuanto hay una, aparece arriba a la derecha un icono con un punto azul. La versión se descarga sola, y el icono dice cómo va.',
      },
      {
        text: '«Actualizaciones», en «Configuración» de la barra lateral, muestra la versión instalada y si hay una nueva. «Buscar ahora» lo comprueba al momento.',
      },
      {
        text: 'Cuando está lista, puedes instalarla ya: «Instalar ahora» cierra las terminales y vuelve a abrir la app con tus proyectos. Si no, se instala sola al cerrar la terminal.',
      },
      {
        text: 'El mismo icono avisa de las versiones nuevas de BrowserSkynnet, el navegador que tus agentes usan en segundo plano, si lo tienes instalado. «Actualizar BrowserSkynnet» lo cambia sin cerrar terminales ni detener agentes. Nunca se instala sin que lo pulses.',
      },
      { text: 'Tu configuración, tus proyectos y tu historial no se tocan.' },
      {
        text: 'La primera vez que abres una versión nueva, la ventana «Novedades» explica cada añadido, cambio y corrección, y lo que debes saber si vienes de la anterior. Viene dentro de la app: no necesita internet.',
      },
      {
        text: '«Novedades», en el pie de esta ayuda, la vuelve a abrir con todas las versiones.',
      },
      {
        text: 'Solo cuenta el release marcado como «Latest»: un borrador o un pre-release no le llega a nadie.',
      },
      {
        text: 'Apaga «Buscar automáticamente», en «Actualizaciones», y la terminal solo se conecta a GitHub cuando pulsas «Buscar ahora». Es check = false en [updates].',
      },
    ],
  },
  {
    id: 'log',
    title: 'Registro y fallos',
    summary:
      'La terminal anota lo que le pasa para comprobar que funciona bien, y guarda un historial de sus fallos. Todo queda en tu equipo; si algo falla, puedes reportarlo desde aquí.',
    items: [
      {
        text: 'Anota los cierres inesperados, los errores de la ventana, los shells que no abren o que se cierran solos nada más abrirse, y lo que va lento: el arranque, abrir un shell y las operaciones de más de un segundo.',
      },
      {
        text: 'Cada fallo sale una vez, con cuántas veces ha pasado, desde qué versión y cuándo fue la última. Un punto rojo en ? avisa de los fallos nuevos; los avisos (algo lento) no lo encienden.',
      },
      {
        text: 'Nunca anota los comandos que escribes, lo que muestran las terminales, el portapapeles, tus variables ni el contenido de tus archivos. Las claves y tu nombre de usuario en las rutas se tapan antes de escribir.',
      },
      {
        text: '«Comprobar ahora» revisa la configuración, las carpetas, los shells, las marcas del prompt, WebView2, el historial, la última sesión y las actualizaciones.',
      },
      {
        text: '«Ver informe» enseña exactamente lo que se compartiría. «Reportar» o «Preparar issue en GitHub» lo copian y abren un issue nuevo con un resumen: lo pegas, lo revisas y lo envías tú. La app no envía nada por su cuenta.',
      },
      {
        text: 'El registro está en la carpeta de datos, en logs: terminal-duck.log, que guarda unos 4 MB como mucho, y faults.json, el historial (200 fallos o 90 días).',
      },
      {
        text: 'Con level en [log] eliges lo mínimo que se anota: "info" (todo), "warn" o "error". El historial de fallos se guarda siempre.',
      },
    ],
  },
  {
    id: 'scope',
    title: 'Alcance y límites',
    summary: 'Lo que la terminal hace por ti, y lo que no hace.',
    items: [
      {
        text: 'Ejecuta lo que tú escribes, nada más. Pegar no ejecuta, y cada instalación se ve en su pestaña.',
      },
      {
        text: 'La ayuda sale de una lista de comandos que lleva dentro: no usa internet ni IA, y lo que escribes no sale de tu equipo.',
      },
      {
        text: 'Solo se conecta a internet para buscar actualizaciones, que se puede apagar, para mostrar las páginas que se abren en el navegador del panel y, cuando lo pides en «Extensiones», para buscar vulnerabilidades o probar un servidor MCP que vive en una dirección.',
      },
      {
        text: 'El registro de fallos no sale de tu equipo si no lo compartes tú: reportar abre GitHub con el informe en tu portapapeles, y lo envías tú.',
      },
      {
        text: 'No es un editor ni un entorno de desarrollo: trabaja con los shells y los programas que ya tienes.',
      },
      {
        text: 'Lo que hace un agente de IA depende de él y de los permisos que le des, no de la terminal.',
      },
      { text: 'En WSL, la ayuda no sabe qué programas hay dentro de Linux.' },
      {
        text: 'El piloto automático responde por ahora a Claude Code. Con otros agentes, la terminal te avisa y respondes tú en el agente.',
      },
      {
        text: 'El instalador de Windows aún no lleva firma de Authenticode: Windows avisa la primera vez que lo descargas. Las actualizaciones sí van firmadas.',
      },
      {
        text: 'El filtro del historial reduce el riesgo, no lo elimina: un secreto escrito de otra forma sí se guardaría.',
      },
    ],
  },
];
