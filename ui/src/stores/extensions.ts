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

/** Who something applies to, in words. */
export function scopeText(scope: Installed['scope']): string {
  return SCOPES[scope] ?? scope;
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

export function kindText(kind: Installed['kind']): string {
  return KINDS[kind] ?? kind;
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

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** A finding in words. */
export function findingText(finding: Finding): string {
  const detail = finding.detail ?? '';
  switch (finding.code) {
    case 'secret_in_file':
      if (detail === 'dirección') return 'La dirección lleva una clave escrita.';
      if (detail === 'argumento') return 'Un argumento del comando parece una clave escrita.';
      return `Hay una clave escrita en el archivo (${detail}). Quien lea el archivo la ve: mejor guárdala en una variable de entorno.`;
    case 'downloads_and_runs':
      return 'Descarga un script de internet y lo ejecuta tal cual.';
    case 'runs_from_temp':
      return 'Se ejecuta desde una carpeta temporal o de descargas.';
    case 'program_missing':
      return `No se encuentra «${detail}» en este equipo: no podrá iniciarse.`;
    case 'unpinned_package':
      return `Descarga «${detail}» sin una versión fija: cada inicio puede traer código distinto.`;
    case 'plain_http':
      return 'Usa http sin cifrar con otro equipo.';
    case 'project_declared':
      return 'Lo declara un archivo del proyecto: llega con el repositorio a quien lo clone.';
    case 'pending_approval':
      return 'Claude Code te pedirá permiso antes de usarlo.';
    case 'points_elsewhere':
      return 'Es el navegador de Terminal_Duck, pero apunta a otra copia del programa.';
    case 'runs_by_itself':
      return `Se ejecuta solo, sin preguntarte, ${EVENTS[detail] ?? `en el evento ${detail}`}.`;
    case 'has_hooks':
      return Number(detail) === 1
        ? 'Trae 1 comando que se ejecuta solo (un hook).'
        : `Trae ${Number(detail) || 0} comandos que se ejecutan solos (hooks).`;
    case 'insecure_source':
      return 'Se descarga por una conexión sin cifrar.';
    case 'skill_allows_commands':
      return 'Deja que el agente ejecute comandos sin preguntarte.';
    case 'skill_scripts':
      return `Trae ${plural(Number(detail) || 0, 'script', 'scripts')} que el agente puede ejecutar.`;
    case 'install_scripts':
      return `Hay paquetes que ejecutan código al instalarse: ${detail}.`;
    case 'git_dependency':
      return `Viene de un repositorio Git, no de un registro de paquetes: ${detail}.`;
    case 'url_dependency':
      return `Se descarga de una dirección: ${detail}.`;
    case 'path_dependency':
      return 'Viene de una carpeta de este equipo.';
    case 'unpinned_dependency':
      return 'No fija una versión: puede instalarse cualquiera.';
    case 'no_lockfile':
      return 'No hay archivo de bloqueo: las versiones exactas pueden cambiar en cada instalación.';
    case 'lock_not_read':
      return `Las versiones exactas están en ${detail}, que no se lee: no se buscan sus vulnerabilidades.`;
    case 'file_missing':
      return 'Su archivo o carpeta ya no está.';
    case 'bad_manifest':
      return 'Su archivo de descripción no se puede leer.';
    case 'third_party_source':
      return 'Lo publica un tercero: confía en él solo si conoces a quien lo publica.';
    case 'local_source':
      return 'Viene de una carpeta de este equipo.';
    case 'unknown_source':
      return 'No se sabe de dónde vino.';
    case 'disabled':
      return 'Está desactivado.';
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
  const agent = agentName(item.agent) ?? 'su agente';
  const what = item.detail ?? item.name;
  if (/^https?:\/\//i.test(what)) {
    return `Esto conecta con ${what} y le envía lo que indica el archivo (sus encabezados también), como haría ${agent}.`;
  }
  return `Esto ejecuta «${what}» en tu equipo, como lo haría ${agent}. Se detiene en cuanto responde o en 45 segundos.`;
}

/** What trying a server found, in words. */
export function probeText(probe: Probe): string {
  const said = probe.detail ? ` ${probe.detail}` : '';
  switch (probe.code) {
    case 'answers': {
      const who = probe.server ? ` (${probe.server})` : '';
      const tools =
        probe.tools.length === 0
          ? 'No ofrece herramientas.'
          : `${plural(probe.tools.length, 'herramienta', 'herramientas')}: ${probe.tools.slice(0, 12).join(', ')}${probe.tools.length > 12 ? '…' : '.'}`;
      return `Funciona${who}. ${tools}${said}`;
    }
    case 'streams':
      return 'Responde (envía eventos). No se pidió su lista de herramientas.';
    case 'needs_login':
      return 'Responde, pero pide iniciar sesión: el agente lo hace al usarlo.';
    case 'no_answer':
      return `No respondió a tiempo.${said}`;
    case 'exited':
      return `Se cerró sin responder.${said}`;
    case 'not_started':
      return `No se pudo iniciar.${said}`;
    case 'refused':
      return `Rechazó el saludo.${said}`;
    case 'http_error':
      return `La dirección respondió con un error.${said}`;
    case 'unreachable':
      return `No se pudo llegar.${said}`;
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

export function severityText(severity: Vuln['severity']): string {
  return severity ? SEVERITY[severity] : 'sin gravedad indicada';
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
