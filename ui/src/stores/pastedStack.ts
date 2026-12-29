/**
 * The pictures pasted or dropped into a terminal, shown over it for a short
 * while: each paste is one card, the newest first. They pile up like
 * cards of a deck and go on their own after a few seconds, with the next
 * command, or with their ×.
 */

/** One paste: its pictures, and where they went. */
export interface Pasted {
  id: number;
  paths: string[];
  /** Where they went: attached to an agent, or written as paths. */
  note: string;
  /** When its time started, as `Date.now()`. */
  at: number;
}

/** How long a card stays, unless the pointer is on the pile. */
export const PASTED_FOR_MS = 5000;
/** How long a card takes to leave. */
export const PASTED_LEAVE_MS = 300;
/** The most cards on the pile: older ones give way. */
export const MAX_PASTED = 5;

let lastId = 0;

/** The pile with a new paste on top. */
export function addPasted(stack: Pasted[], paths: string[], note: string, now: number): Pasted[] {
  return [{ id: ++lastId, paths, note, at: now }, ...stack].slice(0, MAX_PASTED);
}

/** The pile without the cards `ids`. */
export function removePasted(stack: Pasted[], ids: number[]): Pasted[] {
  return stack.filter((item) => !ids.includes(item.id));
}

/** The cards whose time is up at `now`. */
export function duePasted(stack: Pasted[], now: number): number[] {
  return stack.filter((item) => item.at + PASTED_FOR_MS <= now).map((item) => item.id);
}

/** When the next card is due, or `null` with none. */
export function nextDue(stack: Pasted[]): number | null {
  return stack.length === 0 ? null : Math.min(...stack.map((item) => item.at + PASTED_FOR_MS));
}

/**
 * The pile after the pointer leaves it: every card has its whole time
 * again, so none goes while the user looks at it.
 */
export function restartPasted(stack: Pasted[], now: number): Pasted[] {
  return stack.map((item) => ({ ...item, at: now }));
}
