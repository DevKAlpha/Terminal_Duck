/**
 * The side panel, at the right of the terminals: a tab with the code the
 * agent of the terminal in front writes, a tab with what agents browse in
 * the background and what everyone does, a tab with what the user installed
 * from third parties, and the tabs of a browser agents can drive while the
 * user watches.
 *
 * Whether it is open, its width and whether agents may use the browser are
 * view preferences, kept in the web view's storage like the sidebar's.
 */
import { create } from 'zustand';
import {
  agentBrowserSet,
  duckbordAgentsSet,
  type AgentReport,
  type BrowserTab,
  type BrowserTabs,
  type CodeChange,
} from '../ipc';
import { tr } from '../i18n';
import { useDuckbord } from './duckbord';
import { atWork, useSkynnet } from './skynnet';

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
 * What the panel shows: the code, what agents browse in the background, the
 * boards of DuckBord, what the user installed from third parties, or a tab
 * of the browser by its id.
 */
export type PanelView = 'code' | 'background' | 'duckbord' | 'extensions' | number;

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
export function tabTitle(tab: Pick<BrowserTab, 'title' | 'url'>): string {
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
  /** Agents may use the browser and the other terminals. */
  agentBrowser: boolean;
  /** «Agents» is being turned on or off. */
  agentsBusy: boolean;
  /** What each agent said when «Agents» last changed, until the user reads it. */
  agentReports: AgentReport[] | null;
  /** A new set turned «Agents» on: the window says so, with `agentReports`. */
  setReady: boolean;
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
  /**
   * Turns «Agents» on or off, and tells the installed agents. `forSet`: a
   * new set asked for it.
   */
  setAgents: (on: boolean, forSet?: boolean) => Promise<void>;
  /** The user read what the agents said. */
  clearAgentReports: () => void;
  /**
   * A new set turns on what was off: «Agents» (`browser`) and the boards of
   * DuckBord (`boards`). The window then says what each agent got.
   */
  readySet: (browser: boolean, boards: boolean) => Promise<void>;
}

export const useSidePanel = create<SidePanelState>()((set, get) => ({
  open: readFlag(OPEN_KEY, false),
  width: readWidth(),
  view: 'code',
  tabs: [],
  files: [],
  picked: null,
  agentBrowser: readFlag(AGENTS_KEY, false),
  agentsBusy: false,
  agentReports: null,
  setReady: false,
  setOpen: (open) => {
    save(OPEN_KEY, open ? '1' : '0');
    set({ open });
  },
  toggle: () => {
    // Opened while an agent browses in the background: that is what the
    // button points to.
    if (!get().open && atWork(useSkynnet.getState().tabs)) {
      useSkynnet.getState().showWork();
      get().setView('background');
    }
    get().setOpen(!get().open);
  },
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
  setAgents: async (on, forSet = false) => {
    set({ agentsBusy: true });
    try {
      const done = await agentBrowserSet(on, true);
      get().setAgentBrowser(on);
      set({ agentReports: done.length > 0 || forSet ? done : null, setReady: forSet });
    } catch (error) {
      get().setAgentBrowser(false);
      set({
        agentReports: [
          {
            agent: tr('Herramientas para agentes', 'Tools for agents'),
            done: false,
            note: String(error),
          },
        ],
        setReady: false,
      });
    } finally {
      set({ agentsBusy: false });
    }
  },
  clearAgentReports: () => set({ agentReports: null, setReady: false }),
  readySet: async (browser, boards) => {
    set({ agentsBusy: true });
    const reports: AgentReport[] = [];
    if (browser) {
      try {
        reports.push(...(await agentBrowserSet(true, true)));
        get().setAgentBrowser(true);
      } catch (error) {
        get().setAgentBrowser(false);
        reports.push({
          agent: tr('Herramientas para agentes', 'Tools for agents'),
          done: false,
          note: String(error),
        });
      }
    }
    if (boards) {
      try {
        reports.push(...(await duckbordAgentsSet(true)));
        useDuckbord.getState().setAgents(true);
      } catch (error) {
        reports.push({ agent: 'DuckBord', done: false, note: String(error) });
      }
    }
    set({ agentsBusy: false, agentReports: reports, setReady: true });
  },
}));

/**
 * A new set is ready to work: «Agents» goes on if it was off (only on
 * Windows), so its agents have the browser and the other terminals from
 * their next session, and so do the boards of DuckBord. Unless the
 * configuration says no (`[sets] agent_tools`).
 */
export function readyForSet(allowed: boolean, windows: boolean): boolean {
  const panel = useSidePanel.getState();
  if (!allowed || panel.agentsBusy) return false;
  const browser = windows && !panel.agentBrowser;
  const boards = !useDuckbord.getState().agents;
  if (!browser && !boards) return false;
  void panel.readySet(browser, boards);
  return true;
}
