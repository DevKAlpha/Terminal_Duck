import { create } from 'zustand';
import { listAgents, listTools, type AgentStatus, type Need, type ToolStatus } from '../ipc';
import { tr } from '../i18n';

/**
 * Where the "do not show again" choice for the list of every missing tool
 * is kept. A view preference, not configuration.
 */
const HIDDEN_KEY = 'terminal:tools-hidden';

function readHidden(): boolean {
  try {
    return localStorage.getItem(HIDDEN_KEY) === '1';
  } catch {
    // Storage can be blocked; the bar then shows again on the next start.
    return false;
  }
}

interface ToolsState {
  tools: ToolStatus[];
  /** Known AI agents, installed or not. */
  agents: AgentStatus[];
  /** The user asked not to see the list of every missing tool again. */
  hidden: boolean;
  /** What the project each terminal is in calls for, by tab id. */
  needs: Record<number, Need[]>;
  /** Tools the user said "not now" to, until the app closes. */
  skipped: string[];
  /** Checks the machine again, for example after an install finished. */
  refresh: () => Promise<void>;
  hide: () => void;
  /** What the folder of terminal `tabId` calls for now. */
  setNeeds: (tabId: number, needs: Need[]) => void;
  /** Terminal `tabId` closed. */
  forgetNeeds: (tabId: number) => void;
  skip: (ids: string[]) => void;
}

const NO_NEEDS: Need[] = [];

export const useTools = create<ToolsState>((set) => ({
  tools: [],
  agents: [],
  hidden: readHidden(),
  needs: {},
  skipped: [],

  refresh: async () => {
    try {
      const [tools, agents] = await Promise.all([listTools(), listAgents()]);
      set({ tools, agents });
    } catch {
      // The bar is a convenience: a failed check must not disturb the terminal.
    }
  },

  hide: () => {
    try {
      localStorage.setItem(HIDDEN_KEY, '1');
    } catch {
      // Hidden for this run only.
    }
    set({ hidden: true });
  },

  setNeeds: (tabId, needs) =>
    set((state) => {
      const before = state.needs[tabId] ?? NO_NEEDS;
      const same =
        before.length === needs.length &&
        before.every(
          (need, i) => need.tool === needs[i]!.tool && need.because === needs[i]!.because,
        );
      return same ? state : { needs: { ...state.needs, [tabId]: needs } };
    }),

  forgetNeeds: (tabId) =>
    set((state) => {
      if (!(tabId in state.needs)) return state;
      const needs = { ...state.needs };
      delete needs[tabId];
      return { needs };
    }),

  skip: (ids) => set((state) => ({ skipped: [...new Set([...state.skipped, ...ids])] })),
}));

/** What the folder of terminal `tabId` calls for, or nothing. */
export const needsOf = (needs: Record<number, Need[]>, tabId: number | null): Need[] =>
  (tabId !== null && needs[tabId]) || NO_NEEDS;

/** The tools worth telling the user about. */
export function missingTools(tools: ToolStatus[]): ToolStatus[] {
  return tools.filter((tool) => !tool.installed);
}

/** A missing tool worth offering now, and why. */
export interface Recommendation {
  tool: ToolStatus;
  /** Why, in the words shown to the user: "lo pide Cargo.toml". */
  reasons: string[];
}

/**
 * The missing tools to offer first: those the project of the terminal in
 * use calls for, nearest file first, then those the AI agents need. The
 * agents' reasons go when the user hid the list of every missing tool: they
 * do not depend on the folder, so they are not news. `skipped` tools wait.
 */
export function recommendations(
  tools: ToolStatus[],
  needs: Need[],
  skipped: readonly string[],
  hidden: boolean,
): Recommendation[] {
  const offered = missingTools(tools).filter((tool) => !skipped.includes(tool.id));
  const byProject = needs.flatMap((need) => {
    const tool = offered.find((item) => item.id === need.tool);
    if (!tool) return [];
    const reasons = [tr(`lo pide ${need.because}`, `${need.because} asks for it`)];
    if (tool.for_agents && !hidden) reasons.push(tool.for_agents);
    return [{ tool, reasons }];
  });
  const byAgents = hidden
    ? []
    : offered
        .filter((tool) => tool.for_agents && !needs.some((need) => need.tool === tool.id))
        .map((tool) => ({ tool, reasons: [tool.for_agents!] }));
  return [...byProject, ...byAgents];
}

/** How the groups of tools are named, in the order they are shown. */
export const TOOL_GROUPS: { id: ToolStatus['group']; label: string }[] = [
  {
    id: 'basic',
    get label() {
      return tr('Lo básico', 'The basics');
    },
  },
  {
    id: 'language',
    get label() {
      return tr('Lenguajes', 'Languages');
    },
  },
  {
    id: 'utility',
    get label() {
      return tr('Shell y utilidades', 'Shell and utilities');
    },
  },
];

/** The missing tools of each group, groups with none left out. */
export function missingByGroup(
  tools: ToolStatus[],
): { id: ToolStatus['group']; label: string; tools: ToolStatus[] }[] {
  const missing = missingTools(tools);
  return TOOL_GROUPS.map((group) => ({
    ...group,
    tools: missing.filter((tool) => tool.group === group.id),
  })).filter((group) => group.tools.length > 0);
}

/** A missing tool that can be installed from here, by the commands it brings. */
export interface Installable {
  id: string;
  name: string;
}

/**
 * Each command (lower case) of a missing tool that has an install command
 * here, with that tool: typing one of them gets an offer to install it.
 */
export function installableCommands(tools: ToolStatus[]): ReadonlyMap<string, Installable> {
  const commands = new Map<string, Installable>();
  for (const tool of missingTools(tools)) {
    if (!tool.install_command) continue;
    for (const command of tool.commands) commands.set(command, { id: tool.id, name: tool.name });
  }
  return commands;
}
