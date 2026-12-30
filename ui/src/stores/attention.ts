import { create } from 'zustand';
import type { AgentAsk } from './asks';
import { tr } from '../i18n';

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
 * - `done`: an AI agent finished its work, and the user has not seen it
 *   yet (its «:D», see `done`). It hops and quacks among bits of light,
 *   instead of falling asleep; `since` is when the agent finished.
 * - `failed`: a command that took a while, or the work of an AI agent,
 *   ended in an error, and the user has not seen it yet (its «:(», see
 *   `failed`). It sits low in the water under a storm cloud; `since` is
 *   when it failed.
 * - `offline`: the computer has no internet (see `stores/network`), and
 *   the terminal has an agent, or runs no command that shows the duck. It
 *   looks around for the connection while the bars of the signal fill up
 *   and go out; `since` is when the internet went. `busy`: its agent was
 *   at work, for the other terminals (see `busyDuck`).
 * - `bored`: the terminal waits at its prompt, with no agent, and nothing
 *   was typed or shown for a while (see `restStage`). It yawns; `since` is
 *   the last thing that happened.
 * - `asleep`: nothing runs, and nothing was typed or shown for longer (see
 *   `restStage`). It sleeps; `since` is the last thing that happened.
 */
export type Duck =
  | { kind: 'working'; since: number; by: 'command' | 'install' | 'agent' }
  | { kind: 'asking'; since: number }
  | { kind: 'done'; since: number }
  | { kind: 'failed'; since: number }
  | { kind: 'offline'; since: number; busy: boolean }
  | { kind: 'bored'; since: number }
  | { kind: 'asleep'; since: number };

/**
 * Whether the terminal of `duck` is at work: its command or its agent, also
 * while the internet is gone. A message of another terminal waits for it.
 */
export function busyDuck(duck: Duck | null | undefined): boolean {
  return duck?.kind === 'working' || (duck?.kind === 'offline' && duck.busy);
}

/** How many decisions each terminal's log keeps. */
export const LOG_SIZE = 30;

interface AttentionState {
  /**
   * Terminals whose agent waits for the user's answer (a permission, its
   * plan, a question; see `stores/asks`), by tab id, and the user has not
   * seen it yet: what the numbers count.
   */
  waiting: Record<number, AgentAsk>;
  /**
   * Terminals whose agent finished its work and waits for the user's next
   * message, by tab id, with when it finished, and the user has not seen
   * it yet: a «:D» instead of a number.
   */
  done: Record<number, number>;
  /**
   * Terminals whose command that took a while, or whose agent's work, ended
   * in an error, by tab id, with when it failed, and the user has not seen
   * it yet: a «:(» instead of a number.
   */
  failed: Record<number, number>;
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
  /** The agent of the terminal finished at `at`, or `null`: it works or asks again. */
  setDone: (tabId: number, at: number | null) => void;
  /** The work of the terminal failed at `at`, or `null`: it works or asks again. */
  setFailed: (tabId: number, at: number | null) => void;
  /**
   * The user is looking at the terminal: its request, or the news that its
   * agent finished or that its work failed, stops counting. The agent may still wait; a new request
   * counts again.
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
  done: {},
  failed: {},
  ducks: {},
  agents: {},
  autopilot: {},
  log: {},
  setWaiting: (tabId, ask) =>
    set((state) => ({
      waiting: ask ? { ...state.waiting, [tabId]: ask } : without(state.waiting, tabId),
      // An agent that asks has not finished, nor failed.
      done: ask ? without(state.done, tabId) : state.done,
      failed: ask ? without(state.failed, tabId) : state.failed,
    })),
  // Work that finished did not fail, and the other way round: the last word counts.
  setDone: (tabId, at) =>
    set((state) => ({
      done: at === null ? without(state.done, tabId) : { ...state.done, [tabId]: at },
      failed: at === null ? state.failed : without(state.failed, tabId),
    })),
  setFailed: (tabId, at) =>
    set((state) => ({
      failed: at === null ? without(state.failed, tabId) : { ...state.failed, [tabId]: at },
      done: at === null ? state.done : without(state.done, tabId),
    })),
  markSeen: (tabId) =>
    set((state) => ({
      waiting: without(state.waiting, tabId),
      done: without(state.done, tabId),
      failed: without(state.failed, tabId),
    })),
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
      done: without(state.done, tabId),
      failed: without(state.failed, tabId),
      ducks: without(state.ducks, tabId),
      agents: without(state.agents, tabId),
      autopilot: without(state.autopilot, tabId),
      log: without(state.log, tabId),
    })),
}));

/**
 * One duck for all of `tabIds`, for a folded group: an agent that asks
 * comes first, then no internet, then the work, from when the first began,
 * then work that failed, then an agent that finished. It is bored only
 * when none of them asks, works, failed or finished, and sleeps only when
 * none of them is bored either, from the last thing that happened. `null`
 * when none has a duck.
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
    pick('offline', (a, b) => a < b) ??
    pick('working', (a, b) => a < b) ??
    pick('failed', (a, b) => a < b) ??
    pick('done', (a, b) => a < b) ??
    pick('bored', (a, b) => a > b) ??
    pick('asleep', (a, b) => a > b)
  );
}

/** Whether two ducks show the same thing: drawing it again would change nothing. */
export function sameDuck(a: Duck | null | undefined, b: Duck | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  if (a.kind === 'working' && b.kind === 'working' && a.by !== b.by) return false;
  if (a.kind === 'offline' && b.kind === 'offline' && a.busy !== b.busy) return false;
  return a.kind === b.kind && a.since === b.since;
}

/** How many of `tabIds` wait for the user. */
export function countWaiting(waiting: Record<number, unknown>, tabIds: number[]): number {
  return tabIds.filter((id) => id in waiting).length;
}

/** The number to show to the user, in words: «2 agentes esperan tu respuesta». */
export function waitingLabel(count: number): string {
  return count === 1
    ? tr('1 agente espera tu respuesta', '1 agent waits for your answer')
    : tr(`${count} agentes esperan tu respuesta`, `${count} agents wait for your answer`);
}

/** What the «:D» means, in words: «2 agentes terminaron». */
export function doneLabel(count: number): string {
  return count === 1
    ? tr('Un agente terminó: te toca escribir', 'An agent finished: your turn to write')
    : tr(`${count} agentes terminaron`, `${count} agents finished`);
}

/** What the «:(» means, in words: «2 terminales acabaron en un error». */
export function failedLabel(count: number): string {
  return count === 1
    ? tr('Acabó en un error: míralo', 'It ended in an error: have a look')
    : tr(`${count} terminales acabaron en un error`, `${count} terminals ended in an error`);
}

/**
 * Shorter than this, the work of an agent is not news: the user who sent
 * the message is still there, and a line that blinks is no work at all.
 */
export const DONE_AFTER_MS = 2_000;

/** An agent that rests this long after its work finished it: it was not only between two steps. */
export const DONE_CONFIRM_MS = 1_500;

/**
 * Whether an AI agent finished its work: it was working, for long enough,
 * and now rests, waiting for the user's next message. An agent that asks,
 * or that closed, has not finished.
 */
export function agentFinished(
  before: { state: 'working' | 'asking' | 'resting'; since: number } | null,
  now: 'working' | 'asking' | 'resting' | null,
  at: number,
): boolean {
  return before?.state === 'working' && now === 'resting' && at - before.since >= DONE_AFTER_MS;
}
