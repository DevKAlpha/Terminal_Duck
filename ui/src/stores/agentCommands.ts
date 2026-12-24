/**
 * What the user types in each AI agent to use their skills, their commands
 * and their MCP servers: the «Comandos de skills y MCP» topic of the guide.
 *
 * The agents' own commands are plain data, checked against each agent's
 * documentation. The user's come from the last scan of the «Extensiones»
 * tab, which only reads files: a server's tools show only after the user
 * tried it there.
 */
import type { Installed, InstalledReport, Probe } from '../ipc';
import { agentName } from './extensions';

export type Agent = NonNullable<Installed['agent']>;

/** The agents, in the order of the menu. */
export const AGENT_ORDER: readonly Agent[] = ['claude', 'codex', 'gemini', 'opencode', 'copilot'];

/** One command of an agent's own: what to type and what it does. */
export interface Builtin {
  command: string;
  text: string;
}

/** Each agent's own commands for its skills, commands and MCP servers. */
export const BUILTINS: Record<Agent, readonly Builtin[]> = {
  claude: [
    { command: '/', text: 'Abre el menú con tus skills, tus comandos y los prompts MCP.' },
    { command: '/skills', text: 'Lista tus skills.' },
    {
      command: '/mcp',
      text: 'Los servidores MCP: su estado y sus herramientas. Inicia sesión, activa, desactiva o reconecta.',
    },
    { command: '/plugin', text: 'Instala y gestiona plugins y sus catálogos.' },
    {
      command: '/mcp__servidor__prompt',
      text: 'Ejecuta un prompt de un servidor MCP. En el menú de / sale como /servidor:prompt.',
    },
  ],
  codex: [
    { command: '/skills', text: 'Lista tus skills y te deja usar una.' },
    { command: '$', text: 'Abre la lista de skills. $nombre usa una en tu mensaje.' },
    { command: '/mcp', text: 'Lista las herramientas de tus servidores MCP.' },
  ],
  gemini: [
    {
      command: '/mcp',
      text: 'Los servidores MCP y sus herramientas. /mcp auth inicia sesión y /mcp reload los vuelve a arrancar.',
    },
    {
      command: '/skills',
      text: 'Lista tus skills; /skills reload las vuelve a leer. Gemini CLI las usa solo, cuando la tarea encaja.',
    },
    {
      command: '/commands',
      text: 'Lista tus comandos; /commands reload los vuelve a leer.',
    },
    { command: '/extensions', text: 'Lista tus extensiones.' },
    {
      command: '/nombre-del-prompt',
      text: 'Un prompt de un servidor MCP se usa por su nombre, como un comando.',
    },
  ],
  opencode: [
    {
      command: 'opencode mcp list',
      text: 'En el shell, fuera del agente: lista los servidores MCP y si están conectados.',
    },
    {
      command: '/nombre-del-comando',
      text: 'Tus comandos, de ~/.config/opencode/commands o .opencode/commands, por su archivo. Las skills las usa OpenCode solo.',
    },
  ],
  copilot: [
    { command: '/skills', text: 'Lista y gestiona tus skills.' },
    {
      command: '/mcp',
      text: 'Los servidores MCP: /mcp list, /mcp show servidor, /mcp auth y /mcp reload.',
    },
    { command: '/plugin', text: 'Instala y gestiona plugins.' },
  ],
};

/** What one agent has: its own commands and what the user added to it. */
export interface AgentCommands {
  agent: Agent;
  name: string;
  builtins: Builtin[];
  /** Skills and commands the user calls, by what they type. */
  callable: Installed[];
  /** Skills only the agent uses, by itself, when the task fits. */
  bySelf: Installed[];
  servers: Installed[];
}

/** Letters without accents and in lower case, to compare what is typed. */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const byText = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' });

/**
 * The commands of every agent, with what the scan found of each, filtered
 * by `query` (in the command, the name, what it does or its plugin). An
 * agent with nothing that matches is left out.
 */
export function commandsByAgent(report: InstalledReport | null, query = ''): AgentCommands[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const matches = (...texts: (string | null)[]) => {
    const all = fold(texts.filter(Boolean).join(' '));
    return words.every((word) => all.includes(word));
  };
  const found = (item: Installed) => matches(item.invoke, item.name, item.detail, item.via);
  const items = report ? [...report.plugins, ...report.mcp] : [];

  return AGENT_ORDER.map((agent) => {
    const mine = items.filter((item) => item.agent === agent && found(item));
    const callable = mine
      .filter((item) => (item.kind === 'skill' || item.kind === 'command') && item.invoke)
      .sort((a, b) => byText(a.invoke!, b.invoke!));
    const bySelf = mine
      .filter((item) => item.kind === 'skill' && !item.invoke)
      .sort((a, b) => byText(a.name, b.name));
    const servers = mine
      .filter((item) => item.kind === 'mcp')
      .sort((a, b) => byText(a.name, b.name));
    const builtins = BUILTINS[agent].filter((one) => matches(one.command, one.text));
    return {
      agent,
      name: agentName(agent) ?? agent,
      builtins,
      callable,
      bySelf,
      servers,
    };
  }).filter(
    (group) =>
      group.builtins.length + group.callable.length + group.bySelf.length + group.servers.length >
      0,
  );
}

/** Whether a server name can be written after a `/` as it is. */
const typeable = (name: string) => /^[\p{L}\p{N}_.-]{1,80}$/u.test(name);

/**
 * How the prompts of an MCP server are called in its agent, when the agent
 * turns them into commands: `/github:` in Claude Code. `null` otherwise.
 */
export function promptsHint(server: Installed): string | null {
  if (server.agent !== 'claude' || !typeable(server.name)) return null;
  return `/${server.name}:`;
}

/** The tools a server said it has, when the user tried it and it answered. */
export function toolsOf(probe: Probe | 'running' | undefined): string[] | null {
  if (!probe || probe === 'running' || !probe.ok) return null;
  return probe.tools;
}
