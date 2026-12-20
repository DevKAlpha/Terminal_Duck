import { create } from 'zustand';
import type { AgentAsk } from './asks';

/** One decision about a request, for the autopilot's log. */
export interface AutopilotEntry {
  at: number;
  /** The request in a few words (see `describeRequest`). */
  request: string;
  verdict: 'allow' | 'deny' | 'ask';
  /** Who answered: the autopilot by a rule, or the user. */
  by: 'piloto' | 'tú';
  reason: string;
}

/**
 * What the small duck of a terminal shows in its tab and its row of the
 * sidebar. `since` is `Date.now()` when it began.
 * - `working`: a command that takes a while, or an AI agent that thinks or
 *   uses its tools. It swims. A command that installs something (`by`
 *   `install`, see `installsSomething`) makes it an engineer instead, with
 *   a hard hat and a wrench.
 * - `asking`: an AI agent waits for the user's answer to go on (a
 *   permission, its plan, a question with answers to pick). It looks up at
 *   a «?».
 * - `asleep`: nothing runs, and nothing was typed or shown for a while
 *   (see `SLEEP_AFTER_MS`). It sleeps; `since` is the last thing that
 *   happened.
 */
export type Duck =
  | { kind: 'working'; since: number; by: 'command' | 'install' | 'agent' }
  | { kind: 'asking'; since: number }
  | { kind: 'asleep'; since: number };

/** How many decisions each terminal's log keeps. */
export const LOG_SIZE = 30;

interface AttentionState {
  /**
   * Terminals whose agent waits for the user's answer (a permission, its
   * plan, a question; see `stores/asks`), by tab id, and the user has not
   * seen it yet: what the numbers count.
   */
  waiting: Record<number, AgentAsk>;
  /** The duck of each terminal that has one, by tab id (see `Duck`). */
  ducks: Record<number, Duck>;
  /**
   * The AI agent open in each terminal that has one, by tab id: its program
   * (`claude`, `codex`...). Its tab and its row take the agent's colour.
   */
  agents: Record<number, string>;
  /** Terminals with the autopilot on, by tab id. */
  autopilot: Record<number, boolean>;
  /** What the autopilot of each terminal decided, newest last. */
  log: Record<number, AutopilotEntry[]>;
  setWaiting: (tabId: number, ask: AgentAsk | null) => void;
  /**
   * The user is looking at the terminal: its request stops counting. The
   * agent may still wait; a new request counts again.
   */
  markSeen: (tabId: number) => void;
  /** What the duck of the terminal shows now, `null` for nothing. */
  setDuck: (tabId: number, duck: Duck | null) => void;
  /** The AI agent open in the terminal now, `null` for none. */
  setAgent: (tabId: number, program: string | null) => void;
  setAutopilot: (tabId: number, on: boolean) => void;
  toggleAutopilot: (tabId: number) => void;
  record: (tabId: number, entry: AutopilotEntry) => void;
  /** The terminal closed: nothing of it stays. */
  forget: (tabId: number) => void;
}

const without = <T>(map: Record<number, T>, key: number): Record<number, T> => {
  if (!(key in map)) return map;
  const next = { ...map };
  delete next[key];
  return next;
};

/**
 * Which terminals need the user (an agent waits for permission), what the
 * duck of each one shows and which have the autopilot on. The terminal panes write it; the tabs, the
 * sidebar and the taskbar show it.
 */
export const useAttention = create<AttentionState>((set) => ({
  waiting: {},
  ducks: {},
  agents: {},
  autopilot: {},
  log: {},
  setWaiting: (tabId, ask) =>
    set((state) => ({
      waiting: ask ? { ...state.waiting, [tabId]: ask } : without(state.waiting, tabId),
    })),
  markSeen: (tabId) => set((state) => ({ waiting: without(state.waiting, tabId) })),
  setDuck: (tabId, duck) =>
    set((state) => ({
      ducks: duck ? { ...state.ducks, [tabId]: duck } : without(state.ducks, tabId),
    })),
  setAgent: (tabId, program) =>
    set((state) =>
      state.agents[tabId] === (program ?? undefined)
        ? state
        : {
            agents: program ? { ...state.agents, [tabId]: program } : without(state.agents, tabId),
          },
    ),
  setAutopilot: (tabId, on) =>
    set((state) => ({
      autopilot: on ? { ...state.autopilot, [tabId]: true } : without(state.autopilot, tabId),
    })),
  toggleAutopilot: (tabId) =>
    set((state) => ({
      autopilot: state.autopilot[tabId]
        ? without(state.autopilot, tabId)
        : { ...state.autopilot, [tabId]: true },
    })),
  record: (tabId, entry) =>
    set((state) => ({
      log: { ...state.log, [tabId]: [...(state.log[tabId] ?? []), entry].slice(-LOG_SIZE) },
    })),
  forget: (tabId) =>
    set((state) => ({
      waiting: without(state.waiting, tabId),
      ducks: without(state.ducks, tabId),
      agents: without(state.agents, tabId),
      autopilot: without(state.autopilot, tabId),
      log: without(state.log, tabId),
    })),
}));

/**
 * One duck for all of `tabIds`, for a folded group: an agent that asks
 * comes first, then the work, from when the first began. It sleeps only
 * when none of them asks or works, from the last thing that happened.
 * `null` when none has a duck.
 */
export function groupDuck(ducks: Record<number, Duck>, tabIds: number[]): Duck | null {
  const own = tabIds.flatMap((id) => (ducks[id] ? [ducks[id]] : []));
  const pick = (kind: Duck['kind'], better: (a: number, b: number) => boolean) =>
    own
      .filter((duck) => duck.kind === kind)
      .reduce<Duck | null>(
        (best, duck) => (best && !better(duck.since, best.since) ? best : duck),
        null,
      );
  return (
    pick('asking', (a, b) => a < b) ??
    pick('working', (a, b) => a < b) ??
    pick('asleep', (a, b) => a > b)
  );
}

/** Whether two ducks show the same thing: drawing it again would change nothing. */
export function sameDuck(a: Duck | null | undefined, b: Duck | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  if (a.kind === 'working' && b.kind === 'working' && a.by !== b.by) return false;
  return a.kind === b.kind && a.since === b.since;
}

/** How many of `tabIds` wait for the user. */
export function countWaiting(waiting: Record<number, unknown>, tabIds: number[]): number {
  return tabIds.filter((id) => id in waiting).length;
}

/** The number to show to the user, in words: «2 agentes esperan tu respuesta». */
export function waitingLabel(count: number): string {
  return count === 1 ? '1 agente espera tu respuesta' : `${count} agentes esperan tu respuesta`;
}
