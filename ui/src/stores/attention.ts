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

/** How many decisions each terminal's log keeps. */
export const LOG_SIZE = 30;

interface AttentionState {
  /**
   * Terminals whose agent waits for the user's permission, by tab id, and
   * the user has not seen it yet: what the numbers count.
   */
  waiting: Record<number, PermissionRequest>;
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
 * Which terminals need the user (an agent waits for permission) and which
 * have the autopilot on. The terminal panes write it; the tabs, the
 * sidebar and the taskbar show it.
 */
export const useAttention = create<AttentionState>((set) => ({
  waiting: {},
  autopilot: {},
  log: {},
  setWaiting: (tabId, request) =>
    set((state) => ({
      waiting: request ? { ...state.waiting, [tabId]: request } : without(state.waiting, tabId),
    })),
  markSeen: (tabId) => set((state) => ({ waiting: without(state.waiting, tabId) })),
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
      autopilot: without(state.autopilot, tabId),
      log: without(state.log, tabId),
    })),
}));

/** How many of `tabIds` wait for the user. */
export function countWaiting(waiting: Record<number, unknown>, tabIds: number[]): number {
  return tabIds.filter((id) => id in waiting).length;
}

/** The number to show to the user, in words: «2 agentes esperan tu permiso». */
export function waitingLabel(count: number): string {
  return count === 1 ? '1 agente espera tu permiso' : `${count} agentes esperan tu permiso`;
}
