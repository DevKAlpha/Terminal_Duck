import { create } from 'zustand';
import { busyDuck, type Duck } from './attention';
import type { Project, Tab, TerminalSet } from './tabs';
import { AGENT_COLOURS } from './agentTint';
import { AGENT_NAMES } from './permissions';
import { tr } from '../i18n';

/**
 * Terminals that work together. An AI agent in one terminal asks, through
 * the tools of the app (see `crates/team` and `src-tauri/src/team.rs`), for
 * the list of terminals, what one shows, to send a message to the agent of
 * another, or to open a new one with a task. The window answers here.
 *
 * A message is typed in the prompt of the other agent, as a paste and an
 * Enter, when that agent is free: not working, not asking the user, and
 * with nobody typing in it. Until then it waits in a queue of its own. So it
 * works with any agent, whatever the harness: it is what the user would
 * type. The answer comes back the same way.
 *
 * When a message goes, a small duck with a letter flies from one terminal
 * to the other (see `TeamFlight`), and both show they work together while
 * they keep at it.
 */

/** What a terminal is at, for the other agents. */
export type TeamState = 'working' | 'asking' | 'free' | 'shell';

/** One terminal, as an agent sees it in `terminals_list`. */
export interface RosterEntry {
  id: number;
  name: string;
  project?: string;
  set?: string;
  folder?: string;
  /** The program of its AI agent: `claude`, `codex`… */
  agent?: string;
  state: TeamState;
  /** The terminal of the agent that asks. */
  you?: true;
}

/** A message waiting for its agent, already written as it will be typed. */
export interface Message {
  from: number;
  text: string;
  at: number;
}

/** A duck with a letter on its way, from one tab to another. */
export interface Flight {
  id: number;
  from: number;
  to: number;
  at: number;
}

/** Messages that may wait for one terminal: more means agents in a loop. */
export const QUEUE_MAX = 20;
/** How long after their last message two terminals still count as working together. */
export const TOGETHER_MS = 10 * 60_000;
/** Nobody typed in a terminal for this long before a message is typed in it. */
export const QUIET_MS = 3000;
/** How often a waiting message tries again. */
export const RETRY_MS = 500;
/** How long the duck flies. */
export const FLIGHT_MS = 900;

/** What an agent's terminal shows the other agents: its duck says it. */
export function stateOf(agent: string | null | undefined, duck: Duck | undefined): TeamState {
  if (!agent) return 'shell';
  if (busyDuck(duck)) return 'working';
  if (duck?.kind === 'asking') return 'asking';
  return 'free';
}

/** What the window knows of its terminals, for `rosterOf`. */
export interface RosterSources {
  tabs: Tab[];
  projects: Project[];
  sets: TerminalSet[];
  /** The name each tab shows. */
  names: Record<number, string>;
  /** The AI agent open in each tab, by program. */
  agents: Record<number, string>;
  ducks: Record<number, Duck>;
  /** The folder each terminal works in, in full. */
  folders: Record<number, string>;
}

/** Every terminal of the window, as the agents see them; `caller` is marked. */
export function rosterOf(sources: RosterSources, caller: number | null): RosterEntry[] {
  return sources.tabs.map((tab) => {
    const agent = sources.agents[tab.id];
    const project = sources.projects.find((item) => item.id === tab.projectId)?.name;
    const set = sources.sets.find((item) => item.id === tab.setId)?.name;
    const folder = sources.folders[tab.id];
    return {
      id: tab.id,
      name: sources.names[tab.id] ?? tab.title,
      ...(project ? { project } : {}),
      ...(set ? { set } : {}),
      ...(folder ? { folder } : {}),
      ...(agent ? { agent } : {}),
      state: stateOf(agent, sources.ducks[tab.id]),
      ...(tab.id === caller ? { you: true as const } : {}),
    };
  });
}

/** The key of a pair of terminals, the same both ways. */
export const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** The two terminals of a pair key. */
export const pairOf = (key: string): [number, number] =>
  key.split('-').map(Number) as [number, number];

/** Where a message comes from, for the agent that gets it. */
export interface Sender {
  id: number;
  name: string;
  /** The set it is in, if any. */
  set: string | null;
}

/**
 * The text typed for the other agent: who sends it, the message, and how
 * to answer. In the language of the window: the other agent answers in it.
 * A task (from `terminal_open`) says so.
 */
export function messageText(from: Sender, text: string, task = false): string {
  const where = from.set
    ? tr(`«${from.name}», conjunto «${from.set}»`, `«${from.name}», set «${from.set}»`)
    : `«${from.name}»`;
  const head = task
    ? tr(
        `Tarea de la terminal ${from.id} (${where}), por Terminal_Duck:`,
        `Task from terminal ${from.id} (${where}), by Terminal_Duck:`,
      )
    : tr(
        `Mensaje de la terminal ${from.id} (${where}), por Terminal_Duck:`,
        `Message from terminal ${from.id} (${where}), by Terminal_Duck:`,
      );
  const reply = task
    ? tr(
        `(Cuando acabes, o si necesitas algo, usa terminal_send con to: ${from.id}.)`,
        `(When you finish, or if you need something, use terminal_send with to: ${from.id}.)`,
      )
    : tr(
        `(Para responder, usa terminal_send con to: ${from.id}.)`,
        `(To answer, use terminal_send with to: ${from.id}.)`,
      );
  return `${head} ${text.trim()}\n${reply}`;
}

/** What a terminal pane says about itself when a message wants to go in. */
export interface Readiness {
  /** The program of its AI agent, `null` without one. */
  agent: string | null;
  /** What the agent is at, by its screen. */
  state: 'working' | 'asking' | 'resting' | null;
  /** Time since the user last typed in it. */
  typedAgo: number;
  /** Whether the box the user writes in is empty; `null` when it cannot be told. */
  boxEmpty: boolean | null;
}

/** Whether a message can be typed in a terminal now. */
export function canDeliver(ready: Readiness): boolean {
  return (
    ready.agent !== null &&
    ready.agent in AGENT_COLOURS &&
    ready.state === 'resting' &&
    ready.typedAgo >= QUIET_MS &&
    ready.boxEmpty !== false
  );
}

/**
 * What a terminal pane does for the others: read what it shows, and type a
 * message in it when its agent can take it (`false` when not now).
 */
export interface TeamPane {
  read: (lines: number) => string[];
  deliver: (text: string) => boolean;
}

const panes = new Map<number, TeamPane>();

/** Registers the pane of tab `tabId`. Returns a function that removes it. */
export function registerTeamPane(tabId: number, pane: TeamPane): () => void {
  panes.set(tabId, pane);
  return () => {
    if (panes.get(tabId) === pane) panes.delete(tabId);
  };
}

/** The last `lines` lines terminal `tabId` shows, without the empty ones at the end. */
export function readPane(tabId: number, lines: number): string[] | null {
  const pane = panes.get(tabId);
  if (!pane) return null;
  const rows = pane.read(lines).map((row) => row.trimEnd());
  while (rows.length > 0 && rows[rows.length - 1] === '') rows.pop();
  return rows;
}

interface TeamStore {
  /** The messages waiting for each terminal, oldest first. */
  queues: Record<number, Message[]>;
  /** When each pair of terminals last sent a message, by `pairKey`. */
  pairs: Record<string, number>;
  /** Pairs the user stopped: no message goes between them. */
  paused: string[];
  /** Ducks on their way. */
  flights: Flight[];
  /** Puts a message in the queue of `to`. `false` when it is full. */
  enqueue: (to: number, message: Message) => boolean;
  /** The first message of `to` went in: it leaves the queue, and a duck flies. */
  delivered: (to: number, now: number) => void;
  /** A duck arrived. */
  landed: (id: number) => void;
  /** Terminal `tabId` closed: its messages and pairs go. */
  forget: (tabId: number) => void;
  /** Stops the messages between two terminals, or lets them go again. */
  togglePause: (a: number, b: number) => void;
}

let nextFlight = 1;

export const useTeam = create<TeamStore>((set, get) => ({
  queues: {},
  pairs: {},
  paused: [],
  flights: [],

  enqueue: (to, message) => {
    const queue = get().queues[to] ?? [];
    if (queue.length >= QUEUE_MAX) return false;
    set((state) => ({ queues: { ...state.queues, [to]: [...queue, message] } }));
    return true;
  },

  delivered: (to, now) =>
    set((state) => {
      const [first, ...rest] = state.queues[to] ?? [];
      if (!first) return state;
      const queues = { ...state.queues };
      if (rest.length > 0) queues[to] = rest;
      else delete queues[to];
      const flight = { id: nextFlight++, from: first.from, to, at: now };
      return {
        queues,
        pairs: { ...state.pairs, [pairKey(first.from, to)]: now },
        flights: [...state.flights, flight],
      };
    }),

  landed: (id) => set((state) => ({ flights: state.flights.filter((flight) => flight.id !== id) })),

  forget: (tabId) =>
    set((state) => {
      const queues: Record<number, Message[]> = {};
      for (const [to, queue] of Object.entries(state.queues)) {
        if (Number(to) === tabId) continue;
        const left = queue.filter((message) => message.from !== tabId);
        if (left.length > 0) queues[Number(to)] = left;
      }
      const involves = (key: string) => pairOf(key).includes(tabId);
      return {
        queues,
        pairs: Object.fromEntries(Object.entries(state.pairs).filter(([key]) => !involves(key))),
        paused: state.paused.filter((key) => !involves(key)),
        flights: state.flights.filter((flight) => flight.from !== tabId && flight.to !== tabId),
      };
    }),

  togglePause: (a, b) =>
    set((state) => {
      const key = pairKey(a, b);
      if (state.paused.includes(key)) {
        return { paused: state.paused.filter((other) => other !== key) };
      }
      // What was waiting between them does not go either.
      const queues: Record<number, Message[]> = {};
      for (const [to, queue] of Object.entries(state.queues)) {
        const left = queue.filter((message) => pairKey(message.from, Number(to)) !== key);
        if (left.length > 0) queues[Number(to)] = left;
      }
      return { paused: [...state.paused, key], queues };
    }),
}));

/**
 * The terminals `tabId` works with now: a message between them in the last
 * `TOGETHER_MS` while one of the two is at work, or a pair the user stopped
 * (so it can be let go again). Newest first.
 */
export function partnersOf(
  pairs: Record<string, number>,
  paused: string[],
  tabId: number,
  now: number,
  busy: (id: number) => boolean,
): number[] {
  const found = new Map<number, number>();
  for (const [key, at] of Object.entries(pairs)) {
    const [a, b] = pairOf(key);
    if (a !== tabId && b !== tabId) continue;
    const other = a === tabId ? b : a;
    if (now - at < TOGETHER_MS && (busy(a) || busy(b))) found.set(other, at);
  }
  for (const key of paused) {
    const [a, b] = pairOf(key);
    if (a !== tabId && b !== tabId) continue;
    const other = a === tabId ? b : a;
    if (!found.has(other)) found.set(other, Infinity);
  }
  return [...found.entries()].sort((x, y) => y[1] - x[1]).map(([id]) => id);
}

/**
 * Tries each waiting message once: the first of each queue goes in if its
 * terminal can take it. Returns how many went.
 */
export function pump(now = Date.now()): number {
  let sent = 0;
  for (const [to, queue] of Object.entries(useTeam.getState().queues)) {
    const target = Number(to);
    const first = queue[0];
    const pane = panes.get(target);
    if (!first || !pane) continue;
    if (pane.deliver(first.text)) {
      useTeam.getState().delivered(target, now);
      sent++;
    }
  }
  return sent;
}

let timer: ReturnType<typeof setInterval> | null = null;

/** Keeps trying the waiting messages while there are some. */
function keepPumping() {
  if (timer !== null) return;
  timer = setInterval(() => {
    pump();
    if (Object.keys(useTeam.getState().queues).length === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }, RETRY_MS);
}

/** A request of an agent, from `src-tauri/src/team.rs`. */
export interface TeamAsk {
  ask: number;
  kind: 'list' | 'send' | 'read' | 'open';
  /** The session of the terminal whose agent asks. */
  from: number;
  args: Record<string, unknown>;
}

/** The window's side of the requests: what the store cannot know by itself. */
export interface TeamWorld {
  /** The tab of a session, `null` when none. */
  tabOfSession: (session: number) => number | null;
  /** Every terminal, as the agents see them, `caller` marked. */
  roster: (caller: number) => RosterEntry[];
  /** Opens a terminal with `agent` (its program) next to `caller`. Its id, or why not. */
  open: (caller: number, agent: string | null, name: string | null) => number | string;
  now: () => number;
}

/** What the window answers: a value for the agent, or why it cannot be done. */
export type TeamReply = { ok: true; value: unknown } | { ok: false; value: string };

const fail = (value: string): TeamReply => ({ ok: false, value });

/** Answers a request of an agent. The texts are for the agent: in English. */
export function answerAsk(ask: TeamAsk, world: TeamWorld): TeamReply {
  const caller = world.tabOfSession(ask.from);
  if (caller === null) {
    return fail('Your terminal is not one the window knows. Restart the agent in Terminal_Duck.');
  }
  const roster = world.roster(caller);
  const me = roster.find((entry) => entry.id === caller);
  const sender = (): Sender => ({
    id: caller,
    name: me?.name ?? `#${caller}`,
    set: me?.set ?? null,
  });
  const target = (id: unknown) => roster.find((entry) => entry.id === Number(id));
  switch (ask.kind) {
    case 'list':
      return { ok: true, value: roster };
    case 'read': {
      const entry = target(ask.args.id);
      if (!entry)
        return fail(`There is no terminal ${String(ask.args.id)}. terminals_list shows them.`);
      const rows = readPane(entry.id, Number(ask.args.lines) || 60);
      if (rows === null) return fail(`Terminal ${entry.id} has not started yet.`);
      return { ok: true, value: rows };
    }
    case 'send': {
      const entry = target(ask.args.to);
      const text = String(ask.args.text ?? '');
      if (!entry)
        return fail(`There is no terminal ${String(ask.args.to)}. terminals_list shows them.`);
      if (entry.id === caller) return fail('That is your own terminal.');
      if (!entry.agent) {
        return fail(
          `Terminal ${entry.id} runs no AI agent, only a shell: it cannot get messages. Read it with terminal_read.`,
        );
      }
      if (useTeam.getState().paused.includes(pairKey(caller, entry.id))) {
        return fail(
          `The user stopped the messages between your terminal and terminal ${entry.id}.`,
        );
      }
      const message = { from: caller, text: messageText(sender(), text), at: world.now() };
      if (!useTeam.getState().enqueue(entry.id, message)) {
        return fail(
          `Terminal ${entry.id} has ${QUEUE_MAX} messages waiting. Wait for its answers.`,
        );
      }
      const waiting = (useTeam.getState().queues[entry.id] ?? []).length;
      if (waiting === 1 && pump(world.now()) > 0 && !useTeam.getState().queues[entry.id]) {
        return { ok: true, value: `Delivered to terminal ${entry.id}.` };
      }
      keepPumping();
      return {
        ok: true,
        value: `Queued for terminal ${entry.id} (${entry.state}${waiting > 1 ? `, ${waiting} waiting` : ''}): its agent gets it as soon as it is free.`,
      };
    }
    case 'open': {
      const agent = typeof ask.args.agent === 'string' ? ask.args.agent : (me?.agent ?? null);
      const name = typeof ask.args.name === 'string' ? ask.args.name : null;
      const task = String(ask.args.task ?? '');
      const opened = world.open(caller, agent, name);
      if (typeof opened === 'string') return fail(opened);
      useTeam.getState().enqueue(opened, {
        from: caller,
        text: messageText(sender(), task, true),
        at: world.now(),
      });
      keepPumping();
      return { ok: true, value: opened };
    }
  }
}

/** The name of an agent for people, from its program. */
export const agentName = (program: string) => AGENT_NAMES[program] ?? program;

/** A box on screen, as `getBoundingClientRect` gives it. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Where the duck flies from and to: between the two tabs when both are in
 * sight, else between the two cards of the sidebar, else nowhere (the
 * marks say it). Centres of the boxes.
 */
export function flightEnds(
  tabs: [Box | null, Box | null],
  rows: [Box | null, Box | null],
): { from: [number, number]; to: [number, number] } | null {
  const centre = (box: Box): [number, number] => [
    box.left + box.width / 2,
    box.top + box.height / 2,
  ];
  const [a, b] = tabs[0] && tabs[1] ? tabs : rows[0] && rows[1] ? rows : [null, null];
  return a && b ? { from: centre(a), to: centre(b) } : null;
}
