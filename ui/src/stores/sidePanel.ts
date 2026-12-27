/**
 * The side panel, at the right of the terminals: a tab with the code the
 * agent of the terminal in front writes, a tab with what the user installed
 * from third parties, and the tabs of a browser agents can drive while the
 * user watches.
 *
 * Whether it is open, its width and whether agents may use the browser are
 * view preferences, kept in the web view's storage like the sidebar's.
 */
import { create } from 'zustand';
import type { BrowserTab, BrowserTabs, CodeChange } from '../ipc';
import { tr } from '../i18n';

const OPEN_KEY = 'terminal:side-panel-open';
const WIDTH_KEY = 'terminal:side-panel-width';
const AGENTS_KEY = 'terminal:agent-browser';

/** Limits of the panel, in pixels: room for a page, never most of the window. */
export const PANEL_WIDTH = { min: 320, max: 1100, initial: 520 };
/** How far one press of an arrow key on the divider moves it. */
export const PANEL_STEP = 24;
/** Files listed in the code tab, newest first. */
export const MAX_FILES = 30;

/** The most of the window the panel takes: the terminals keep the rest. */
export const PANEL_SHARE = 0.5;

/** The width the panel gets in a window `room` pixels wide, for the width the user chose. */
export function panelWidthIn(chosen: number, room: number): number {
  return Math.round(Math.min(chosen, Math.max(PANEL_WIDTH.min, room * PANEL_SHARE)));
}

/**
 * What the panel shows: the code, the boards of DuckBord, what the user
 * installed from third parties, or a tab of the browser by its id.
 */
export type PanelView = 'code' | 'duckbord' | 'extensions' | number;

/** A file that changed, as the code tab lists it. */
export interface CodeFile extends CodeChange {
  /** When it last changed, in milliseconds. */
  at: number;
}

/** `files` with `change` first; a file listed already moves up. */
export function recordChange(files: CodeFile[], change: CodeChange, at: number): CodeFile[] {
  const rest = files.filter((file) => file.id !== change.id);
  return [{ ...change, at }, ...rest].slice(0, MAX_FILES);
}

/**
 * The lines of `after` that are not in `before`, from the first to the last
 * that differ (1-based, inclusive). `null` when nothing changed, or when
 * there is nothing to compare with.
 */
export function changedLines(
  before: string | null,
  after: string,
): { from: number; to: number } | null {
  if (before === null || before === after) return null;
  const old = before.split('\n');
  const now = after.split('\n');
  let start = 0;
  while (start < old.length && start < now.length && old[start] === now[start]) start += 1;
  let endOld = old.length - 1;
  let endNow = now.length - 1;
  while (endOld >= start && endNow >= start && old[endOld] === now[endNow]) {
    endOld -= 1;
    endNow -= 1;
  }
  // Only lines taken out: the place where they were.
  if (endNow < start)
    return { from: Math.min(start + 1, now.length), to: Math.min(start + 1, now.length) };
  return { from: start + 1, to: endNow + 1 };
}

/** The title a tab of the browser shows. */
export function tabTitle(tab: BrowserTab): string {
  if (tab.title.trim()) return tab.title.trim();
  if (tab.url === 'about:blank') return tr('Pestaña nueva', 'New tab');
  try {
    return new URL(tab.url).host || tab.url;
  } catch {
    return tab.url;
  }
}

function readFlag(key: string, fallback: boolean): boolean {
  try {
    const saved = localStorage.getItem(key);
    return saved === null ? fallback : saved === '1';
  } catch {
    // Storage can be blocked, or missing outside a browser.
    return fallback;
  }
}

function readWidth(): number {
  try {
    const saved = Number(localStorage.getItem(WIDTH_KEY));
    if (!saved) return PANEL_WIDTH.initial;
    return Math.min(PANEL_WIDTH.max, Math.max(PANEL_WIDTH.min, saved));
  } catch {
    return PANEL_WIDTH.initial;
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Remembered for this run only.
  }
}

interface SidePanelState {
  open: boolean;
  width: number;
  view: PanelView;
  tabs: BrowserTab[];
  files: CodeFile[];
  /** The file the code tab shows, or `null` to follow the newest change. */
  picked: number | null;
  /** Agents may use the browser. */
  agentBrowser: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  setWidth: (width: number) => void;
  setView: (view: PanelView) => void;
  setTabs: (tabs: BrowserTabs) => void;
  addChange: (change: CodeChange) => void;
  /** Shows file `id`, or follows the newest change again with `null`. */
  pick: (id: number | null) => void;
  /** The folder watched changed: its list starts again. */
  clearFiles: () => void;
  setAgentBrowser: (on: boolean) => void;
}

export const useSidePanel = create<SidePanelState>()((set, get) => ({
  open: readFlag(OPEN_KEY, false),
  width: readWidth(),
  view: 'code',
  tabs: [],
  files: [],
  picked: null,
  agentBrowser: readFlag(AGENTS_KEY, false),
  setOpen: (open) => {
    save(OPEN_KEY, open ? '1' : '0');
    set({ open });
  },
  toggle: () => get().setOpen(!get().open),
  setWidth: (width) => {
    const next = Math.round(Math.min(PANEL_WIDTH.max, Math.max(PANEL_WIDTH.min, width)));
    save(WIDTH_KEY, String(next));
    set({ width: next });
  },
  setView: (view) => set({ view }),
  setTabs: ({ tabs }) =>
    set((state) => ({
      tabs,
      // A tab that closed while shown gives way to the code.
      view:
        typeof state.view === 'number' && !tabs.some((tab) => tab.id === state.view)
          ? (tabs.at(-1)?.id ?? 'code')
          : state.view,
    })),
  addChange: (change) => set((state) => ({ files: recordChange(state.files, change, Date.now()) })),
  pick: (picked) => set({ picked }),
  clearFiles: () => set({ files: [], picked: null }),
  setAgentBrowser: (agentBrowser) => {
    save(AGENTS_KEY, agentBrowser ? '1' : '0');
    set({ agentBrowser });
  },
}));
