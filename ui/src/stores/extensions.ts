/**
 * The «Extensiones» tab of the side panel: what the user added from third
 * parties, read by the app from the files where each program keeps it,
 * with what deserves a look said in words.
 *
 * Reading happens when the tab opens. Trying an MCP server (which runs its
 * program, or reaches its address) and asking OSV.dev about vulnerabilities
 * happen only when the user asks. The window names things by the ids of the
 * last scan: it never sees a command to run, an address with its keys or a
 * path to open.
 */
import { create } from 'zustand';
import {
  extensionsProbe,
  extensionsScan,
  extensionsVulns,
  type Finding,
  type Installed,
  type InstalledReport,
  type Level,
  type Probe,
  type Vuln,
  type VulnReport,
} from '../ipc';
import { tr } from '../i18n';

const AGENTS: Record<NonNullable<Installed['agent']>, string> = {
  claude: 'Claude Code',
  codex: 'Codex',
  gemini: 'Gemini CLI',
  opencode: 'OpenCode',
  copilot: 'Copilot CLI',
};

/** The name of an AI agent, as the user knows it. */
export function agentName(agent: Installed['agent']): string | null {
  return agent ? AGENTS[agent] : null;
}

const SCOPES: Record<Installed['scope'], string> = {
  user: 'Todos tus proyectos',
  project: 'Del proyecto',
  local: 'Este proyecto, solo tú',
  managed: 'De tu organización',
  plugin: 'Del plugin',
  extension: 'De la extensión',
  app: 'Terminal_Duck',
};

const SCOPES_EN: Record<Installed['scope'], string> = {
  user: 'All your projects',
  project: 'Of the project',
  local: 'This project, only you',
  managed: 'Of your organisation',
  plugin: 'Of the plugin',
  extension: 'Of the extension',
  app: 'Terminal_Duck',
};

/** Who something applies to, in words. */
export function scopeText(scope: Installed['scope']): string {
  return tr(SCOPES, SCOPES_EN)[scope] ?? scope;
}

const KINDS: Record<Installed['kind'], string> = {
  mcp: 'Servidor MCP',
  plugin: 'Plugin',
  marketplace: 'Catálogo de plugins',
  skill: 'Skill',
  command: 'Comando',
  hook: 'Hook',
  extension: 'Extensión',
  agent: 'Agente del menú',
  program: 'Programa',
  background: 'Imagen de fondo',
  rules: 'Reglas del piloto automático',
};

const KINDS_EN: Record<Installed['kind'], string> = {
  mcp: 'MCP server',
  plugin: 'Plugin',
  marketplace: 'Plugin catalogue',
  skill: 'Skill',
  command: 'Command',
  hook: 'Hook',
  extension: 'Extension',
  agent: 'Agent of the menu',
  program: 'Program',
  background: 'Background picture',
  rules: 'Autopilot rules',
};

export function kindText(kind: Installed['kind']): string {
  return tr(KINDS, KINDS_EN)[kind] ?? kind;
}

const EVENTS: Record<string, string> = {
  PreToolUse: 'antes de cada herramienta que usa el agente',
  PostToolUse: 'después de cada herramienta que usa el agente',
  UserPromptSubmit: 'con cada mensaje que envías',
  SessionStart: 'al empezar cada sesión',
  SessionEnd: 'al cerrar cada sesión',
  Stop: 'al terminar cada respuesta',
  SubagentStop: 'al terminar cada subagente',
  Notification: 'con cada aviso del agente',
  PreCompact: 'antes de resumir la conversación',
};
const EVENTS_EN: Record<string, string> = {
  PreToolUse: 'before each tool the agent uses',
  PostToolUse: 'after each tool the agent uses',
  UserPromptSubmit: 'with each message you send',
  SessionStart: 'when each session starts',
  SessionEnd: 'when each session closes',
  Stop: 'when each answer ends',
  SubagentStop: 'when each subagent ends',
  Notification: 'with each notice of the agent',
  PreCompact: 'before summing up the conversation',
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** A finding in words. */
export function findingText(finding: Finding): string {
  const detail = finding.detail ?? '';
  switch (finding.code) {
    case 'secret_in_file':
      if (detail === 'dirección')
        return tr('La dirección lleva una clave escrita.', 'The address carries a written key.');
      if (detail === 'argumento')
        return tr(
          'Un argumento del comando parece una clave escrita.',
          'An argument of the command looks like a written key.',
        );
      return tr(
        `Hay una clave escrita en el archivo (${detail}). Quien lea el archivo la ve: mejor guárdala en una variable de entorno.`,
        `There is a key written in the file (${detail}). Whoever reads the file sees it: better keep it in an environment variable.`,
      );
    case 'downloads_and_runs':
      return tr(
        'Descarga un script de internet y lo ejecuta tal cual.',
        'It downloads a script from the internet and runs it as it is.',
      );
    case 'runs_from_temp':
      return tr(
        'Se ejecuta desde una carpeta temporal o de descargas.',
        'It runs from a temporary or downloads folder.',
      );
    case 'program_missing':
      return tr(
        `No se encuentra «${detail}» en este equipo: no podrá iniciarse.`,
        `«${detail}» is not found on this computer: it will not be able to start.`,
      );
    case 'unpinned_package':
      return tr(
        `Descarga «${detail}» sin una versión fija: cada inicio puede traer código distinto.`,
        `It downloads «${detail}» without a fixed version: each start may bring different code.`,
      );
    case 'plain_http':
      return tr(
        'Usa http sin cifrar con otro equipo.',
        'It uses unencrypted http with another computer.',
      );
    case 'project_declared':
      return tr(
        'Lo declara un archivo del proyecto: llega con el repositorio a quien lo clone.',
        'A file of the project declares it: it reaches whoever clones the repository.',
      );
    case 'pending_approval':
      return tr(
        'Claude Code te pedirá permiso antes de usarlo.',
        'Claude Code will ask your permission before using it.',
      );
    case 'points_elsewhere':
      return tr(
        'Es el navegador de Terminal_Duck, pero apunta a otra copia del programa.',
        'It is the browser of Terminal_Duck, but it points to another copy of the program.',
      );
    case 'runs_by_itself':
      return tr(
        `Se ejecuta solo, sin preguntarte, ${EVENTS[detail] ?? `en el evento ${detail}`}.`,
        `It runs by itself, without asking you, ${EVENTS_EN[detail] ?? `on the event ${detail}`}.`,
      );
    case 'has_hooks':
      return Number(detail) === 1
        ? tr(
            'Trae 1 comando que se ejecuta solo (un hook).',
            'It brings 1 command that runs by itself (a hook).',
          )
        : tr(
            `Trae ${Number(detail) || 0} comandos que se ejecutan solos (hooks).`,
            `It brings ${Number(detail) || 0} commands that run by themselves (hooks).`,
          );
    case 'insecure_source':
      return tr(
        'Se descarga por una conexión sin cifrar.',
        'It downloads over an unencrypted connection.',
      );
    case 'skill_allows_commands':
      return tr(
        'Deja que el agente ejecute comandos sin preguntarte.',
        'It lets the agent run commands without asking you.',
      );
    case 'skill_scripts':
      return tr(
        `Trae ${plural(Number(detail) || 0, 'script', 'scripts')} que el agente puede ejecutar.`,
        `It brings ${plural(Number(detail) || 0, 'script', 'scripts')} the agent can run.`,
      );
    case 'install_scripts':
      return tr(
        `Hay paquetes que ejecutan código al instalarse: ${detail}.`,
        `There are packages that run code when installed: ${detail}.`,
      );
    case 'git_dependency':
      return tr(
        `Viene de un repositorio Git, no de un registro de paquetes: ${detail}.`,
        `It comes from a Git repository, not from a package registry: ${detail}.`,
      );
    case 'url_dependency':
      return tr(
        `Se descarga de una dirección: ${detail}.`,
        `It downloads from an address: ${detail}.`,
      );
    case 'path_dependency':
      return tr('Viene de una carpeta de este equipo.', 'It comes from a folder of this computer.');
    case 'unpinned_dependency':
      return tr(
        'No fija una versión: puede instalarse cualquiera.',
        'It does not fix a version: any one may be installed.',
      );
    case 'no_lockfile':
      return tr(
        'No hay archivo de bloqueo: las versiones exactas pueden cambiar en cada instalación.',
        'There is no lock file: the exact versions may change with each install.',
      );
    case 'lock_not_read':
      return tr(
        `Las versiones exactas están en ${detail}, que no se lee: no se buscan sus vulnerabilidades.`,
        `The exact versions are in ${detail}, which is not read: its vulnerabilities are not searched.`,
      );
    case 'file_missing':
      return tr('Su archivo o carpeta ya no está.', 'Its file or folder is no longer there.');
    case 'bad_manifest':
      return tr(
        'Su archivo de descripción no se puede leer.',
        'Its description file cannot be read.',
      );
    case 'third_party_source':
      return tr(
        'Lo publica un tercero: confía en él solo si conoces a quien lo publica.',
        'A third party publishes it: trust it only if you know who publishes it.',
      );
    case 'local_source':
      return tr('Viene de una carpeta de este equipo.', 'It comes from a folder of this computer.');
    case 'unknown_source':
      return tr('No se sabe de dónde vino.', 'It is not known where it came from.');
    case 'disabled':
      return tr('Está desactivado.', 'It is turned off.');
    default:
      return detail ? `${finding.code}: ${detail}` : finding.code;
  }
}

const RANK: Record<Level, number> = { info: 0, warning: 1, danger: 2 };

/** The worst of `levels`, or `null` when there is none. */
export function worst(levels: Level[]): Level | null {
  return levels.reduce<Level | null>(
    (most, level) => (most === null || RANK[level] > RANK[most] ? level : most),
    null,
  );
}

/** How much a known vulnerability matters here: the serious ones are a risk. */
export function vulnLevel(vuln: Vuln): Level {
  return vuln.severity === 'critical' || vuln.severity === 'high' ? 'danger' : 'warning';
}

/** The packages of `ownerId` with known vulnerabilities. */
export function vulnsOf(report: VulnReport | null, ownerId: string) {
  return report?.found[ownerId] ?? [];
}

/** How much an item or a library deserves a look, its vulnerabilities included. */
export function levelOf(
  warnings: Finding[],
  ownerId: string,
  vulns: VulnReport | null,
): Level | null {
  return worst([
    ...warnings.map((finding) => finding.level),
    ...vulnsOf(vulns, ownerId).flatMap((pkg) => pkg.vulns.map(vulnLevel)),
  ]);
}

/** How many things are a risk and how many deserve a look. */
export function tally(report: InstalledReport, vulns: VulnReport | null) {
  let danger = 0;
  let warning = 0;
  const count = (level: Level | null) => {
    if (level === 'danger') danger += 1;
    else if (level === 'warning') warning += 1;
  };
  for (const item of [...report.mcp, ...report.plugins, ...report.app]) {
    count(levelOf(item.warnings, item.id, vulns));
  }
  for (const library of report.libraries) {
    count(
      levelOf(
        [...library.warnings, ...library.direct.flatMap((dep) => dep.warnings)],
        library.id,
        vulns,
      ),
    );
  }
  const total =
    report.mcp.length + report.plugins.length + report.app.length + report.libraries.length;
  return { danger, warning, total };
}

/** What the user is told before an MCP server is tried. */
export function probeWarning(item: Installed): string {
  const agent = agentName(item.agent) ?? tr('su agente', 'its agent');
  const what = item.detail ?? item.name;
  if (/^https?:\/\//i.test(what)) {
    return tr(
      `Esto conecta con ${what} y le envía lo que indica el archivo (sus encabezados también), como haría ${agent}.`,
      `This connects to ${what} and sends it what the file says (its headers too), as ${agent} would.`,
    );
  }
  return tr(
    `Esto ejecuta «${what}» en tu equipo, como lo haría ${agent}. Se detiene en cuanto responde o en 45 segundos.`,
    `This runs «${what}» on your computer, as ${agent} would. It stops as soon as it answers or in 45 seconds.`,
  );
}

/** What trying a server found, in words. */
export function probeText(probe: Probe): string {
  const said = probe.detail ? ` ${probe.detail}` : '';
  switch (probe.code) {
    case 'answers': {
      const who = probe.server ? ` (${probe.server})` : '';
      const tools =
        probe.tools.length === 0
          ? tr('No ofrece herramientas.', 'It offers no tools.')
          : `${tr(plural(probe.tools.length, 'herramienta', 'herramientas'), plural(probe.tools.length, 'tool', 'tools'))}: ${probe.tools.slice(0, 12).join(', ')}${probe.tools.length > 12 ? '…' : '.'}`;
      return tr(`Funciona${who}. ${tools}${said}`, `It works${who}. ${tools}${said}`);
    }
    case 'streams':
      return tr(
        'Responde (envía eventos). No se pidió su lista de herramientas.',
        'It answers (it sends events). Its list of tools was not asked for.',
      );
    case 'needs_login':
      return tr(
        'Responde, pero pide iniciar sesión: el agente lo hace al usarlo.',
        'It answers, but asks to sign in: the agent does it when it uses it.',
      );
    case 'no_answer':
      return tr(`No respondió a tiempo.${said}`, `It did not answer in time.${said}`);
    case 'exited':
      return tr(`Se cerró sin responder.${said}`, `It closed without answering.${said}`);
    case 'not_started':
      return tr(`No se pudo iniciar.${said}`, `It could not start.${said}`);
    case 'refused':
      return tr(`Rechazó el saludo.${said}`, `It rejected the greeting.${said}`);
    case 'http_error':
      return tr(
        `La dirección respondió con un error.${said}`,
        `The address answered with an error.${said}`,
      );
    case 'unreachable':
      return tr(`No se pudo llegar.${said}`, `It could not be reached.${said}`);
    default:
      return probe.code;
  }
}

/** How a probe went: fine, worth a look (it needs a sign-in) or failed. */
export function probeLevel(probe: Probe): Level {
  if (probe.ok) return 'info';
  return probe.code === 'needs_login' ? 'warning' : 'danger';
}

const SEVERITY: Record<NonNullable<Vuln['severity']>, string> = {
  critical: 'crítica',
  high: 'alta',
  moderate: 'media',
  low: 'baja',
};

const SEVERITY_EN: Record<NonNullable<Vuln['severity']>, string> = {
  critical: 'critical',
  high: 'high',
  moderate: 'moderate',
  low: 'low',
};

export function severityText(severity: Vuln['severity']): string {
  return severity
    ? tr(SEVERITY, SEVERITY_EN)[severity]
    : tr('sin gravedad indicada', 'no severity given');
}

/** The public page of a vulnerability. */
export function vulnPage(id: string): string | null {
  return /^[A-Za-z0-9._:-]{1,64}$/.test(id)
    ? `https://osv.dev/vulnerability/${encodeURIComponent(id)}`
    : null;
}

/** Whether something deserves a look: a warning or a risk. */
export function needsLook(level: Level | null): boolean {
  return level === 'warning' || level === 'danger';
}

/** The scan asked for: which project, or which terminal. */
export interface ScanTarget {
  projectId: string | null;
  session: number | null;
}

export const sameTarget = (a: ScanTarget | null, b: ScanTarget) =>
  a !== null && a.projectId === b.projectId && a.session === b.session;

interface ExtensionsState {
  report: InstalledReport | null;
  /** What the report is about. */
  target: ScanTarget | null;
  scanning: boolean;
  error: string | null;
  /** Each server tried, by item id: its result, or `running`. */
  probes: Record<string, Probe | 'running'>;
  vulns: VulnReport | null;
  vulnsRunning: boolean;
  vulnsError: string | null;
  scan: (target: ScanTarget) => Promise<void>;
  probe: (itemId: string) => Promise<void>;
  findVulns: () => Promise<void>;
}

export const useExtensions = create<ExtensionsState>((set, get) => ({
  report: null,
  target: null,
  scanning: false,
  error: null,
  probes: {},
  vulns: null,
  vulnsRunning: false,
  vulnsError: null,
  scan: async (target) => {
    // The ids of the last scan name nothing after a new one.
    set({ scanning: true, error: null, target, probes: {}, vulns: null, vulnsError: null });
    try {
      const report = await extensionsScan(target.projectId, target.session);
      if (sameTarget(get().target, target)) set({ report });
    } catch (error) {
      if (sameTarget(get().target, target)) set({ error: String(error), report: null });
    } finally {
      if (sameTarget(get().target, target)) set({ scanning: false });
    }
  },
  probe: async (itemId) => {
    set((state) => ({ probes: { ...state.probes, [itemId]: 'running' } }));
    let result: Probe;
    try {
      result = await extensionsProbe(itemId);
    } catch (error) {
      result = { ok: false, code: 'not_started', server: null, tools: [], detail: String(error) };
    }
    // A new scan meanwhile: the id is gone.
    if (get().probes[itemId] === 'running') {
      set((state) => ({ probes: { ...state.probes, [itemId]: result } }));
    }
  },
  findVulns: async () => {
    const target = get().target;
    set({ vulnsRunning: true, vulnsError: null });
    try {
      const vulns = await extensionsVulns();
      if (get().target === target) set({ vulns });
    } catch (error) {
      if (get().target === target) set({ vulnsError: String(error) });
    } finally {
      if (get().target === target) set({ vulnsRunning: false });
    }
  },
}));
