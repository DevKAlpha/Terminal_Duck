import { create } from 'zustand';
import {
  diagCheck,
  diagClear,
  diagFaults,
  diagSeen,
  onDiagFault,
  type Check,
  type Fault,
} from '../ipc';
import { locale, tr } from '../i18n';

/**
 * The log of the app and its history of faults, as «Registro y fallos»
 * shows them (see `term-diagnostics`). The red dot on `?` is `unseen`.
 */
interface DiagnosticsState {
  faults: Fault[];
  /** Errors the user has not looked at. Warnings do not count. */
  unseen: number;
  startupMs: number | null;
  /** Whether the log is kept on disk. */
  kept: boolean;
  /** What «Comprobar ahora» found, once it ran. */
  checks: Check[] | null;
  checking: boolean;
  /** Reads the history and listens for what comes next. Once. */
  load: () => Promise<void>;
  /** Reads the history again. */
  refresh: () => Promise<void>;
  /** The user looked at the faults. */
  markSeen: () => Promise<void>;
  check: () => Promise<void>;
  clear: () => Promise<void>;
}

let listening = false;

export const useDiagnostics = create<DiagnosticsState>((set, get) => ({
  faults: [],
  unseen: 0,
  startupMs: null,
  kept: true,
  checks: null,
  checking: false,

  load: async () => {
    if (!listening) {
      listening = true;
      try {
        await onDiagFault((fault, unseen) =>
          set((state) => ({ faults: withFault(state.faults, fault), unseen })),
        );
      } catch {
        listening = false;
      }
    }
    await get().refresh();
  },

  refresh: async () => {
    try {
      const list = await diagFaults();
      set({
        faults: list.faults,
        unseen: list.unseen,
        startupMs: list.startup_ms,
        kept: list.kept,
      });
    } catch {
      // The log is a help: the terminal works without it.
    }
  },

  markSeen: async () => {
    if (get().faults.every((fault) => fault.seen)) return;
    try {
      await diagSeen();
      set((state) => ({
        unseen: 0,
        faults: state.faults.map((fault) => ({ ...fault, seen: true })),
      }));
    } catch {
      // Seen or not, the list is the same.
    }
  },

  check: async () => {
    set({ checking: true });
    try {
      set({ checks: await diagCheck() });
    } catch (error) {
      set({
        checks: [
          {
            id: 'check',
            label: tr('Comprobación', 'Check'),
            verdict: 'error',
            detail: String(error),
          },
        ],
      });
    } finally {
      set({ checking: false });
    }
  },

  clear: async () => {
    try {
      await diagClear();
      set({ faults: [], unseen: 0, checks: null });
    } catch {
      // Nothing was cleared: the list stays as it was.
    }
  },
}));

/** Two events are the same fault when the history says so: same area, code and first time. */
export const faultKey = (fault: Fault) => `${fault.area}/${fault.code}/${fault.first_seen}`;

/** `faults` with `fault` as it is now, first. */
export function withFault(faults: Fault[], fault: Fault): Fault[] {
  const key = faultKey(fault);
  return [fault, ...faults.filter((item) => faultKey(item) !== key)];
}

/** What happened, in words, by area and code. */
const TEXTS: Record<string, string> = {
  'panic/crash': 'La app se cerró de golpe',
  'pty/spawn_failed': 'Un shell no se pudo abrir',
  'pty/exited_early': 'Un shell se cerró solo nada más abrirse',
  'perf/slow_spawn': 'Un shell tardó en abrirse',
  'perf/slow_start': 'La ventana tardó en abrirse',
  'perf/slow_ipc': 'Una operación fue lenta',
  'config/unreadable': 'La configuración no se pudo leer',
  'config/invalid': 'La configuración tenía un error',
  'config/no_reload': 'La configuración no se recarga al guardarla',
  'workspace/unreadable': 'Los proyectos guardados no se pudieron leer',
  'history/unreadable': 'El historial de comandos no se pudo leer',
  'history/not_saved': 'El historial de comandos no se guardó',
  'session/unreadable': 'La última sesión no se pudo leer',
  'shell/none_found': 'No se encontró ningún shell',
  'shell/no_prompt_marks': 'Faltan las marcas del prompt de algunos shells',
  'data/not_tidied': 'Los datos de una versión anterior no se movieron',
  'update/not_installed': 'Una versión nueva no se instaló',
  'browser/pipe_stopped': 'El navegador para agentes dejó de escuchar',
  'ui/error': 'Un error en la ventana',
  'ui/unhandled_rejection': 'Un error en la ventana',
  'ui/render_crash': 'La ventana dejó de dibujarse',
};
const TEXTS_EN: Record<string, string> = {
  'panic/crash': 'The app closed suddenly',
  'pty/spawn_failed': 'A shell could not open',
  'pty/exited_early': 'A shell closed by itself right after opening',
  'perf/slow_spawn': 'A shell took long to open',
  'perf/slow_start': 'The window took long to open',
  'perf/slow_ipc': 'An operation was slow',
  'config/unreadable': 'The settings could not be read',
  'config/invalid': 'The settings had an error',
  'config/no_reload': 'The settings do not reload when saved',
  'workspace/unreadable': 'The saved projects could not be read',
  'history/unreadable': 'The history of commands could not be read',
  'history/not_saved': 'The history of commands was not saved',
  'session/unreadable': 'The last session could not be read',
  'shell/none_found': 'No shell was found',
  'shell/no_prompt_marks': 'The prompt marks of some shells are missing',
  'data/not_tidied': 'The data of an earlier version was not moved',
  'update/not_installed': 'A new version was not installed',
  'browser/pipe_stopped': 'The browser for agents stopped listening',
  'ui/error': 'An error in the window',
  'ui/unhandled_rejection': 'An error in the window',
  'ui/render_crash': 'The window stopped drawing',
};

export function faultText(fault: Pick<Fault, 'area' | 'code'>): string {
  const known = tr(TEXTS, TEXTS_EN)[`${fault.area}/${fault.code}`];
  if (known) return known;
  if (fault.area === 'ipc')
    return tr(
      `Falló una orden de la ventana (${fault.code})`,
      `An order of the window failed (${fault.code})`,
    );
  return `${fault.area}/${fault.code}`;
}

/** «1 vez», «3 veces». */
export const timesText = (count: number) =>
  count === 1 ? tr('1 vez', 'once') : tr(`${count} veces`, `${count} times`);

/** A moment of the history in the user's own time: «24/12/26, 23:40». */
export function whenText(ms: number, inLocale = locale()): string {
  return new Date(ms).toLocaleString(inLocale, { dateStyle: 'short', timeStyle: 'short' });
}
