/**
 * The name of each tab. A name the user chose always wins. Otherwise the tab
 * names itself after what it does, with the template of `[tabs] title`:
 * the task of its AI agent (Claude Code sums it up in a few words and gives
 * it to the terminal as its title), else the command at work, else the name
 * of its shell. Pure functions, plus the store of what each terminal does.
 */
import { create } from 'zustand';
import { AGENT_NAMES } from './permissions';

/** The template when the configuration has none. */
export const DEFAULT_TITLE = '{tarea}';

/** Longest task and command in a name: a tab is narrow, and the rest is in the terminal. */
const TASK_MAX = 60;
const COMMAND_MAX = 60;

/** What a terminal does now, for its name. */
export interface Activity {
  /** The command running in its shell (an agent too), `null` at the prompt. */
  command: string | null;
  /** What its AI agent says it works on, from the title it gives the terminal. */
  task: string | null;
}

interface ActivityState {
  byTab: Record<number, Activity>;
  /** The command at work, or `null` at the prompt. A new command has no task yet. */
  setCommand: (tabId: number, command: string | null) => void;
  setTask: (tabId: number, task: string | null) => void;
  /** A closed terminal does nothing any more. */
  forget: (tabId: number) => void;
}

export const useActivity = create<ActivityState>((set) => ({
  byTab: {},
  setCommand: (tabId, command) =>
    set((state) => {
      const known = state.byTab[tabId];
      if (known?.command === command || (!known && command === null)) return state;
      return { byTab: { ...state.byTab, [tabId]: { command, task: null } } };
    }),
  setTask: (tabId, task) =>
    set((state) => {
      const known = state.byTab[tabId] ?? { command: null, task: null };
      if (known.task === task) return state;
      return { byTab: { ...state.byTab, [tabId]: { ...known, task } } };
    }),
  forget: (tabId) =>
    set((state) => {
      if (!(tabId in state.byTab)) return state;
      const byTab = { ...state.byTab };
      delete byTab[tabId];
      return { byTab };
    }),
}));

/** `text` cut to `max` characters, with «…» when something was left out. */
function cut(text: string, max: number): string {
  const chars = [...text];
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join('')}…`;
}

/** `text` as a regular expression that matches it word for word. */
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Characters that separate the parts of a name. */
const SEPARATOR = '[·:|/,\\-–—]';

/**
 * The task in the title an AI agent (`program`) gave its terminal: without
 * the marks in front (Claude Code's «✳», a spinner), the control characters
 * and the agent's own name. `null` when only its name, or nothing, is left.
 */
export function cleanTask(title: string, program: string): string | null {
  const name = AGENT_NAMES[program] ?? program;
  let text = [...title]
    .map((char) => (char < ' ' || char === '\x7f' ? ' ' : char))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[^\p{L}\p{N}]+/u, '');
  // «Gemini - carpeta», «Claude Code: tarea»: the agent's name is not news.
  for (const own of [name, program]) {
    const lead = new RegExp(`^${escaped(own)}(\\s*${SEPARATOR}+\\s*|$)`, 'i');
    text = text.replace(lead, '');
  }
  text = text.trim();
  return text ? cut(text, TASK_MAX) : null;
}

/** What fills the gaps of a template. */
export interface NameParts {
  /** The name of its shell, or the one its template gave it. */
  shell: string;
  /** The AI agent open in it, by its name («Claude Code»), if any. */
  agent: string | null;
  task: string | null;
  command: string | null;
}

/** Marks an empty gap while the template is filled, to take its separator away. */
const EMPTY = '\u0000';

/**
 * `template` with its gaps filled: `{tarea}` (the agent's task, else its
 * name; without an agent, the command at work, else the shell),
 * `{agente}`, `{comando}` and `{shell}`. An empty gap takes one separator
 * next to it away: «{agente}: {tarea}» without an agent is «npm run dev».
 * The English names work too: `{task}`, `{agent}`, `{command}`.
 * Unknown gaps stay as they are. Never empty: the shell's name at worst.
 */
export function fillTitle(template: string, parts: NameParts): string {
  const command = parts.command ? cut(parts.command.trim(), COMMAND_MAX) : null;
  const task = parts.agent ? (parts.task ?? parts.agent) : (command ?? parts.shell);
  const values: Record<string, string | null> = {
    tarea: task,
    task,
    agente: parts.agent,
    agent: parts.agent,
    comando: command,
    command,
    shell: parts.shell,
  };
  const filled = template
    .replace(/\{(\w+)\}/g, (gap, key: string) => {
      const value = values[key.toLowerCase()];
      return value === undefined ? gap : value || EMPTY;
    })
    // Between two separators, an empty gap leaves one; at an end, none.
    .replace(
      new RegExp(`(\\s*${SEPARATOR}+\\s*)?${EMPTY}(\\s*${SEPARATOR}+\\s*)?`, 'g'),
      (_, before?: string, after?: string) => (before && after ? before : ''),
    )
    .replaceAll(EMPTY, '')
    .replace(/\s+/g, ' ')
    .trim();
  return filled || parts.shell;
}

/**
 * Whether the name of `tab` is one the user chose. Files of earlier
 * versions do not say: a tab still called after its shell (`shellName`) or
 * after an AI agent was not named by anyone.
 */
export function chosenName(
  tab: { title: string; named?: boolean },
  shellName: string | null,
): boolean {
  if (tab.named !== undefined) return tab.named;
  return tab.title !== shellName && !Object.values(AGENT_NAMES).includes(tab.title);
}

/** The name a tab shows: the one the user chose, or the template filled with what it does. */
export function tabName(
  tab: { title: string; named?: boolean },
  options: {
    template: string;
    shellName: string | null;
    /** The AI agent open in it, by its program (`claude`), if any. */
    agent: string | null;
    activity: Activity | undefined;
  },
): string {
  if (chosenName(tab, options.shellName)) return tab.title;
  return fillTitle(options.template || DEFAULT_TITLE, {
    shell: tab.title,
    agent: options.agent ? (AGENT_NAMES[options.agent] ?? options.agent) : null,
    task: options.activity?.task ?? null,
    command: options.activity?.command ?? null,
  });
}
