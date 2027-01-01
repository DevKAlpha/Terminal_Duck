/**
 * What each version brings, as the «Novedades» window tells it the first
 * time the user opens that version. Plain data, the newest version first:
 * every version that reaches `main` adds its entry here, and a test checks
 * that the version of the app has one. `releaseNotes.en.ts` has the same in
 * English, and `releaseBody` turns both into the text of the GitHub release.
 */

import { tr, type Lang } from '../i18n';
import { RELEASES_EN } from './releaseNotes.en';
import type { ShortcutId } from './shortcuts';
import { displayVersion } from './update';

/** What kind of change: something new, something that works differently, or a fix. */
export type ChangeKind = 'added' | 'changed' | 'fixed';

export interface Change {
  kind: ChangeKind;
  title: string;
  /** What it does, how to use it and what to know: a few sentences. */
  text: string;
  /** The shortcuts that do it: the window shows their keys as the user set them. */
  shortcuts?: ShortcutId[];
  /** Keys of the terminal's own or a place in the app, as written on screen. */
  keys?: string;
  /** Lines of `config.toml` that change it. */
  config?: string;
  /** The topic of the guide (`?`) that tells more. */
  topic?: string;
}

export interface ReleaseSection {
  title: string;
  changes: Change[];
}

export interface Release {
  /** As the app numbers it (`0.3.0`); shown as people say it (0.3A). */
  version: string;
  /** In a sentence or two: what the version is about. */
  summary: string;
  /** What someone coming from the version before should know first. */
  upgrade: string[];
  sections: ReleaseSection[];
}

/** What each version brings, in the language of the window. */
export const releases = (): Release[] => tr(RELEASES, RELEASES_EN);

export const RELEASES: Release[] = [
  {
    version: '0.3.0',
    summary:
      'La 0.3A convierte Terminal_Duck en un buen sitio para trabajar con agentes de IA: te avisa cuando uno te pregunta algo o termina, puede responder por ti según tus reglas, ordena el trabajo en proyectos y conjuntos que vuelven tal como los dejaste, y añade un panel con el código que escribe el agente y un navegador que él mismo puede usar. Aquí está cada cambio, explicado.',
    upgrade: [
      'Tu configuración, tus proyectos y tu historial de comandos se conservan.',
      'La primera vez que abras la 0.3A, la terminal te pregunta el idioma: español o inglés. «Idioma», en «Configuración» de la barra lateral, lo cambia cuando quieras.',
      'La 0.2A escribió select_with = "ctrl" en tu config.toml, así que sigues seleccionando el comando con Ctrl y las flechas. Para seleccionar como en un chat, con Shift, cambia esa línea a select_with = "shift" (en [input]).',
      'El menú «Carpetas» (Ctrl+Shift+F) ya no existe. Las rutas de las carpetas de la app están en la ayuda (?), en «Dónde guarda sus archivos».',
      '«Control remoto» se llama ahora Cinema Duck: es el mismo menú de SSH, con la pantalla de un cine como icono.',
      'F2 cambia ahora el nombre de la terminal y ya no llega al shell. PowerShell 7 lo usa para cambiar la vista de sus predicciones: si lo usas, elige otra tecla en la lista de atajos (F1).',
    ],
    sections: [
      {
        title: 'Avisos de los agentes de IA',
        changes: [
          {
            kind: 'added',
            title: 'Un patito de hule te avisa cuando un agente te pregunta algo',
            text: 'Un agente se queda parado hasta que respondes cuando pide permiso (editar un archivo, ejecutar un comando), cuando su plan espera tu aprobación y cuando te hace una pregunta con opciones. Ahora suena un patito de hule: tres graznidos cortos, una vez por pregunta, que se oyen aunque tengas música. No suena si estás mirando esa terminal. Claude Code se reconoce en los tres casos; Codex, Gemini CLI, OpenCode y GitHub Copilot CLI, por sus peticiones de permiso.',
            config: '[notifications]\nsound = true\nvolume = 0.5',
            topic: 'agents',
          },
          {
            kind: 'added',
            title: 'Un número amarillo en la pestaña, el proyecto y la barra de tareas',
            text: 'El agente que espera tu respuesta muestra un número amarillo en su pestaña, en su proyecto de la barra lateral y en el título de la ventana. En Windows, sobre el icono de la barra de tareas sale una bola amarilla con el número, y el botón se ilumina si la ventana no es la que usas. El número se va al responder, al entrar en la pestaña del agente o con un clic o una tecla en ella.',
            config: '[notifications]\nbadge = true',
            topic: 'agents',
          },
          {
            kind: 'added',
            title: 'Un aviso del sistema con lo que pide el agente',
            text: 'Si la ventana está tapada, minimizada o en otra pantalla, el sistema muestra un aviso con la petición: «Claude Code espera tu permiso: editar styles/site.css», «Claude Code espera que apruebes su plan» o la pregunta que hace. Si los avisos de Windows están apagados no se ve, y todo lo demás sigue igual.',
            config: '[notifications]\nsystem = true',
            topic: 'agents',
          },
          {
            kind: 'added',
            title: '«:D» cuando un agente termina su trabajo',
            text: 'Si un agente trabajó al menos 2 segundos y queda esperando tu siguiente mensaje, la terminal avisa con el mismo patito, pero muestra «:D» en lugar del número: así sabes que ya acabó y no pide nada. Espera 1,5 s por si el agente solo estaba entre dos pasos, y una pregunta siempre va antes que la «:D». Con la ventana tapada, el sistema avisa: «Claude Code terminó».',
            config: '[notifications]\ndone = true',
            topic: 'agents',
          },
          {
            kind: 'added',
            title: '«:(» y un patito bajo la tormenta cuando algo falla',
            text: 'Si un comando que tardó más de un segundo acaba con un código de error (npm run build, cargo test…) o el trabajo de un agente acaba en un error de la API, la terminal avisa con el mismo patito y muestra una «:(» roja en lugar del número. El patito de la pestaña se queda bajo una nube de tormenta que le llueve encima, mojado y con el ojo rojo, hasta que miras esa terminal. Un comando que paras con Ctrl+C no cuenta. PowerShell, bash, zsh y fish dicen cómo acabó cada comando; cmd no puede.',
            config: '[notifications]\nfailed = true',
            topic: 'agents',
          },
          {
            kind: 'fixed',
            title: 'El patito vuelve a trabajar con Claude Code 2.1.358',
            text: 'Claude Code dejó de mostrar «esc to interrupt» mientras trabaja, y su pestaña se quedaba sin patito y sin «:D» al acabar. Ahora la terminal lo reconoce por su línea de trabajo, la del verbo acabado en «…» y el tiempo: «✻ Fiddle-faddling… (54m 15s)».',
            topic: 'working',
          },
          {
            kind: 'added',
            title: 'Avisa igual con la ventana en segundo plano y toda la sesión',
            text: 'La terminal le pide a WebView2 que no frene sus relojes cuando la ventana está tapada o minimizada, y pregunta a Windows si la ventana es la que usas. Cada graznido abre su propio audio y lo cierra al acabar, para que no se quede mudo si cambias de altavoz. Así avisa igual en la primera hora que en la décima.',
          },
        ],
      },
      {
        title: 'Piloto automático',
        changes: [
          {
            kind: 'added',
            title: 'Responde por ti a los permisos, según tus reglas',
            text: 'Se enciende en cada terminal con su botón de la barra inferior. La primera vez eliges un archivo .md o creas uno de ejemplo, con tres secciones: «Permitir», «Rechazar» y «Preguntar». Una regla de «Rechazar» gana siempre; lo que tus reglas no cubren se te pregunta en un panel, que te propone la regla. Lo que está fuera de la carpeta del proyecto, las credenciales y los comandos destructivos (rm -rf, git push --force…) se te preguntan siempre. «Registro» muestra cada decisión. Por ahora responde a Claude Code.',
            shortcuts: ['autopilot'],
            topic: 'autopilot',
          },
          {
            kind: 'added',
            title: 'Del plan al piloto',
            text: 'Si planeas con Claude Code (su modo plan, Shift+Tab) en un proyecto sin reglas, la terminal te ofrece prepararlas mientras planeas. Los permisos que respondas se apuntan como reglas, y cuando el plan espera tu aprobación se añaden los archivos del proyecto que nombra y sus comandos de construir o probar. Luego eliges: «Usar estas reglas», «Usar un archivo mío…» o «Sin piloto». El plan lo apruebas tú: el piloto nunca lo responde.',
            config: '[autopilot]\nsuggest_on_plan = true',
            topic: 'autopilot',
          },
          {
            kind: 'added',
            title: 'Un patito robot mientras el piloto está encendido',
            text: 'Con antena y luz roja, visor que brilla y cuerpo de metal. Sale en la pestaña de la terminal, en su botón de la barra inferior y en la barra del piloto. Apagado, el botón muestra un avión de papel.',
            topic: 'autopilot',
          },
        ],
      },
      {
        title: 'El patito de cada terminal',
        changes: [
          {
            kind: 'added',
            title: 'Un patito pequeño dice qué hace cada terminal',
            text: 'En cada pestaña y en cada fila de la barra lateral, aunque no la estés mirando. Nada mientras la terminal trabaja; mira un «?» amarillo, que parpadea, mientras un agente espera tu respuesta; celebra con destellos cuando un agente acaba y aún no lo has visto; se aburre cuando su shell no tiene nada que hacer, y duerme, con una «z», cuando lleva mucho sin pasar nada. Con un agente, nada mientras piensa o usa sus herramientas. Un grupo plegado muestra un solo patito: el más urgente.',
            topic: 'working',
          },
          {
            kind: 'added',
            title: 'Un patito que busca la conexión y otro que se aburre',
            text: 'Sin internet, el patito mira a su alrededor mientras las barras de señal intentan llenarse y se apagan, en las terminales con agente y en las que no hacen nada. Lo dice Windows, por la comprobación que ya hace: la app no envía nada para saberlo. Una terminal en su prompt, sin agente, se aburre a los 10 segundos sin teclas ni salida: entorna el ojo, suelta unos «...» y bosteza; a los 5 minutos se duerme.',
            topic: 'working',
          },
          {
            kind: 'added',
            title: 'El patito trabaja de ingeniero mientras algo se instala',
            text: 'Con casco de obra naranja y una llave inglesa que saca chispas, en la barra inferior y en la pestaña. Sale con los gestores de paquetes cuando instalan o actualizan (winget install, npm install, pip install, cargo install, apt-get install, brew install…), con un script de instalación pasado a un shell y en las pestañas que abre «Instalar».',
            topic: 'working',
          },
        ],
      },
      {
        title: 'Proyectos, conjuntos y sesión',
        changes: [
          {
            kind: 'added',
            title: 'La app vuelve como la cerraste',
            text: 'Las mismas pestañas, en el mismo orden y en sus grupos, con la misma pestaña a la vista y la misma vista dividida. Cada terminal arranca en su carpeta y muestra, atenuado, el texto que tenía (hasta 5000 líneas). Lo que se ejecutaba no se ejecuta solo: queda escrito en el prompt y Enter lo vuelve a lanzar. Cada terminal arranca al entrar en su pestaña, y la sesión se guarda cada 30 segundos y al cerrar. Ese texto puede llevar secretos: se guarda solo en este equipo y se borra al cerrar la terminal con su ×.',
            config: '[session]\nrestore_screen = true',
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'Cada agente vuelve a su conversación',
            text: 'Al entrar en su pestaña, Claude Code retoma su misma conversación (claude --resume), Codex la última de su carpeta (codex resume --last), Gemini CLI la última (gemini --resume latest), OpenCode continúa (opencode --continue) y GitHub Copilot CLI abre su lista para elegir. Dos Claude Code del mismo proyecto vuelven cada uno a la suya; si no se sabe cuál es cuál, se abre la lista del agente en lugar de adivinar.',
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'Conjuntos: varias terminales de un proyecto, juntas',
            text: 'Por ejemplo, un agente y el servidor que prueba. Ctrl+clic elige terminales en la barra lateral o en las pestañas, y Mayús+clic elige un tramo; con dos o más, «Crear conjunto». Las terminales siguen corriendo: no se reinician. El + del conjunto abre otra terminal en él, cada terminal se puede llevar a otro conjunto, y la × lo quita sin cerrar nada. Los conjuntos cuelgan de su proyecto y vuelven al abrir la app.',
            shortcuts: ['next-project', 'previous-project'],
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'Un conjunto nuevo con un clic, con el nombre que quieras',
            text: 'Un proyecto puede tener tantos conjuntos como quieras. El botón de conjunto nuevo, en la fila del proyecto, crea uno al momento con una terminal y te deja escribir su nombre. Doble clic o F2 en la fila de un conjunto le cambia el nombre.',
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'Un conjunto nuevo, listo para sus agentes',
            text: 'Al crear un conjunto, «Agentes» se enciende si estaba apagado: sus agentes tienen el navegador y las demás terminales desde su próxima sesión, y lo mismo «Agentes y otras terminales» de DuckBord, para tus tableros. Un aviso dice qué agente recibió qué. agent_tools = false, en [sets], lo evita.',
            config: 'agent_tools = false',
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'Cada terminal arranca ya en su carpeta',
            text: 'Las de General, en la carpeta de inicio, que eliges en la barra lateral («Carpeta de inicio») o con start_folder. Las de un proyecto, en su carpeta o en otra que elijas para él con el botón de carpeta de su fila. Una terminal de un proyecto nunca arranca en tu carpeta de usuario: si la carpeta del proyecto ya no existe, lo dice.',
            config: "start_folder = 'C:\\proyectos'",
            topic: 'projects',
          },
          {
            kind: 'changed',
            title: 'Al cerrar, solo pregunta si hace falta',
            text: 'La sesión guarda la carpeta de cada terminal, así que la app se cierra sin preguntar. Solo si la sesión no se puede escribir, y alguna terminal está en otra carpeta que donde arrancaría, pregunta «¿Guardar las rutas para la próxima vez?».',
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'Conjuntos también en General',
            text: 'Las terminales que no son de un proyecto también se juntan en conjuntos: elígelas con Ctrl+clic y pulsa «Crear conjunto», o usa el botón de conjunto nuevo de la fila de General. Su nombre se guarda, y sus terminales vuelven a él al abrir la app.',
            topic: 'projects',
          },
          {
            kind: 'added',
            title: 'Tarjetas en la barra lateral y listas que se desplazan',
            text: 'Cada terminal es una tarjeta, y las de un conjunto forman una sola, dividida en partes con el color de su agente. Con muchas terminales o proyectos, la barra lateral y la de pestañas se desplazan con la rueda o con una barra fina que no quita sitio; el borde por el que quedan más se desvanece y la terminal abierta queda siempre a la vista.',
            topic: 'projects',
          },
        ],
      },
      {
        title: 'Pestañas',
        changes: [
          {
            kind: 'added',
            title: 'Las pestañas se llaman por lo que hacen',
            text: 'Con un agente, la tarea que el propio agente da a la terminal (Claude Code la resume en pocas palabras: «Arreglar el login»); con un comando en marcha, el comando («npm run dev»); en el prompt, el nombre del shell. La plantilla title de [tabs] elige cómo se escribe, con los huecos {tarea}, {agente}, {comando} y {shell}. Con "{shell}", se llaman como antes.',
            config: '[tabs]\ntitle = "{agente}: {tarea}"',
            topic: 'window',
          },
          {
            kind: 'added',
            title: 'Ponle a cada terminal el nombre que quieras',
            text: 'F2 cambia el de la terminal en uso; también un doble clic en su pestaña o en su fila, o el lápiz de la fila. Enter lo guarda, Esc lo deja como estaba, y un nombre vacío vuelve al automático. El nombre que eliges manda: ya no cambia con lo que hace, y se guarda con su proyecto.',
            shortcuts: ['rename-tab'],
            topic: 'window',
          },
          {
            kind: 'added',
            title: 'La carpeta de cada terminal, en su pestaña',
            text: 'Tras el nombre: «PowerShell · ui/src». Dentro de su proyecto se escribe desde el proyecto; con un agente, es la carpeta del agente. Cambia con cada cd, y si no cabe se corta por el principio.',
            config: '[tabs]\nshow_folder = true',
            topic: 'window',
          },
          {
            kind: 'added',
            title: 'El color del agente abierto',
            text: 'Mientras un agente está abierto, su pestaña y su fila llevan su color en un tono suave: Claude Code terracota, Codex verde, Gemini CLI azul, OpenCode cian y GitHub Copilot CLI morado. Sale al abrirlo y se va al salir de él.',
            topic: 'window',
          },
          {
            kind: 'changed',
            title: '4 pestañas a la vista en un portátil, 5 en un escritorio',
            text: 'La barra de pestañas muestra a la vez 4 en una pantalla de portátil y 5 en una de escritorio, de 1600 px o más. Con más, esas llenan la fila con buen ancho y las demás se alcanzan desplazándola; la pestaña en uso queda siempre a la vista.',
            topic: 'projects',
          },
          {
            kind: 'changed',
            title: 'Sin el botón de la vista dividida',
            text: 'La barra de pestañas ya no tiene el botón de la vista dividida, y su espacio es para las pestañas. La vista dividida sigue con Ctrl+Shift+D.',
            topic: 'window',
          },
          {
            kind: 'changed',
            title: 'Cinema Duck, en pausa',
            text: 'Cinema Duck será una app aparte. Mientras, su botón sale en gris, con su nombre completo, su atajo no hace nada y la app no lee tu configuración de SSH.',
            topic: 'place',
          },
          {
            kind: 'changed',
            title: '«Carpeta de inicio», más clara',
            text: '«Ruta por defecto» se llama ahora «Carpeta de inicio» y muestra la carpeta elegida (~ es tu carpeta de usuario). Su menú dice qué elige: dónde abren las terminales nuevas de General y, aparte, si la app pregunta al cerrar si guardar la carpeta donde quedó cada terminal.',
            topic: 'projects',
          },
          {
            kind: 'changed',
            title: 'Sin «Personalizar»',
            text: '«Configuración», en la barra lateral, ya no tiene «Personalizar». El archivo de configuración se abre con su atajo.',
            shortcuts: ['open-config'],
            topic: 'look',
          },
          {
            kind: 'added',
            title: 'Arrastra las pestañas para ordenarlas',
            text: 'Arrastra una pestaña, o una terminal en la barra lateral, para cambiarla de sitio dentro de su proyecto, su conjunto o General. Una raya marca dónde cae, Escape la deja donde estaba, y las dos barras muestran el mismo orden, que vuelve al abrir la app. Con el teclado, Ctrl+Shift+RePág y Ctrl+Shift+AvPág mueven la terminal en uso.',
            shortcuts: ['move-tab-left', 'move-tab-right'],
            topic: 'projects',
          },
          {
            kind: 'changed',
            title: 'Con muchas pestañas, nada se monta',
            text: 'El patito, el piloto, los avisos y las marcas de trabajo en equipo nunca se encogen: el nombre y la carpeta se recortan antes, y si no caben, la fila se desplaza. Con muchas pestañas, la carpeta se ve solo en la pestaña en uso y queda una marca de compañero por pestaña; con muchísimas, la × de las demás aparece al pasar el ratón.',
            topic: 'projects',
          },
        ],
      },
      {
        title: 'Escribir comandos',
        changes: [
          {
            kind: 'changed',
            title: 'Selecciona el comando como en un chat',
            text: 'Mantén Shift y muévete con las flechas (con Ctrl+Shift, por palabras), o arrastra con el ratón. Supr o Retroceso borran lo seleccionado, y escribir encima lo reemplaza. De fábrica se selecciona ahora con Shift, y Ctrl+flecha vuelve a saltar por palabras. Si vienes de la 0.2A, tu archivo sigue con "ctrl" hasta que lo cambies.',
            config: '[input]\nselect_with = "shift"',
            topic: 'typing',
          },
          {
            kind: 'added',
            title: 'Selecciona y borra en el mensaje a Claude Code',
            text: 'En el mensaje que escribes a Claude Code se selecciona igual: Shift y las flechas, o el ratón. Claude Code no tiene una selección que se pueda borrar, así que la terminal lleva su cursor, cuenta los caracteres y borra exactamente esos; si el cursor no va adonde debe, no borra nada.',
            topic: 'typing',
          },
          {
            kind: 'added',
            title: 'Ofrece instalar la herramienta del comando que escribes',
            text: 'Al escribir un comando de una herramienta que falta (cargo, python, rg…), la línea de ayuda lo dice y ofrece instalarla. Nada se instala sin tu clic, y la instalación se ve en su pestaña.',
            shortcuts: ['apply-fix'],
            topic: 'typing',
          },
        ],
      },
      {
        title: 'Agentes y Claude Code',
        changes: [
          {
            kind: 'changed',
            title: 'Claude Code abre su vista clásica',
            text: 'Así la conversación queda en el historial de la terminal: la barra la recorre, y la selección, los enlaces y los avisos funcionan sobre ella. Su vista de pantalla completa, la que Claude Code elige por defecto, no deja historial. Se pierde lo que da esa otra vista: pintar sin parpadeo y el ratón dentro de Claude Code. Si eliges la vista con CLAUDE_CODE_NO_FLICKER en tu entorno, manda la tuya.',
            config: '[claude_code]\nclassic_view = true',
            topic: 'agents',
          },
          {
            kind: 'added',
            title: 'Sin hueco bajo la caja de un agente',
            text: 'Cuando lo de debajo de la caja se acorta (se cierra el menú de /, respondes una pregunta, se va la lista de tareas), la caja sigue abajo en lugar de dejar un hueco negro. La salida nueva lleva la vista al final, y si subes con la rueda, la vista no se mueve hasta que vuelves abajo.',
            topic: 'agents',
          },
          {
            kind: 'added',
            title: 'Lo que Claude Code pliega se abre con un clic',
            text: '«… +70 lines» o «(ctrl+o to expand)» muestran todo lo plegado; «↑ 66 more lines», bajo un cambio que pide permiso, muestra el resto del cambio. Desde el teclado, el mismo atajo hace las dos cosas. Lo que ves es lo de Claude, entero: la terminal solo pulsa sus teclas por ti.',
            shortcuts: ['show-folded'],
            topic: 'agents',
          },
          {
            kind: 'added',
            title: 'Una barra de desplazamiento propia sobre el historial',
            text: 'La misma de las listas: está siempre que la terminal tiene historial, tenue, y se marca al pasar el ratón y mientras lees. Arrastrarla recorre el historial, y un clic encima o debajo pasa una pantalla. Un programa a pantalla completa no tiene historial: ahí no sale.',
            topic: 'window',
          },
        ],
      },
      {
        title: 'Panel lateral: código, navegador y DuckBord',
        changes: [
          {
            kind: 'changed',
            title: 'El código, como en un editor',
            text: 'La pestaña «Código» del panel pasa a un gris oscuro de editor, hecho con los colores del aspecto, y el código vuelve a su letra monoespaciada (Consolas en Windows). Cada archivo lleva los colores de su lenguaje, con la paleta del aspecto; los números de línea se quedan quietos al desplazarte a un lado, y una barra junto a ellos marca lo que cambió. Arriba: el lenguaje y las líneas, «Ir al cambio», «Ajustar» las líneas largas y «Copiar» el archivo.',
            topic: 'panel',
          },
          {
            kind: 'added',
            title: 'El código que escribe el agente, a la vista',
            text: 'Un panel a la derecha de las terminales muestra los archivos que cambian en la carpeta de la terminal en uso, el último arriba, con sus líneas numeradas y las que cambiaron resaltadas. Se salta .git, node_modules y las carpetas de compilación, y no muestra archivos de más de 512 KB ni los que no son texto. Su borde se arrastra.',
            shortcuts: ['toggle-side-panel'],
            topic: 'panel',
          },
          {
            kind: 'added',
            title: 'Un navegador dentro de la app',
            text: 'En la pestaña «Navegador» del panel, el + abre una pestaña: escribe una dirección o lo que quieras buscar. Usa el motor de Edge con un perfil aparte, sin tus cuentas, cookies ni contraseñas, que se vacía al cerrar la app. Solo abre páginas http y https y no descarga archivos. Por ahora, solo en Windows.',
            topic: 'panel',
          },
          {
            kind: 'added',
            title: 'El navegador, como herramienta de tus agentes',
            text: 'Con «Agentes», en «Configuración › Extensiones» de la barra lateral, la terminal añade el navegador como servidor MCP (terminal-duck-browser) a Claude Code, Gemini CLI, OpenCode y GitHub Copilot CLI, si están instalados. Cuando un agente abre una página, ves su pestaña con su color, qué hace y su puntero moviéndose hasta cada clic. «Detener» le quita la pestaña. Al apagarlo, se quita de cada agente.',
            topic: 'panel',
          },
          {
            kind: 'added',
            title: 'Terminales que trabajan juntas',
            text: 'Con «Agentes» encendido, los cinco agentes, Codex incluido, reciben el servidor MCP terminal-duck: ven las demás terminales (terminals_list), leen lo que muestran (terminal_read), envían mensajes a sus agentes (terminal_send) y abren otra terminal con una tarea (terminal_open), sea cual sea su conjunto o su agente. Un mensaje se escribe en la caja del otro agente cuando está libre y nadie escribe en ella. Un patito con una carta vuela de una pestaña a otra, y mientras trabajan juntas, sus pestañas lo muestran; pulsar esa marca detiene sus mensajes.',
            topic: 'team',
          },
          {
            kind: 'added',
            title: 'Extensiones: lo que instalaste de terceros, revisado',
            text: '«Extensiones», en «Configuración» de la barra lateral, reúne los servidores MCP, plugins, skills, comandos y hooks de tus agentes, lo que añadiste a la app y las bibliotecas del proyecto, con lo que merece una mirada: claves escritas en archivos, paquetes sin versión fija, comandos que se ejecutan solos. «Probar» arranca un servidor MCP y le pide sus herramientas, solo si lo confirmas; «Buscar vulnerabilidades» pregunta a OSV.dev, solo al pulsar. Nunca cambia la configuración de un agente.',
            topic: 'extensions',
          },
          {
            kind: 'added',
            title: 'DuckBord en el panel, para ti y para tus agentes',
            text: 'La pestaña «DuckBord» del panel muestra tus tableros de DuckBord, los de la app y los de la web, enlazados a cada proyecto. Se conectan solos al abrir la terminal, y el panel vuelve al tablero que dejaste. Con «Agentes y otras terminales», tus agentes los leen y los cambian por MCP, y el comando duckbord funciona en cualquier terminal. El instalador trae el programa duckbord junto a Terminal_Duck.',
            topic: 'duckbord',
          },
          {
            kind: 'added',
            title: 'Un navegador en segundo plano para los agentes',
            text: 'Con BrowserSkynnet instalado (un programa aparte), «Agentes» también da a los cinco agentes un navegador sin ventana: trabajan en él sin mover tu ratón. En «Navegador», la página «Segundo plano» muestra lo que hace cada uno, en vivo, y puedes detenerlo.',
            topic: 'panel',
          },
          {
            kind: 'added',
            title: 'Las herramientas de los agentes, encendidas desde el inicio',
            text: 'La primera vez que abres la app, enciende «Agentes» (el navegador, las demás terminales y BrowserSkynnet) y «Agentes y otras terminales» de DuckBord, salvo los que ya tocaste. Un aviso dice qué agente recibió qué. Si apagas uno, no vuelve a encenderse.',
            topic: 'panel',
          },
          {
            kind: 'changed',
            title: 'Tres pestañas en el panel',
            text: 'El panel tiene ahora «Código», «Navegador» y «DuckBord». Las pestañas del navegador y su + están en una fila dentro de «Navegador», junto a «Segundo plano». Extensiones pasó a «Configuración», en la barra lateral, con el interruptor «Agentes» arriba, en «Para tus agentes».',
            topic: 'panel',
          },
        ],
      },
      {
        title: 'Herramientas y Cinema Duck',
        changes: [
          {
            kind: 'changed',
            title: 'La terminal conoce 14 herramientas',
            text: 'Antes, solo Node.js y Docker. Ahora: Git, Node.js, Python, Docker y GitHub CLI; Rust, Go, Java (JDK) y .NET SDK; PowerShell 7 y WSL (en Windows), ripgrep, fzf y jq. Las que faltan salen en una barra bajo las pestañas, y «Instalar» abre una pestaña con el comando de winget, apt, dnf, pacman o Homebrew. WSL cuenta como instalado solo con una distribución, y el acceso a la Microsoft Store no cuenta como Python.',
            topic: 'tools',
          },
          {
            kind: 'added',
            title: 'Te propone lo que pide tu proyecto',
            text: 'Por los nombres de sus archivos: package.json pide Node.js, Cargo.toml Rust, pyproject.toml Python, go.mod Go, un Dockerfile Docker… También lo que necesitan los agentes de IA: Node.js y, en Windows, Git. Solo se leen nombres de archivo, nunca su contenido. «Ahora no» calla hasta que cierres la terminal.',
            topic: 'tools',
          },
          {
            kind: 'changed',
            title: '«Control remoto» ahora es Cinema Duck',
            text: 'El mismo menú para abrir una terminal en otro equipo por SSH, con tus equipos de ~/.ssh/config, y su icono es ahora la pantalla de un cine. La conexión siempre sale de tu equipo: la terminal no abre ningún puerto.',
            shortcuts: ['remote-menu'],
            topic: 'place',
          },
        ],
      },
      {
        title: 'Ventana y aspecto',
        changes: [
          {
            kind: 'changed',
            title: 'Barras más finas que dicen menos en ventanas estrechas',
            text: 'La barra bajo cada terminal y la de herramientas escriben más pequeño (13 px con la letra por defecto), y sus botones pasan de su nombre entero a uno corto y luego a su icono: «Piloto automático», «Piloto», el avión. «Faltan 8 herramientas en este equipo» pasa a «Faltan 8».',
            topic: 'window',
          },
          {
            kind: 'changed',
            title: 'Una sola letra en toda la app',
            text: 'Barras, pestañas, paneles, menús, la ayuda, estas novedades, Extensiones y los diálogos escriben con la misma letra: la de la plantilla en uso, la misma de la terminal. De fábrica es la pixelada Unifont.',
            shortcuts: ['templates-menu'],
            topic: 'look',
          },
          {
            kind: 'changed',
            title: 'Iconos pixelados',
            text: 'Los iconos de la barra lateral, las pestañas, la barra inferior, el panel y el navegador se dibujan punto a punto, como el patito y la letra de la terminal, y algo más pequeños que la letra que los rodea. Cada punto ocupa píxeles enteros de tu pantalla, a cualquier escala, para que se vean nítidos. El puntero del agente que navega en segundo plano también es pixelado.',
            topic: 'look',
          },
          {
            kind: 'changed',
            title: 'Una barra lateral más compacta, con «Configuración» en un botón',
            text: 'La barra lateral escribe con una letra más pequeña (14 px con la letra por defecto), con filas y tarjetas más bajas, para que quepan más terminales. Plantillas, shell por defecto, idioma, carpeta de inicio, atajos, extensiones y actualizaciones están en «Configuración», al pie de la barra.',
            topic: 'look',
          },
          {
            kind: 'changed',
            title: 'Las imágenes pegadas se van solas y se apilan',
            text: 'La miniatura de una imagen pegada se va sola a los 5 segundos, o antes con su ×. Si pegas varias, se apilan como cartas: al pasar el ratón se abren y se quedan mientras lo tengas encima, y «Cerrar todas» las quita de una vez.',
            topic: 'files',
          },
          {
            kind: 'changed',
            title: 'El patito del icono, de una pieza',
            text: 'Antes eran tres piezas con su propia luz y se notaban las uniones. Ahora es un solo contorno con una luz, y el ala es un sombreado. El icono, el instalador y las marcas de la barra de tareas se hicieron de nuevo a partir de él.',
          },
        ],
      },
      {
        title: 'Ayuda, atajos y configuración',
        changes: [
          {
            kind: 'added',
            title: 'Todos los atajos se pueden cambiar',
            text: 'En la lista de atajos, «Cambiar» junto a uno y pulsa la combinación nueva. La terminal no deja guardar una que ya usa otro atajo, y te avisa si la usan el shell o los agentes. Se guarda en [shortcuts]; «Restablecer» vuelve a la de fábrica. Los botones y la guía muestran siempre tu combinación.',
            shortcuts: ['help'],
            config: '[shortcuts]\ntoggle-sidebar = "Ctrl+Alt+B"',
            topic: 'what',
          },
          {
            kind: 'added',
            title: 'Terminal_Duck en español y en inglés',
            text: 'Toda la app habla los dos idiomas: la ventana, la ayuda, estas novedades, los avisos, la línea de ayuda y los mensajes. La primera vez pregunta cuál, y «Idioma», en la barra lateral, lo cambia al momento, sin reiniciar. Los comentarios de config.toml, las plantillas de aspecto y los archivos de reglas nuevos salen en el idioma elegido, y el piloto automático lee reglas en los dos.',
            config: 'language = "es"',
            topic: 'what',
          },
          {
            kind: 'added',
            title: 'La primera vez, eliges el shell',
            text: 'Con más de un shell instalado, la terminal pregunta cuál abrir por defecto y escribe tu respuesta en el archivo de configuración. «Shell por defecto», en la barra lateral, lo cambia cuando quieras.',
            topic: 'what',
          },
          {
            kind: 'changed',
            title: 'La app cambia solo una línea de config.toml',
            text: 'Elegir el shell por defecto, la carpeta de inicio o un atajo desde la ventana cambia esa línea y deja intactos tus comentarios y lo demás.',
            shortcuts: ['open-config'],
          },
          {
            kind: 'added',
            title: 'La ayuda ? cuenta todo, con los comandos de tus skills y MCP',
            text: 'La guía tiene temas nuevos para la ventana, dónde guarda sus archivos y el registro. El tema «Comandos de skills y MCP» junta, agente por agente, lo que escribes para usar tus skills, tus comandos y tus servidores MCP (/deploy, /plugin:skill, $pdf), con un buscador y «Copiar».',
            topic: 'commands',
          },
          {
            kind: 'added',
            title: 'Registro y fallos',
            text: 'La terminal anota sus fallos y lo que va lento en un registro que no sale de tu equipo, y un punto rojo en ? avisa de los nuevos. En la ayuda, «Registro y fallos» los muestra, «Comprobar ahora» revisa la app, y «Reportar» copia el informe y abre un issue en GitHub para que lo envíes tú. Nunca anota lo que escribes ni lo que muestran las terminales, y tapa las claves y tu nombre de usuario.',
            config: '[log]\nlevel = "info"',
            topic: 'log',
          },
          {
            kind: 'added',
            title: 'Las novedades, al abrir una versión nueva',
            text: 'Esta ventana. Sale una vez, la primera vez que abres una versión nueva, y explica cada cambio. Para volver a verla, en la ayuda (?), «Novedades».',
          },
          {
            kind: 'added',
            title: '«Actualizaciones», en «Configuración»',
            text: 'Muestra la versión instalada, si hay una nueva y cómo va su descarga. «Buscar ahora» lo comprueba al momento, y «Buscar automáticamente» se apaga ahí mismo. El icono con el punto azul sale en cuanto existe la versión nueva, no solo cuando ya está descargada.',
            topic: 'updates',
          },
        ],
      },
      {
        title: 'Correcciones',
        changes: [
          {
            kind: 'fixed',
            title: 'Un comando pegado con su Enter cuenta como ejecutado',
            text: 'Un texto pegado junto con su Enter se ejecutaba en el shell, pero la terminal no se enteraba de que había empezado un comando, así que un agente abierto así no se reconocía: sin patito y sin avisos. Ahora cuenta igual que si lo hubieras escrito y pulsado Enter.',
          },
          {
            kind: 'fixed',
            title: 'Los atajos funcionan con cualquier distribución de teclado',
            text: 'Con Ctrl, Alt o Meta pulsadas, la terminal lee la tecla física. En una distribución que convierte Alt+B en un signo, el atajo sigue siendo Alt+B.',
          },
          {
            kind: 'fixed',
            title: 'La lista de atajos se desplaza en una ventana baja',
            text: 'En una ventana de poca altura, la lista de F1 no cabía y los últimos atajos quedaban fuera. Ahora se desplaza, y un atajo con varias combinaciones muestra cada una.',
            shortcuts: ['help'],
          },
        ],
      },
    ],
  },
];

const KIND_TEXT: Record<Lang, Record<ChangeKind, [one: string, many: string]>> = {
  es: {
    added: ['Añadido', 'añadidos'],
    changed: ['Cambio', 'cambios'],
    fixed: ['Corrección', 'correcciones'],
  },
  en: {
    added: ['Added', 'added'],
    changed: ['Change', 'changes'],
    fixed: ['Fix', 'fixes'],
  },
};

const kindsIn = (lang: Lang) => KIND_TEXT[lang];

/** «Añadido», «Cambio» o «Corrección» (`Added`, `Change`, `Fix`). */
export const kindText = (kind: ChangeKind, lang: Lang = tr('es', 'en')) => kindsIn(lang)[kind][0];

/** «31 añadidos · 9 cambios · 1 corrección»: the kinds with at least one change. */
export function countText(counts: Record<ChangeKind, number>, lang: Lang = tr('es', 'en')): string {
  const kinds = kindsIn(lang);
  return (Object.keys(kinds) as ChangeKind[])
    .filter((kind) => counts[kind] > 0)
    .map((kind) => {
      const [one, many] = kinds[kind];
      return `${counts[kind]} ${counts[kind] === 1 ? one.toLowerCase() : many}`;
    })
    .join(' · ');
}

/** Compares two versions written as numbers (`0.3.0`): negative when `a` is older. */
export function compareVersions(a: string, b: string): number {
  const parts = (version: string) =>
    version
      .replace(/^v/, '')
      .split('.')
      .map((part) => Number.parseInt(part, 10) || 0);
  const [left, right] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * The versions whose news the user has not seen, newest first.
 *
 * `seen` is the last version whose news they saw; `null` when the app never
 * kept one. On a first run there is nothing new to tell. Without a version
 * seen but with the app used before (an update from a version without this
 * window), the news of the current version is new.
 */
export function unseenReleases(
  seen: string | null,
  current: string,
  firstRun: boolean,
  releases: Release[] = RELEASES,
): Release[] {
  if (seen === null) {
    return firstRun ? [] : releases.filter((release) => release.version === current);
  }
  return releases.filter(
    (release) =>
      compareVersions(release.version, seen) > 0 && compareVersions(release.version, current) <= 0,
  );
}

/** How many changes of each kind a release brings. */
export function countKinds(release: Release): Record<ChangeKind, number> {
  const counts: Record<ChangeKind, number> = { added: 0, changed: 0, fixed: 0 };
  for (const change of release.sections.flatMap((section) => section.changes)) {
    counts[change.kind] += 1;
  }
  return counts;
}

const UPGRADE_HEADING: Record<Lang, string> = {
  es: '### Si vienes de la versión anterior',
  en: '### If you come from the previous version',
};

/**
 * The notes of `release` as Markdown, in `lang`: the text of a GitHub
 * release, with the same words as the «Novedades» window.
 */
export function releaseMarkdown(release: Release, lang: Lang): string {
  const lines = [
    `## Terminal_Duck ${displayVersion(release.version)}`,
    '',
    release.summary,
    '',
    `**${countText(countKinds(release), lang)}**`,
  ];
  if (release.upgrade.length > 0) {
    lines.push('', UPGRADE_HEADING[lang], '');
    lines.push(...release.upgrade.map((note) => `- ${note}`));
  }
  for (const section of release.sections) {
    lines.push('', `### ${section.title}`, '');
    for (const change of section.changes) {
      lines.push(`- **${kindText(change.kind, lang)}: ${change.title}.** ${change.text}`);
      if (change.config)
        lines.push('', '  ```toml', ...change.config.split('\n').map((l) => `  ${l}`), '  ```');
    }
  }
  return lines.join('\n');
}

/** The text of the GitHub release of `version`: Spanish first, then English. */
export function releaseBody(version: string): string | null {
  const es = RELEASES.find((release) => release.version === version);
  const en = RELEASES_EN.find((release) => release.version === version);
  if (!es || !en) return null;
  return `${releaseMarkdown(es, 'es')}\n\n---\n\n${releaseMarkdown(en, 'en')}\n`;
}
