import { create } from 'zustand';
import type { PermissionRequest } from './permissions';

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
 * A terminal at work: a command that takes a while, or an AI agent that
 * thinks or uses its tools. `since` is `Date.now()` when it began.
 */
export interface Work {
  since: number;
  by: 'command' | 'agent';
}

/** How many decisions each terminal's log keeps. */
export const LOG_SIZE = 30;

interface AttentionState {
  /**
   * Terminals whose agent waits for the user's permission, by tab id, and
   * the user has not seen it yet: what the numbers count.
   */
  waiting: Record<number, PermissionRequest>;
  /** Terminals at work, by tab id: the duck swims in their tab. */
  working: Record<number, Work>;
  /** Terminals with the autopilot on, by tab id. */
  autopilot: Record<number, boolean>;
  /** What the autopilot of each terminal decided, newest last. */
  log: Record<number, AutopilotEntry[]>;
  setWaiting: (tabId: number, request: PermissionRequest | null) => void;
  /**
   * The user is looking at the terminal: its request stops counting. The
   * agent may still wait; a new request counts again.
   */
  markSeen: (tabId: number) => void;
  /** The terminal began to work, or (`null`) stopped. */
  setWorking: (tabId: number, work: Work | null) => void;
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
 * Which terminals need the user (an agent waits for permission), which are
 * at work and which have the autopilot on. The terminal panes write it; the tabs, the
 * sidebar and the taskbar show it.
 */
export const useAttention = create<AttentionState>((set) => ({
  waiting: {},
  working: {},
  autopilot: {},
  log: {},
  setWaiting: (tabId, request) =>
    set((state) => ({
      waiting: request ? { ...state.waiting, [tabId]: request } : without(state.waiting, tabId),
    })),
  markSeen: (tabId) => set((state) => ({ waiting: without(state.waiting, tabId) })),
  setWorking: (tabId, work) =>
    set((state) => ({
      working: work ? { ...state.working, [tabId]: work } : without(state.working, tabId),
    })),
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
      working: without(state.working, tabId),
      autopilot: without(state.autopilot, tabId),
      log: without(state.log, tabId),
    })),
}));

/**
 * Since when the first of `tabIds` that works has been at it, or `null`
 * when none works: for a folded group, one duck for all of them.
 */
export function earliestWork(working: Record<number, Work>, tabIds: number[]): number | null {
  const times = tabIds.flatMap((id) => (working[id] ? [working[id].since] : []));
  return times.length > 0 ? Math.min(...times) : null;
}

/** How many of `tabIds` wait for the user. */
export function countWaiting(waiting: Record<number, unknown>, tabIds: number[]): number {
  return tabIds.filter((id) => id in waiting).length;
}

/** The number to show to the user, in words: «2 agentes esperan tu permiso». */
export function waitingLabel(count: number): string {
  return count === 1 ? '1 agente espera tu permiso' : `${count} agentes esperan tu permiso`;
}
