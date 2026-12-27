import { tr } from './i18n';
/**
 * Which calls to the Rust side deserve a line in the log of the app: one
 * that failed when failing is not a normal answer, and one that was slow
 * when it should not be. Pure: `ipc.ts` measures, this decides.
 */

/** A call slower than this is written down, in ms. */
export const SLOW_CALL_MS = 1000;

/** What the window writes to the log (see `diag_record`). */
export interface DiagEvent {
  level: 'info' | 'warn' | 'error';
  area: 'ui' | 'ipc' | 'perf';
  code: string;
  message: string;
}

/** The log's own commands: writing down their failures would loop. */
const OWN = /^diag_/;

/**
 * Commands that answer with an error as a normal answer (a file that is
 * gone, a picture that is not one, a server that does not answer), or
 * whose failure the Rust side writes down itself.
 */
const FAILING_IS_AN_ANSWER = new Set([
  'read_background',
  'open_folder',
  'reveal_path',
  'image_preview',
  'clipboard_paste',
  'code_read',
  'code_watch',
  'extensions_probe',
  'extensions_vulns',
  'extensions_reveal',
  'update_install_now',
  'pty_spawn',
  'pty_write',
  'pty_resize',
]);

/**
 * Commands slow by design: they wait for the user, for the network or for
 * other programs to answer. `pty_spawn` is timed on the Rust side.
 */
const SLOW_BY_DESIGN = new Set([
  'pick_folder',
  'autopilot_choose',
  'apply_template',
  'extensions_probe',
  'extensions_vulns',
  'update_install_now',
  'agent_browser_set',
  'list_tools',
  'list_agents',
  'list_programs',
  'ssh_status',
  'notify_user',
  'pty_spawn',
]);

/** The pages of the side panel's browser load from the network. */
const SLOW_PREFIXES = ['browser_'];

/**
 * What to write about a call to `command` that took `ms` and failed with
 * `error` (`undefined` when it worked), or `null` for nothing.
 */
export function callNote(command: string, ms: number, error?: unknown): DiagEvent | null {
  if (OWN.test(command)) return null;
  if (error !== undefined) {
    if (FAILING_IS_AN_ANSWER.has(command) || command.startsWith('browser_')) return null;
    return {
      level: 'error',
      area: 'ipc',
      code: command,
      message: `${command}: ${describeError(error)}`,
    };
  }
  if (ms <= SLOW_CALL_MS) return null;
  if (SLOW_BY_DESIGN.has(command) || SLOW_PREFIXES.some((prefix) => command.startsWith(prefix))) {
    return null;
  }
  return {
    level: 'warn',
    area: 'perf',
    code: 'slow_ipc',
    message: tr(`${command} tardó ${Math.round(ms)} ms.`, `${command} took ${Math.round(ms)} ms.`),
  };
}

/** An error as one short text: its kind, its message and where it was thrown. */
export function describeError(error: unknown): string {
  if (error instanceof Error) {
    const stack = (error.stack ?? '')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('at ') || line.includes('@'))
      .slice(0, 6);
    const head = `${error.name}: ${error.message}`;
    return (stack.length ? `${head} | ${stack.join(' | ')}` : head).slice(0, 2000);
  }
  if (typeof error === 'string') return error.slice(0, 2000);
  try {
    return JSON.stringify(error).slice(0, 2000);
  } catch {
    return String(error).slice(0, 2000);
  }
}

/** Errors of the window that say nothing about the app. */
export function isNoise(message: string): boolean {
  return (
    message.startsWith('ResizeObserver loop') ||
    message === 'Script error.' ||
    message.includes('ResizeObserver loop completed')
  );
}
