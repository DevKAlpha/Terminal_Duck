/**
 * The keyboard shortcuts: what each action is, its keys from the factory,
 * the keys the user chose instead (`[shortcuts]` in the configuration), and
 * how a key press is recognised. Pure functions: the window and the
 * terminal ask here what a key means; the list of shortcuts (F1) shows and
 * changes it.
 *
 * Out of the factory, almost all of them are Ctrl+Shift+letter. A terminal
 * cannot send those combinations to a shell, so none takes a key away from
 * a program. The user may choose others; the list warns when a choice
 * takes a key a shell or an agent uses.
 */

import { tr } from '../i18n';

/** What a shortcut asks the app to do. */
export type ShortcutId =
  | 'new-tab'
  | 'close-tab'
  | 'rename-tab'
  | 'next-tab'
  | 'previous-tab'
  | 'move-tab-left'
  | 'move-tab-right'
  | 'go-to-tab'
  | 'new-tab-menu'
  | 'next-project'
  | 'previous-project'
  | 'new-project'
  | 'toggle-sidebar'
  | 'toggle-split'
  | 'toggle-side-panel'
  | 'other-half'
  | 'grow-left'
  | 'grow-right'
  | 'fullscreen'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-reset'
  | 'templates-menu'
  | 'open-config'
  | 'open-folder'
  | 'remote-menu'
  | 'autopilot'
  | 'show-folded'
  | 'help'
  | 'copy'
  | 'paste'
  | 'accept-suggestion'
  | 'apply-fix'
  | 'newline';

/** A recognised key press. `index` is the tab asked for by `go-to-tab`, from 0. */
export interface ShortcutHit {
  id: ShortcutId;
  index?: number;
}

/** The parts of a keyboard event this module reads. */
export interface KeyLike {
  key: string;
  /** The physical key (`KeyB`, `Digit1`), when known: the letter whatever the layout. */
  code?: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

/** A key combination. `key` is lower case (`t`, `f1`, `tab`, `arrowdown`, `+`), or `1-9`. */
export interface Combo {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  meta: boolean;
  key: string;
}

/** One action, as the list of shortcuts shows it. */
export interface ShortcutAction {
  id: ShortcutId;
  what: string;
  group: string;
  /** The keys out of the factory. */
  defaults: string[];
  /**
   * `app`: the window does it, from anywhere. `edit`: the terminal does it
   * while it has the keyboard (copy, paste, the help while typing).
   */
  scope: 'app' | 'edit';
}

export const GROUPS = [
  'Terminales y proyectos',
  'Vista',
  'Aspecto, archivos y otros equipos',
  'Al escribir',
];
const GROUPS_EN = [
  'Terminals and projects',
  'View',
  'Look, files and other computers',
  'While typing',
];

/** The name of a group of `GROUPS` in the language of the window. */
export const groupText = (group: string): string =>
  tr(group, GROUPS_EN[GROUPS.indexOf(group)] ?? group);

const [TERMINALS, VIEW, OTHERS, TYPING] = GROUPS as [string, string, string, string];

/** Every action that has a shortcut, in the order of the list. */
export const ACTIONS: readonly ShortcutAction[] = [
  {
    id: 'new-tab',
    get what() {
      return tr('Nueva terminal', 'New terminal');
    },
    group: TERMINALS,
    defaults: ['Ctrl+Shift+T'],
    scope: 'app',
  },
  {
    id: 'new-tab-menu',
    get what() {
      return tr(
        'Menú de terminal nueva: elegir shell o agente de IA',
        'New terminal menu: choose a shell or an AI agent',
      );
    },
    group: TERMINALS,
    defaults: ['Ctrl+Shift+M'],
    scope: 'app',
  },
  {
    id: 'close-tab',
    get what() {
      return tr('Cerrar la terminal', 'Close the terminal');
    },
    group: TERMINALS,
    defaults: ['Ctrl+Shift+W'],
    scope: 'app',
  },
  {
    id: 'rename-tab',
    get what() {
      return tr('Cambiar el nombre de la terminal', 'Change the name of the terminal');
    },
    group: TERMINALS,
    defaults: ['F2'],
    scope: 'app',
  },
  {
    id: 'next-tab',
    get what() {
      return tr('Terminal siguiente', 'Next terminal');
    },
    group: TERMINALS,
    defaults: ['Ctrl+Tab'],
    scope: 'app',
  },
  {
    id: 'previous-tab',
    get what() {
      return tr('Terminal anterior', 'Previous terminal');
    },
    group: TERMINALS,
    defaults: ['Ctrl+Shift+Tab'],
    scope: 'app',
  },
  {
    id: 'move-tab-left',
    get what() {
      return tr('Mover la terminal a la izquierda', 'Move the terminal to the left');
    },
    group: TERMINALS,
    defaults: ['Ctrl+Shift+PageUp'],
    scope: 'app',
  },
  {
    id: 'move-tab-right',
    get what() {
      return tr('Mover la terminal a la derecha', 'Move the terminal to the right');
    },
    group: TERMINALS,
    defaults: ['Ctrl+Shift+PageDown'],
    scope: 'app',
  },
  {
    id: 'go-to-tab',
    get what() {
      return tr('Ir a la terminal 1 a 9 del proyecto', 'Go to terminal 1 to 9 of the project');
    },
    group: TERMINALS,
    defaults: ['Ctrl+1-9'],
    scope: 'app',
  },
  {
    id: 'next-project',
    get what() {
      return tr('Proyecto siguiente', 'Next project');
    },
    group: TERMINALS,
    defaults: ['Ctrl+Shift+↓'],
    scope: 'app',
  },
  {
    id: 'previous-project',
    get what() {
      return tr('Proyecto anterior', 'Previous project');
    },
    group: TERMINALS,
    defaults: ['Ctrl+Shift+↑'],
    scope: 'app',
  },
  {
    id: 'new-project',
    get what() {
      return tr('Nuevo proyecto', 'New project');
    },
    group: TERMINALS,
    defaults: ['Ctrl+Shift+N'],
    scope: 'app',
  },
  {
    id: 'toggle-sidebar',
    get what() {
      return tr('Mostrar u ocultar la barra de proyectos', 'Show or hide the projects bar');
    },
    group: VIEW,
    defaults: ['Ctrl+Shift+B'],
    scope: 'app',
  },
  {
    id: 'toggle-split',
    get what() {
      return tr(
        'Vista dividida: dos terminales lado a lado, o volver a una',
        'Split view: two terminals side by side, or back to one',
      );
    },
    group: VIEW,
    defaults: ['Ctrl+Shift+D'],
    scope: 'app',
  },
  {
    id: 'toggle-side-panel',
    get what() {
      return tr(
        'Panel lateral: el código que escribe el agente y su navegador',
        'Side panel: the code the agent writes and its browser',
      );
    },
    group: VIEW,
    defaults: ['Ctrl+Shift+K'],
    scope: 'app',
  },
  {
    id: 'other-half',
    get what() {
      return tr('Pasar el teclado a la otra mitad', 'Give the keyboard to the other half');
    },
    group: VIEW,
    defaults: ['Ctrl+Shift+E'],
    scope: 'app',
  },
  {
    id: 'grow-left',
    get what() {
      return tr('Dar más sitio a la mitad izquierda', 'Give more room to the left half');
    },
    group: VIEW,
    defaults: ['Ctrl+Shift+→'],
    scope: 'app',
  },
  {
    id: 'grow-right',
    get what() {
      return tr('Dar más sitio a la mitad derecha', 'Give more room to the right half');
    },
    group: VIEW,
    defaults: ['Ctrl+Shift+←'],
    scope: 'app',
  },
  {
    id: 'fullscreen',
    get what() {
      return tr('Pantalla completa', 'Full screen');
    },
    group: VIEW,
    defaults: ['F11'],
    scope: 'app',
  },
  // "+" needs Shift on most layouts, and "=" is the same key.
  {
    id: 'zoom-in',
    get what() {
      return tr('Texto más grande', 'Larger text');
    },
    group: VIEW,
    defaults: ['Ctrl++', 'Ctrl+Shift++', 'Ctrl+='],
    scope: 'app',
  },
  {
    id: 'zoom-out',
    get what() {
      return tr('Texto más pequeño', 'Smaller text');
    },
    group: VIEW,
    defaults: ['Ctrl+-'],
    scope: 'app',
  },
  {
    id: 'zoom-reset',
    get what() {
      return tr('Texto del tamaño normal', 'Text of normal size');
    },
    group: VIEW,
    defaults: ['Ctrl+0'],
    scope: 'app',
  },
  {
    id: 'templates-menu',
    get what() {
      return tr('Menú de plantillas de aspecto', 'Menu of look templates');
    },
    group: OTHERS,
    defaults: ['Ctrl+Shift+P'],
    scope: 'app',
  },
  {
    id: 'open-config',
    get what() {
      return tr('Abrir el archivo de configuración', 'Open the settings file');
    },
    group: OTHERS,
    defaults: ['Ctrl+Shift+S'],
    scope: 'app',
  },
  {
    id: 'open-folder',
    get what() {
      return tr(
        'Abrir la carpeta actual en el explorador de archivos',
        'Open the current folder in the file explorer',
      );
    },
    group: OTHERS,
    defaults: ['Ctrl+Shift+O'],
    scope: 'app',
  },
  {
    id: 'remote-menu',
    get what() {
      return tr('Menú de Cinema Duck (SSH), en pausa', 'Cinema Duck menu (SSH), paused');
    },
    group: OTHERS,
    defaults: ['Ctrl+Shift+R'],
    scope: 'app',
  },
  {
    id: 'autopilot',
    get what() {
      return tr(
        'Piloto automático de la terminal: encender o apagar',
        'Autopilot of the terminal: turn on or off',
      );
    },
    group: OTHERS,
    defaults: ['Ctrl+Shift+A'],
    scope: 'app',
  },
  {
    id: 'show-folded',
    get what() {
      return tr(
        'Ver todo lo que el agente plegó o recortó',
        'See everything the agent folded or cut',
      );
    },
    group: OTHERS,
    defaults: ['Ctrl+Shift+L'],
    scope: 'app',
  },
  {
    id: 'help',
    get what() {
      return tr('Mostrar u ocultar la lista de atajos', 'Show or hide the list of shortcuts');
    },
    group: OTHERS,
    defaults: ['F1'],
    scope: 'app',
  },
  {
    id: 'accept-suggestion',
    get what() {
      return tr(
        'Aceptar el comando sugerido en gris (la flecha → también)',
        'Accept the command suggested in grey (the → arrow too)',
      );
    },
    group: TYPING,
    defaults: ['Tab'],
    scope: 'edit',
  },
  {
    id: 'apply-fix',
    get what() {
      return tr(
        'Aplicar el cambio que propone la línea de ayuda',
        'Apply the change the help line offers',
      );
    },
    group: TYPING,
    defaults: ['Ctrl+.'],
    scope: 'edit',
  },
  {
    id: 'copy',
    get what() {
      return tr('Copiar lo seleccionado', 'Copy the selection');
    },
    group: TYPING,
    defaults: ['Ctrl+Shift+C'],
    scope: 'edit',
  },
  {
    id: 'paste',
    get what() {
      return tr(
        'Pegar texto, archivos o una imagen (también en los agentes)',
        'Paste text, files or a picture (also in the agents)',
      );
    },
    group: TYPING,
    defaults: ['Ctrl+V', 'Ctrl+Shift+V'],
    scope: 'edit',
  },
  {
    id: 'newline',
    get what() {
      return tr(
        'Línea nueva sin enviar, en agentes de IA',
        'New line without sending, in AI agents',
      );
    },
    group: TYPING,
    defaults: ['Shift+Enter'],
    scope: 'edit',
  },
];

/** Keys the list shows that are the terminal's own and do not change. */
export const FIXED_KEYS: readonly { keys: string; what: string }[] = [
  {
    keys: 'Ctrl+C',
    get what() {
      return tr(
        'Copiar si hay texto seleccionado; si no, interrumpir el programa',
        'Copy if there is selected text; if not, interrupt the program',
      );
    },
  },
  {
    keys: 'Clic',
    get what() {
      return tr(
        'Abrir un enlace o mostrar una ruta en el explorador',
        'Open a link or show a path in the file explorer',
      );
    },
  },
];

const ARROWS: Record<string, string> = {
  '↑': 'arrowup',
  '↓': 'arrowdown',
  '←': 'arrowleft',
  '→': 'arrowright',
};
const SHOWN: Record<string, string> = {
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  tab: 'Tab',
  enter: 'Enter',
  escape: 'Esc',
  space: 'Espacio',
  backspace: 'Retroceso',
  delete: 'Supr',
  insert: 'Insert',
  home: 'Inicio',
  end: 'Fin',
  pageup: 'RePág',
  pagedown: 'AvPág',
};
/** The keys whose name changes in English. */
const SHOWN_EN: Record<string, string> = {
  space: 'Space',
  backspace: 'Backspace',
  delete: 'Delete',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
};
const NAMED = new Set([
  ...Object.keys(SHOWN),
  ...Array.from({ length: 12 }, (_, i) => `f${i + 1}`),
]);
const ALIASES: Record<string, string> = {
  esc: 'escape',
  del: 'delete',
  supr: 'delete',
  espacio: 'space',
  inicio: 'home',
  fin: 'end',
  retroceso: 'backspace',
  repág: 'pageup',
  avpág: 'pagedown',
  ' ': 'space',
};

/** Keys of `FIXED_KEYS` as the user reads them: `Clic` is `Click` in English. */
export const keysText = (keys: string): string => (keys === 'Clic' ? tr('Clic', 'Click') : keys);

/** A key name as this module keeps it, or `null` when it is not a key. */
function normalKey(name: string): string | null {
  if (name in ARROWS) return ARROWS[name]!;
  const lower = name.toLowerCase();
  const key = ALIASES[lower] ?? lower;
  if (key === '1-9' || NAMED.has(key)) return key;
  // One character: a letter, a digit or a sign.
  return [...key].length === 1 ? key : null;
}

/** Reads `Ctrl+Shift+T`, `F1`, `Ctrl++`, `Alt+1-9`. `null` when it is not a combination. */
export function parseCombo(text: string): Combo | null {
  const combo: Combo = { ctrl: false, shift: false, alt: false, meta: false, key: '' };
  let rest = text.trim();
  for (;;) {
    const modifier = /^(ctrl|control|shift|mayús|alt|meta|cmd|win)\+(?=.)/i.exec(rest);
    if (!modifier) break;
    const name = modifier[1]!.toLowerCase();
    if (name === 'ctrl' || name === 'control') combo.ctrl = true;
    else if (name === 'shift' || name === 'mayús') combo.shift = true;
    else if (name === 'alt') combo.alt = true;
    else combo.meta = true;
    rest = rest.slice(modifier[0].length);
  }
  const key = normalKey(rest);
  if (!key) return null;
  return { ...combo, key };
}

/** Writes a combination the way people read it: `Ctrl+Shift+T`, `Ctrl+Shift+↓`. */
export function formatCombo(combo: Combo): string {
  const parts = [
    combo.ctrl && 'Ctrl',
    combo.alt && 'Alt',
    combo.shift && 'Shift',
    combo.meta && 'Meta',
  ];
  const key =
    tr(SHOWN, { ...SHOWN, ...SHOWN_EN })[combo.key] ??
    (/^f\d+$/.test(combo.key)
      ? combo.key.toUpperCase()
      : combo.key.length === 1
        ? combo.key.toUpperCase()
        : combo.key);
  return [...parts.filter(Boolean), key].join('+');
}

/** The key of a key press as this module keeps it, the physical letter first. */
function keyOf(event: KeyLike): string | null {
  const letter = /^Key([A-Z])$/.exec(event.code ?? '');
  if (letter && (event.ctrlKey || event.altKey || event.metaKey)) return letter[1]!.toLowerCase();
  const digit = /^Digit([0-9])$/.exec(event.code ?? '');
  if (digit && (event.ctrlKey || event.altKey || event.metaKey)) return digit[1]!;
  return normalKey(event.key);
}

/** The combination of a key press, or `null` for a modifier pressed alone. */
export function comboOf(event: KeyLike): Combo | null {
  if (['control', 'shift', 'alt', 'meta', 'altgraph'].includes(event.key.toLowerCase()))
    return null;
  const key = keyOf(event);
  if (!key) return null;
  return {
    ctrl: event.ctrlKey,
    shift: event.shiftKey,
    alt: event.altKey,
    meta: event.metaKey,
    key,
  };
}

const sameModifiers = (a: Combo, b: Combo) =>
  a.ctrl === b.ctrl && a.shift === b.shift && a.alt === b.alt && a.meta === b.meta;

/** Whether the key press `pressed` is `combo`. A `1-9` combo takes any of those digits. */
function matches(combo: Combo, pressed: Combo): boolean {
  if (!sameModifiers(combo, pressed)) return false;
  if (combo.key === '1-9') return /^[1-9]$/.test(pressed.key);
  return combo.key === pressed.key;
}

/** The keys of every action: from the factory, or the ones the user chose. */
export type Bindings = ReadonlyMap<ShortcutId, readonly Combo[]>;

const KNOWN = new Map(ACTIONS.map((action) => [action.id, action]));

/**
 * The keys of every action, given what the user wrote in `[shortcuts]`. An
 * action the user changed has their keys only; a line that names no action,
 * or no keys, is left out and reported in `ignored`.
 */
export function bindingsFrom(custom: Record<string, string> = {}): {
  bindings: Bindings;
  ignored: string[];
} {
  const bindings = new Map<ShortcutId, readonly Combo[]>();
  for (const action of ACTIONS) {
    bindings.set(
      action.id,
      action.defaults.map((text) => parseCombo(text)!),
    );
  }
  const ignored: string[] = [];
  for (const [id, text] of Object.entries(custom)) {
    const combo = parseCombo(text);
    if (!KNOWN.has(id as ShortcutId) || !combo) ignored.push(id);
    else bindings.set(id as ShortcutId, [combo]);
  }
  return { bindings, ignored };
}

/** The factory keys, for when the configuration is not loaded yet. */
export const DEFAULT_BINDINGS = bindingsFrom().bindings;

/** Whether the key press `event` is the action `id`. */
export function isAction(event: KeyLike, id: ShortcutId, bindings: Bindings): boolean {
  const pressed = comboOf(event);
  return pressed !== null && (bindings.get(id) ?? []).some((combo) => matches(combo, pressed));
}

/**
 * The window's shortcut a key press asks for, or `null` when the key
 * belongs to the terminal (the edit actions are the terminal's to handle).
 */
export function matchShortcut(
  event: KeyLike,
  bindings: Bindings = DEFAULT_BINDINGS,
): ShortcutHit | null {
  const pressed = comboOf(event);
  if (!pressed) return null;
  for (const action of ACTIONS) {
    if (action.scope !== 'app') continue;
    const combo = (bindings.get(action.id) ?? []).find((one) => matches(one, pressed));
    if (!combo) continue;
    return combo.key === '1-9'
      ? { id: action.id, index: Number(pressed.key) - 1 }
      : { id: action.id };
  }
  return null;
}

/** The keys of an action as the user reads them: «Ctrl+Shift+T», «Ctrl++ o Ctrl+=». */
export function shortcutLabel(id: ShortcutId, bindings: Bindings = DEFAULT_BINDINGS): string {
  return (bindings.get(id) ?? []).map(formatCombo).join(tr(' o ', ' or '));
}

/** Keys that are never a shortcut: typing them must reach the shell. */
const TYPED = /^(.|enter|escape|space|backspace)$/;
/** Keys a shortcut of the terminal's own may take without anything held. */
const MOVING = new Set([
  'tab',
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright',
  'home',
  'end',
  'pageup',
  'pagedown',
  'insert',
  'delete',
]);

export interface ComboCheck {
  /** Why it cannot be used, if it cannot. */
  error?: string;
  /** What the user should know before using it. */
  warning?: string;
}

/**
 * Whether `combo` can be the keys of the action `id`, given the keys of the
 * others: it must be a real combination, not one a shell needs to work, and
 * not one another action already uses.
 */
export function checkCombo(combo: Combo, id: ShortcutId, bindings: Bindings): ComboCheck {
  const action = KNOWN.get(id);
  if (!action) return { error: tr('Esa acción no existe.', 'That action does not exist.') };
  const held = combo.ctrl || combo.alt || combo.meta;
  const fKey = /^f\d+$/.test(combo.key);
  if (!held && !fKey) {
    const allowed =
      action.scope === 'edit' && (MOVING.has(combo.key) || (combo.shift && combo.key === 'enter'));
    if (!allowed)
      return {
        error: tr(
          'Sola, esa tecla escribe: mantén Ctrl, Alt o usa una tecla F.',
          'On its own, that key types: hold Ctrl, Alt or use an F key.',
        ),
      };
  }
  if (combo.ctrl && !combo.shift && !combo.alt && !combo.meta && combo.key === 'c') {
    return {
      error: tr(
        'Ctrl+C interrumpe el programa: no puede ser un atajo.',
        'Ctrl+C interrupts the program: it cannot be a shortcut.',
      ),
    };
  }
  if (combo.key === '1-9' && id !== 'go-to-tab')
    return {
      error: tr(
        'Solo «Ir a la terminal 1 a 9» usa los números.',
        'Only «Go to terminal 1 to 9» uses the numbers.',
      ),
    };
  for (const other of ACTIONS) {
    if (other.id === id) continue;
    for (const taken of bindings.get(other.id) ?? []) {
      const clash =
        sameModifiers(taken, combo) &&
        (taken.key === combo.key ||
          (taken.key === '1-9' && /^[1-9]$/.test(combo.key)) ||
          (combo.key === '1-9' && /^[1-9]$/.test(taken.key)));
      if (clash)
        return { error: tr(`Ya la usa «${other.what}».`, `«${other.what}» already uses it.`) };
    }
  }
  const typedWithCtrl = combo.ctrl && !combo.shift && !combo.alt && TYPED.test(combo.key);
  const typedWithAlt = combo.alt && !combo.ctrl && TYPED.test(combo.key);
  if (action.scope === 'app' && (typedWithCtrl || typedWithAlt)) {
    return {
      warning: tr(
        'La shell o los agentes también usan esta combinación: dejará de llegarles.',
        'The shell or the agents also use this combination: it will stop reaching them.',
      ),
    };
  }
  return {};
}

/** The combination to keep for `go-to-tab` when the user presses one of its keys (`Alt+3` is `Alt+1-9`). */
export function forAction(id: ShortcutId, combo: Combo): Combo {
  return id === 'go-to-tab' && /^[1-9]$/.test(combo.key) ? { ...combo, key: '1-9' } : combo;
}
