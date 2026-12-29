import type { Session, SessionAgent, SessionIn, SessionTab } from '../ipc';
import { AGENT_NAMES } from './permissions';
import {
  groupOf,
  type Brought,
  type Project,
  type Restore,
  type Tab,
  type TerminalSet,
  type Split,
} from './tabs';
import { lastCommand, programOf } from './working';
import { tr } from '../i18n';

/**
 * The last run, brought back (see Rust `term_config::Session`). Processes
 * do not come back: what ran is offered again, the agents go back to their
 * conversations, and the text of each shell is shown dimmed above the new
 * one.
 */

/** Lines of screen text kept per terminal, as on the Rust side. */
export const MAX_SCREEN_LINES = 5000;
/** How often what is open is saved, so a sudden power cut loses little. */
export const SAVE_EVERY_MS = 30_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Flags of Claude Code that pick a conversation, or none to keep. */
const OWN_CONVERSATION = new Set([
  '--session-id',
  '--resume',
  '-r',
  '--continue',
  '-c',
  '--print',
  '-p',
  '--fork-session',
]);

/** A flag and its value, whether written `--flag value` or `--flag=value`. */
function flagsOf(words: string[]): [string, string | undefined][] {
  return words.map((word, index) => {
    const equals = word.indexOf('=');
    if (word.startsWith('-') && equals > 0) return [word.slice(0, equals), word.slice(equals + 1)];
    return [word, words[index + 1]];
  });
}

const unquote = (value: string) => value.replace(/^["']|["']$/g, '');

/**
 * The conversation a command of Claude Code works in, when the command
 * names it: `--session-id <id>` or `--resume <id>`. A copy of it
 * (`--fork-session`) has a new one, not known here.
 */
export function conversationOf(command: string): string | null {
  if (programOf(command) !== 'claude') return null;
  const words = lastCommand(command).split(/\s+/).slice(1);
  if (words.includes('--fork-session')) return null;
  for (const [flag, value] of flagsOf(words)) {
    if (flag !== '--session-id' && flag !== '--resume' && flag !== '-r') continue;
    const id = unquote(value ?? '');
    if (UUID.test(id)) return id.toLowerCase();
  }
  return null;
}

/**
 * `command`, when it starts a new conversation of Claude Code, with the id
 * the terminal gives that conversation (`--session-id`): the conversation
 * can then be found again exactly. A command that picks its own, answers
 * once (`-p`) or runs something else (`claude mcp`) stays as it is.
 */
export function withConversation(command: string, id: string): string {
  if (programOf(command) !== 'claude' || !UUID.test(id)) return command;
  const words = lastCommand(command).split(/\s+/).slice(1);
  if (words.length > 0 && !words[0]!.startsWith('-')) return command;
  if (flagsOf(words).some(([flag]) => OWN_CONVERSATION.has(flag))) return command;
  return `${command.trim()} --session-id ${id}`;
}

/**
 * How each agent goes back to a conversation: the last one of its folder,
 * or its own list to pick from when the last one could be another
 * terminal's. Agents with no list in their command line start as they are,
 * and the note says where their list is. GitHub Copilot CLI takes its last
 * conversation back only when it answers once (`-p`): it always opens its
 * list.
 */
const RESUME: Record<string, { last: string; pick: string; pickNote?: string }> = {
  claude: { last: 'claude --continue', pick: 'claude --resume' },
  codex: { last: 'codex resume --last', pick: 'codex resume' },
  gemini: {
    last: 'gemini --resume latest',
    pick: 'gemini',
    get pickNote() {
      return tr('escribe /resume para elegirla', 'type /resume to choose it');
    },
  },
  opencode: {
    last: 'opencode --continue',
    pick: 'opencode',
    get pickNote() {
      return tr('escribe /sessions para elegirla', 'type /sessions to choose it');
    },
  },
  copilot: { last: 'copilot --resume', pick: 'copilot --resume' },
};

/** The command that takes an agent back to its conversation, and what to tell the user. */
export interface Resumption {
  command: string;
  note: string;
}

/**
 * How the agent of a tab goes back to its conversation. `alone` says that
 * no other tab had the same agent in the same folder with a conversation
 * of unknown id: only then is "the last one" surely its own.
 */
export function resumeCommand(agent: SessionAgent, alone: boolean): Resumption | null {
  const ways = RESUME[agent.program];
  const name = AGENT_NAMES[agent.program] ?? agent.program;
  if (!ways) return null;
  if (agent.program === 'claude' && agent.conversation && UUID.test(agent.conversation)) {
    return {
      command: `claude --resume ${agent.conversation.toLowerCase()}`,
      note: tr(
        `Retomando la conversación de ${name}.`,
        `Taking up the conversation of ${name} again.`,
      ),
    };
  }
  if (alone && ways.last !== ways.pick) {
    return {
      command: ways.last,
      note: tr(
        `Retomando la última conversación de ${name} en esta carpeta.`,
        `Taking up the last conversation of ${name} in this folder again.`,
      ),
    };
  }
  if (alone)
    return {
      command: ways.pick,
      note: tr(
        `Elige la conversación de ${name} que quieres retomar.`,
        `Choose the conversation of ${name} you want to take up again.`,
      ),
    };
  return {
    command: ways.pick,
    note: tr(
      `Había varios ${name} en esta carpeta: elige su conversación${ways.pickNote ? ` (${ways.pickNote})` : ''}.`,
      `There were several ${name} in this folder: choose its conversation${ways.pickNote ? ` (${ways.pickNote})` : ''}.`,
    ),
  };
}

/** What a started terminal says about itself when the session is saved. */
export interface Snapshot {
  /** The session of its shell, once it runs. */
  pty: number | null;
  /** The command running, `null` at the prompt or while an agent runs. */
  running: string | null;
  agent: SessionAgent | null;
  /** The text of its screen, `null` while an agent runs. */
  screen: string | null;
}

/**
 * Each started terminal gives what it is at, by tab id. A terminal adds
 * itself when it starts and goes when it closes: its text goes with it.
 */
export const snapshots = new Map<number, () => Snapshot>();

/** What is open, ready to be saved. */
export function toSessionIn(
  state: {
    tabs: Tab[];
    activeProjectId: string | null;
    activeId: number | null;
    split: Split | null;
    lastActive: Record<string, number>;
  },
  read: (tabId: number) => Snapshot | null,
): SessionIn {
  const index = new Map(state.tabs.map((tab, at) => [tab.id, at]));
  const tabs = state.tabs.map((tab) => {
    const base = {
      title: tab.title,
      named: tab.named ?? null,
      shell_id: tab.shellId,
      project_id: tab.projectId,
      set_id: tab.setId ?? null,
      command: tab.initialCommand ?? null,
      transient: tab.transient ?? false,
      kept: tab.folder ?? null,
    };
    const now = tab.started ? read(tab.id) : null;
    if (now) {
      return {
        ...base,
        pty: now.pty,
        // Its shell says where it is; until it runs, where it starts.
        folder: now.pty === null ? (tab.restore?.folder ?? null) : null,
        running: now.running,
        agent: now.agent,
        screen: now.screen,
      };
    }
    // Not started in this run: what the last run left, as it was.
    const left = tab.restore;
    return {
      ...base,
      pty: null,
      folder: left?.folder ?? null,
      running: left?.running ?? null,
      agent: left?.agent ?? null,
      screen: left?.screen ?? null,
    };
  });
  const at = (id: number | null | undefined) => (id == null ? null : (index.get(id) ?? null));
  const left = at(state.split?.left);
  const right = at(state.split?.right);
  const lastActive: Record<string, number> = {};
  for (const [group, id] of Object.entries(state.lastActive)) {
    const place = at(id);
    if (place !== null) lastActive[group] = place;
  }
  return {
    tabs,
    group: state.activeProjectId,
    active: at(state.activeId),
    split: left !== null && right !== null ? [left, right] : null,
    last_active: lastActive,
  };
}

/**
 * The tabs of `session`, with new ids from `nextId`, in the projects and
 * sets that still exist (a tab of one that is gone goes to the general
 * group). None is started but those on screen: the others start when the
 * user goes to them. A shell that is no longer on this machine is replaced
 * by `fallbackShell`.
 */
export function fromSession(
  session: Session,
  projects: Project[],
  sets: TerminalSet[],
  shellIds: string[],
  fallbackShell: string | null,
  nextId: () => number,
): Brought {
  const projectIds = new Set(projects.map((project) => project.id));
  const tabs: Tab[] = [];
  const idAt = new Map<number, number>();
  session.tabs.forEach((saved, at) => {
    const shellId = shellIds.includes(saved.shell_id) ? saved.shell_id : fallbackShell;
    if (!shellId) return;
    const projectId =
      saved.project_id && projectIds.has(saved.project_id) ? saved.project_id : null;
    const set = sets.find((item) => item.id === saved.set_id && item.projectId === projectId);
    const id = nextId();
    idAt.set(at, id);
    tabs.push({
      id,
      title: saved.title || shellId,
      ...(typeof saved.named === 'boolean' ? { named: saved.named } : {}),
      shellId,
      ...(saved.command ? { initialCommand: saved.command } : {}),
      projectId,
      ...(set ? { setId: set.id } : {}),
      ...(saved.kept ? { folder: saved.kept } : {}),
      started: false,
      ...(saved.transient ? { transient: true } : {}),
      restore: restoreOf(saved, session),
    });
  });

  const groups = new Set<string | null>(tabs.map(groupOf));
  const group = groups.has(session.group) ? session.group : tabs[0] ? groupOf(tabs[0]) : null;
  const inGroup = (id: number | undefined) =>
    id !== undefined && tabs.some((tab) => tab.id === id && groupOf(tab) === group);
  const chosen = session.active === null ? undefined : idAt.get(session.active);
  const activeId = inGroup(chosen)
    ? chosen!
    : (tabs.find((tab) => groupOf(tab) === group)?.id ?? null);
  const left = session.split ? idAt.get(session.split[0]) : undefined;
  const right = session.split ? idAt.get(session.split[1]) : undefined;
  const split =
    inGroup(left) && inGroup(right) && (activeId === left || activeId === right)
      ? { left: left!, right: right! }
      : null;
  const lastActive: Record<string, number> = {};
  for (const [key, at] of Object.entries(session.last_active)) {
    const id = idAt.get(at);
    if (id !== undefined) lastActive[key] = id;
  }
  // What is on screen starts at once.
  const onScreen = new Set([activeId, split?.left, split?.right]);
  return {
    tabs: tabs.map((tab) => (onScreen.has(tab.id) ? { ...tab, started: true } : tab)),
    activeProjectId: group,
    activeId,
    split,
    lastActive,
  };
}

/** What a tab of the session brings back when it starts. */
function restoreOf(saved: SessionTab, session: Session): Restore {
  const agent = saved.agent && saved.agent.program in AGENT_NAMES ? saved.agent : null;
  // Another tab with the same agent in the same folder, whose conversation
  // is not named: "the last one" could be either's.
  const unnamed = (tab: SessionTab) =>
    !(
      tab.agent?.program === 'claude' &&
      tab.agent.conversation &&
      UUID.test(tab.agent.conversation)
    );
  const alone =
    agent !== null &&
    session.tabs.filter(
      (tab) =>
        tab.agent?.program === agent.program &&
        (tab.folder ?? '') === (saved.folder ?? '') &&
        unnamed(tab),
    ).length <= 1;
  return {
    folder: saved.folder ?? null,
    running: agent ? null : (saved.running ?? null),
    agent,
    screen: agent ? null : (saved.screen ?? null),
    resume: agent ? resumeCommand(agent, alone) : null,
    savedAt: session.saved_at,
  };
}

/**
 * The lines a restored terminal shows before its new shell: the old screen,
 * dimmed, and a line that says what comes next. Control characters are
 * taken out: the file is read back, and its text must stay text.
 */
export function restoredText(restore: Restore): string {
  const now = new Date(restore.savedAt);
  const clean = (text: string) =>
    // eslint-disable-next-line no-control-regex
    text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '');
  const dim = (text: string) => `\x1b[2m${clean(text)}\x1b[22m\r\n`;
  const lines = (restore.screen ?? '')
    .split('\n')
    .slice(-MAX_SCREEN_LINES)
    .map((line) => line.replace(/\r$/, ''));
  const screen = restore.screen ? lines.map(dim).join('') : '';
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const when = `${tr(`${day}/${month}`, `${month}/${day}`)} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const said = restore.resume
    ? restore.resume.note
    : restore.running
      ? sshTarget(restore.running)
        ? tr(
            `Estaba conectada a ${sshTarget(restore.running)}: pulsa Enter para reconectar.`,
            `It was connected to ${sshTarget(restore.running)}: press Enter to connect again.`,
          )
        : tr(
            `Estaba ejecutando: ${restore.running}. Pulsa Enter para ejecutarlo otra vez.`,
            `It was running: ${restore.running}. Press Enter to run it again.`,
          )
      : null;
  const rule = dim(
    tr(
      `── Hasta aquí, la sesión anterior (${when}) ──`,
      `── Up to here, the previous session (${when}) ──`,
    ),
  );
  return screen + rule + (said ? dim(said) : '');
}

/** Options of `ssh` that take the next word as their value. */
const SSH_VALUED = new Set('BbcDEeFIiJLlmOoPpQRSWw'.split('').map((letter) => `-${letter}`));

/** The machine an `ssh` command connects to, or `null` for other commands. */
function sshTarget(command: string): string | null {
  if (programOf(command) !== 'ssh') return null;
  const words = lastCommand(command).split(/\s+/).slice(1);
  for (let at = 0; at < words.length; at++) {
    const word = words[at]!;
    if (SSH_VALUED.has(word)) at++;
    else if (!word.startsWith('-')) return word;
  }
  return null;
}

/**
 * The text of a terminal's screen and history as plain lines, oldest
 * first: rows that wrap are joined back into one line, and the empty rows
 * at the end are left out. At most `MAX_SCREEN_LINES`.
 */
export function screenLines(rows: { text: string; wrapped: boolean }[]): string | null {
  const lines: string[] = [];
  for (const row of rows) {
    if (row.wrapped && lines.length > 0) lines[lines.length - 1] += row.text;
    else lines.push(row.text);
  }
  while (lines.length > 0 && lines[lines.length - 1]!.trim() === '') lines.pop();
  if (lines.length === 0) return null;
  return lines.slice(-MAX_SCREEN_LINES).join('\n');
}
