import { describe, expect, it, vi } from 'vitest';
import type { BrowserTab, SkynnetTab } from '../ipc';
import {
  changedLines,
  defaultsToTurnOn,
  isBrowserView,
  MAX_FILES,
  PANEL_WIDTH,
  panelWidthIn,
  recordChange,
  tabTitle,
  useSidePanel,
} from './sidePanel';
import { useSkynnet } from './skynnet';

describe('tools of the agents on the first run', () => {
  const remembered =
    (saved: Record<string, string>) =>
    (key: string): string | null =>
      saved[key] ?? null;

  it('turns on every tool whose switch was never touched', () => {
    expect(defaultsToTurnOn(remembered({}), true)).toEqual({ browser: true, boards: true });
  });

  it('leaves alone a switch the user turned on or off', () => {
    const chosen = remembered({ 'terminal:agent-browser': '0', 'terminal:duckbord-agents': '1' });
    expect(defaultsToTurnOn(chosen, true)).toEqual({ browser: false, boards: false });
  });

  it('has no browser for the agents outside Windows', () => {
    expect(defaultsToTurnOn(remembered({}), false)).toEqual({ browser: false, boards: true });
  });
});

describe('the «Browser» tab', () => {
  it('holds the background page and the tabs of the browser', () => {
    expect([isBrowserView('background'), isBrowserView(3)]).toEqual([true, true]);
    expect([isBrowserView('code'), isBrowserView('duckbord')]).toEqual([false, false]);
  });

  it('goes back to the page it showed last', () => {
    useSidePanel.getState().setView(4);
    useSidePanel.getState().setView('code');
    expect(useSidePanel.getState().lastBrowser).toBe(4);
  });

  it('stays in the browser when the page shown closes', () => {
    useSidePanel.getState().setView(4);
    useSidePanel.getState().setTabs({ tabs: [], active: null });
    expect(useSidePanel.getState().view).toBe('background');
  });
});

describe('the tab of the last run', () => {
  it('is the one the user chose, not a page an agent opened', async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    });
    const nextRun = async () => {
      vi.resetModules();
      return (await import('./sidePanel')).useSidePanel.getState();
    };
    expect((await nextRun()).view).toBe('code');
    (await nextRun()).setView('duckbord');
    (await nextRun()).setView('background');
    (await nextRun()).setView(3);
    expect((await nextRun()).view).toBe('duckbord');
    (await nextRun()).setView('code');
    expect((await nextRun()).view).toBe('code');
    vi.unstubAllGlobals();
  });
});

describe('panelWidthIn', () => {
  it('keeps the width chosen while the window has room', () => {
    expect(panelWidthIn(520, 1600)).toBe(520);
  });

  it('takes at most half of a narrow window, never less than its least', () => {
    expect(panelWidthIn(520, 900)).toBe(450);
    expect(panelWidthIn(520, 500)).toBe(PANEL_WIDTH.min);
  });
});

describe('the button of the panel', () => {
  const page: SkynnetTab = {
    id: 1,
    url: 'https://example.com/',
    title: 'Example',
    loading: false,
    agent: { name: 'Codex', colour: '#10a37f', process: 10, left: false, session: null },
    doing: null,
    busy: false,
    stopped: false,
    pointer: null,
  };

  it('opens what an agent browses, and else what was there', () => {
    useSidePanel.setState({ open: false, view: 'code' });
    useSidePanel.getState().toggle();
    expect(useSidePanel.getState()).toMatchObject({ open: true, view: 'code' });
    // Closing it changes nothing, whoever browses.
    useSkynnet.setState({ tabs: [page] });
    useSidePanel.getState().toggle();
    expect(useSidePanel.getState()).toMatchObject({ open: false, view: 'code' });
    useSidePanel.getState().toggle();
    expect(useSidePanel.getState()).toMatchObject({ open: true, view: 'background' });
  });
});

describe('recordChange', () => {
  it('puts the newest change first and moves a file listed already', () => {
    let files = recordChange([], { id: 1, path: 'a.rs', removed: false }, 10);
    files = recordChange(files, { id: 2, path: 'b.rs', removed: false }, 20);
    files = recordChange(files, { id: 1, path: 'a.rs', removed: false }, 30);
    expect(files.map((file) => [file.id, file.at])).toEqual([
      [1, 30],
      [2, 20],
    ]);
  });

  it('keeps a short list', () => {
    let files = recordChange([], { id: 0, path: 'x', removed: false }, 0);
    for (let id = 1; id < MAX_FILES + 10; id += 1) {
      files = recordChange(files, { id, path: `f${id}`, removed: false }, id);
    }
    expect(files).toHaveLength(MAX_FILES);
    expect(files[0]!.id).toBe(MAX_FILES + 9);
  });
});

describe('changedLines', () => {
  it('finds the lines between the first and the last that differ', () => {
    expect(changedLines('a\nb\nc\nd', 'a\nB\nC\nd')).toEqual({ from: 2, to: 3 });
    expect(changedLines('a\nb', 'a\nb\nc\nd')).toEqual({ from: 3, to: 4 });
    expect(changedLines('b\nc', 'a\nb\nc')).toEqual({ from: 1, to: 1 });
  });

  it('marks where lines were taken out', () => {
    expect(changedLines('a\nb\nc', 'a\nc')).toEqual({ from: 2, to: 2 });
    expect(changedLines('a\nb\nc', 'a\nb')).toEqual({ from: 2, to: 2 });
  });

  it('says nothing when there is nothing to compare', () => {
    expect(changedLines(null, 'a')).toBeNull();
    expect(changedLines('a\nb', 'a\nb')).toBeNull();
  });
});

describe('tabTitle', () => {
  const tab = (url: string, title = ''): BrowserTab => ({
    id: 1,
    url,
    title,
    loading: false,
    agent: null,
    taken: false,
  });

  it('shows the title of the page, or where it is', () => {
    expect(tabTitle(tab('https://example.com/a', ' Ejemplo '))).toBe('Ejemplo');
    expect(tabTitle(tab('https://docs.example.com/a'))).toBe('docs.example.com');
    expect(tabTitle(tab('about:blank'))).toBe('Pestaña nueva');
  });
});
