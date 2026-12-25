/**
 * Errors of the window that nothing caught go to the log of the app (see
 * `term-diagnostics`): the user can find them in «Registro y fallos» and
 * share them. The same error again within a few seconds is written once.
 */
import { diagRecord } from './ipc';
import { describeError, isNoise } from './ipcWatch';

/** The same message is written again only after this long, in ms. */
const AGAIN_AFTER_MS = 10_000;
const lastWritten = new Map<string, number>();

/** Writes `error`, met in the window, as `code` of the area `ui`. */
export function recordWindowError(code: string, error: unknown): void {
  const message = describeError(error);
  if (isNoise(message)) return;
  const now = Date.now();
  const last = lastWritten.get(message);
  if (last !== undefined && now - last < AGAIN_AFTER_MS) return;
  lastWritten.set(message, now);
  if (lastWritten.size > 50) lastWritten.delete(lastWritten.keys().next().value!);
  diagRecord({ level: 'error', area: 'ui', code, message });
}

/** Starts listening for the errors nothing caught. */
export function watchErrors(): void {
  window.addEventListener('error', (event) => {
    recordWindowError('error', event.error ?? event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    // A command of the Rust side that failed comes as a plain text, and
    // `ipc.ts` already decided whether it deserves a line.
    if (typeof event.reason === 'string') return;
    recordWindowError('unhandled_rejection', event.reason);
  });
}
