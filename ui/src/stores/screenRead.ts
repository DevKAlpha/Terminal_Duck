/**
 * When the screen of an AI agent is read for a request for permission (see
 * `stores/permissions`), and when what it reads counts.
 *
 * The screen is read once the agent's output pauses, so a question is read
 * whole. But an agent at work draws all the time (a spinner, a clock): it
 * may never pause long enough. So the output is never left unread for more
 * than a moment, pause or not.
 *
 * A screen read in the middle of a redraw can show half a question, or none.
 * So a change counts once the screen reads the same twice: a question that
 * shows up, and one that goes. Pure functions: the terminal pane keeps the
 * timer.
 */

/** The pause in an agent's output that is waited for before reading its screen. */
export const SETTLE_MS = 150;
/** The longest an agent's output stays unread, even if it never pauses. */
export const SETTLE_MAX_MS = 600;
/** Time before a change seen once is read again, to be sure of it. */
export const CONFIRM_MS = 250;

/**
 * How long to wait before reading, now that more output came: until the
 * output pauses, but no later than `SETTLE_MAX_MS` after the oldest output
 * not read yet (`oldestUnread`, same clock as `now`).
 */
export function readDelay(oldestUnread: number, now: number): number {
  return Math.max(0, Math.min(SETTLE_MS, oldestUnread + SETTLE_MAX_MS - now));
}

/** What the screen showed: the request that counts, and a change seen once. */
export interface Sighting {
  /** The id of the request that counts, `null` for none. */
  shown: string | null;
  /** A different id read once (`null`: no request), waiting to be read again. */
  pending?: string | null;
}

/**
 * What a reading of the screen (`id`, `null` for no request) means: the
 * same as before, a change to read again before it counts, or a change that
 * counts now.
 */
export function sight(
  before: Sighting,
  id: string | null,
): { now: Sighting; verdict: 'same' | 'again' | 'changed' } {
  if (id === before.shown) return { now: { shown: before.shown }, verdict: 'same' };
  if (before.pending !== id) return { now: { shown: before.shown, pending: id }, verdict: 'again' };
  return { now: { shown: id }, verdict: 'changed' };
}
