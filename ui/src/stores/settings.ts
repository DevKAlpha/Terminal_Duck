import { create } from 'zustand';
import {
  applyTemplate,
  getConfig,
  listShells,
  listTemplates,
  onConfigChanged,
  onConfigError,
  readBackground,
  systemLanguage,
  type Config,
  type ShellProfile,
  type Template,
} from '../ipc';
import { useLang, type Lang } from '../i18n';
import { imageType } from './theme';

/** Where the sizes of the parts of the window are kept. View preferences, not configuration. */
const SIDEBAR_WIDTH_KEY = 'terminal:sidebar-width';
const SPLIT_RATIO_KEY = 'terminal:split-ratio';

/** Limits of the sidebar, in pixels: wide enough to read, never most of the window. */
export const SIDEBAR_WIDTH = { min: 160, max: 480, initial: 264 };
/** Limits of the left half of a split, as a share of the room: neither half can vanish. */
export const SPLIT_RATIO = { min: 0.2, max: 0.8, initial: 0.5 };

/** `value` kept within `limits`; something that is not a number gives the initial value. */
export function withinLimits(
  value: number,
  limits: { min: number; max: number; initial: number },
): number {
  if (!Number.isFinite(value)) return limits.initial;
  return Math.min(limits.max, Math.max(limits.min, value));
}

/** A size the user chose in an earlier run, or the initial one. */
function readSize(key: string, limits: { min: number; max: number; initial: number }): number {
  try {
    const saved = localStorage.getItem(key);
    return saved === null ? limits.initial : withinLimits(Number(saved), limits);
  } catch {
    // Storage can be blocked, or missing outside a browser.
    return limits.initial;
  }
}

function saveSize(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Remembered for this run only.
  }
}

/** Where the "sidebar closed" choice is kept. A view preference, not configuration. */
const SIDEBAR_KEY = 'terminal:sidebar-closed';

function readSidebarOpen(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) !== '1';
  } catch {
    // Storage can be blocked, or missing outside a browser: start open.
    return true;
  }
}

interface SettingsState {
  /** `null` until the first load finishes. */
  config: Config | null;
  shells: ShellProfile[];
  /** What is wrong with the configuration file after a bad edit, if anything. */
  configError: string | null;
  /** Points added to the configured font size with the zoom keys. Not saved. */
  zoom: number;
  /** Object URL of the background picture, or `null` without one. */
  backgroundUrl: string | null;
  sidebarOpen: boolean;
  /** Width of the sidebar, in pixels. */
  sidebarWidth: number;
  /** Share of the room the left half of a split takes, from 0 to 1. */
  splitRatio: number;
  setSidebarWidth: (width: number) => void;
  setSplitRatio: (ratio: number) => void;
  /** Ready-made looks the user can apply. */
  templates: Template[];
  /**
   * Gives the configuration file the look of a template. The new look
   * arrives like any edit of the file; a failure is shown where
   * configuration errors are.
   */
  applyTemplate: (id: string) => Promise<void>;
  /** Loads configuration and shells, then follows edits of the file. */
  load: () => Promise<void>;
  dismissConfigError: () => void;
  /** Whether the list of keyboard shortcuts is on screen. */
  helpOpen: boolean;
  /** The list of shortcuts is waiting for new keys: no shortcut runs meanwhile. */
  shortcutCapture: boolean;
  /** The first start asks which shell new terminals open with. */
  shellChoice: boolean;
  /** The first start asks the language (see `LanguagePicker`). */
  languageChoice: boolean;
  setLanguageChoice: (on: boolean) => void;
  setShellChoice: (on: boolean) => void;
  setShortcutCapture: (on: boolean) => void;
  toggleHelp: () => void;
  /** Whether the guide of the app (the `?` button) is on screen. */
  guideOpen: boolean;
  /** The topic the guide opens on, by id; the first one when `undefined`. */
  guideTopic: string | undefined;
  toggleGuide: () => void;
  /** Opens the guide on a topic. */
  openGuideAt: (topic: string) => void;
  /** Makes the text one step larger (`1`) or smaller (`-1`). */
  zoomBy: (step: 1 | -1) => void;
  resetZoom: () => void;
  toggleSidebar: () => void;
}

const MIN_FONT_SIZE = 6;
const MAX_FONT_SIZE = 48;

/** The font size on screen: the configured size plus zoom, kept readable. */
/**
 * Size, in pixels, of the text of the bars and panels of the app (the tabs,
 * the bars above a terminal, the windows over it): readable with any font.
 */
export function panelTextSize(fontSize: number): number {
  return Math.min(17, Math.max(13, fontSize));
}

/**
 * Size, in pixels, of the text of the sidebar: small enough that its many
 * rows read at a glance, never below 12.
 */
export function sidebarTextSize(fontSize: number): number {
  return Math.min(14, Math.max(12, Math.round(fontSize * 0.85)));
}

/** Fonts drawn as pixels: sharp only at the size they were made for. */
const PIXEL_FONTS = ['unifont', 'vt323'];

/**
 * The letter of the whole app but the terminal: the font of the look without
 * its pixel fonts, which are sharp only at the size they were drawn for. One
 * that loses its pixel font starts with IBM Plex Mono, which comes with the
 * app, so it reads the same on every computer. The terminal keeps the font
 * of the look as it is.
 */
export function plainFamily(family: string): string {
  const fonts = family
    .split(',')
    .map((font) => font.trim())
    .filter(Boolean);
  const plain = fonts.filter(
    (font) => !PIXEL_FONTS.includes(font.replace(/^['"]|['"]$/g, '').toLowerCase()),
  );
  if (plain.length === fonts.length && plain.length > 0) return plain.join(', ');
  return ['IBM Plex Mono', ...plain.filter((font) => font !== 'IBM Plex Mono')]
    .concat(plain.length === 0 ? ['monospace'] : [])
    .join(', ');
}

/**
 * Size, in pixels, of the text of the slim bars around the terminals (the
 * one under each terminal, the one about missing tools): smaller than the
 * sidebar, so that they take little room, and still readable.
 */
export function barTextSize(fontSize: number): number {
  return Math.min(14, Math.max(12, Math.round(fontSize * 0.8)));
}

export function effectiveFontSize(configured: number, zoom: number): number {
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, configured + zoom));
}

/**
 * Resolves when the font files for `family` are ready to draw. xterm.js
 * measures the font once when a screen opens; if the file arrives later the
 * grid keeps the wrong cell size.
 */
export async function loadFonts(family: string): Promise<void> {
  try {
    await Promise.all(
      ['400', '700', 'italic 400'].map((style) => document.fonts.load(`${style} 14px ${family}`)),
    );
  } catch {
    // An invalid family in the configuration: the browser falls back by itself.
  }
}

export const useSettings = create<SettingsState>((set, get) => {
  /** Loads the background picture named in `config`, or clears the old one. */
  async function applyBackground(config: Config) {
    const previous = get().backgroundUrl;
    let next: string | null = null;
    if (config.background.image) {
      try {
        const bytes = await readBackground();
        next = URL.createObjectURL(new Blob([bytes], { type: imageType(config.background.image) }));
      } catch (error) {
        // Wrong path or type: say so where configuration errors are shown.
        set({ configError: String(error) });
      }
    }
    set({ backgroundUrl: next });
    // The old picture is no longer on screen; free its memory.
    if (previous) URL.revokeObjectURL(previous);
  }

  return {
    config: null,
    shells: [],
    configError: null,
    zoom: 0,
    backgroundUrl: null,
    sidebarOpen: readSidebarOpen(),
    sidebarWidth: readSize(SIDEBAR_WIDTH_KEY, SIDEBAR_WIDTH),
    splitRatio: readSize(SPLIT_RATIO_KEY, SPLIT_RATIO),

    setSidebarWidth: (width) => {
      const sidebarWidth = Math.round(withinLimits(width, SIDEBAR_WIDTH));
      saveSize(SIDEBAR_WIDTH_KEY, sidebarWidth);
      set({ sidebarWidth });
    },

    setSplitRatio: (ratio) => {
      const splitRatio = withinLimits(ratio, SPLIT_RATIO);
      saveSize(SPLIT_RATIO_KEY, splitRatio);
      set({ splitRatio });
    },
    templates: [],

    applyTemplate: async (id) => {
      try {
        await applyTemplate(id);
        set({ configError: null });
      } catch (error) {
        set({ configError: String(error) });
      }
    },

    zoomBy: (step) =>
      set((state) => {
        const base = state.config?.font.size ?? 14;
        // Stop at the limits, so zooming back responds at the first key press.
        const size = effectiveFontSize(base, state.zoom + step);
        return { zoom: size - base };
      }),

    resetZoom: () => set({ zoom: 0 }),

    toggleSidebar: () =>
      set((state) => {
        const sidebarOpen = !state.sidebarOpen;
        try {
          localStorage.setItem(SIDEBAR_KEY, sidebarOpen ? '0' : '1');
        } catch {
          // Remembered for this run only.
        }
        return { sidebarOpen };
      }),

    load: async () => {
      const [config, shells, system] = await Promise.all([
        getConfig(),
        listShells(),
        systemLanguage().catch((): Lang => useLang.getState().system),
      ]);
      // The window speaks the language picked, or the system's meanwhile.
      useLang.getState().follow(config.language, system);
      await loadFonts(config.font.family);
      // The picture goes first: a screen decides once, when it opens,
      // whether it can show a picture behind it.
      await applyBackground(config);
      set({ config, shells });
      // Looks are an extra: without the list the terminal works the same.
      const loadTemplates = () =>
        void listTemplates()
          .then((templates) => set({ templates }))
          .catch(() => {});
      loadTemplates();
      // These listeners live as long as the window, so they are never removed.
      await onConfigChanged((next) => {
        useLang.getState().follow(next.language);
        // The names of the templates come in the language of the app. By
        // now the native side speaks the new one: it changes before it tells.
        if (next.language !== get().config?.language) loadTemplates();
        set({ config: next, configError: null });
        void applyBackground(next);
      });
      await onConfigError((message) => set({ configError: message }));
    },

    dismissConfigError: () => set({ configError: null }),

    helpOpen: false,
    toggleHelp: () => set((state) => ({ helpOpen: !state.helpOpen })),

    shellChoice: false,
    setShellChoice: (on) => set({ shellChoice: on }),
    languageChoice: false,
    setLanguageChoice: (on) => set({ languageChoice: on }),
    shortcutCapture: false,
    setShortcutCapture: (on) => set({ shortcutCapture: on }),

    guideOpen: false,
    guideTopic: undefined,
    toggleGuide: () => set((state) => ({ guideOpen: !state.guideOpen, guideTopic: undefined })),
    openGuideAt: (topic) => set({ guideOpen: true, guideTopic: topic }),
  };
});

/**
 * The shell for a new tab: the one named in the configuration when it exists
 * on this machine, otherwise the first one detected.
 */
/**
 * Whether to ask which shell is the default: nobody chose one yet and there
 * is more than one to choose from.
 */
export function needsShellChoice(
  config: Pick<Config, 'default_shell'> | null,
  shells: ShellProfile[],
): boolean {
  return config !== null && !config.default_shell && shells.length > 1;
}

export function pickDefaultShell(
  config: Pick<Config, 'default_shell'>,
  shells: ShellProfile[],
): ShellProfile | undefined {
  return shells.find((shell) => shell.id === config.default_shell) ?? shells[0];
}
