import { beforeEach, describe, expect, it } from 'vitest';
import type { SkynnetTab } from '../ipc';
import { doingText, nextShown, readFrame, useSkynnet } from './skynnet';

const tab = (id: number, process: number, more: Partial<SkynnetTab> = {}): SkynnetTab => ({
  id,
  url: 'https://example.com/',
  title: 'Example',
  loading: false,
  agent: { name: 'Codex', colour: '#10a37f', process, left: false, session: null },
  doing: null,
  busy: false,
  stopped: false,
  pointer: null,
  ...more,
});

describe('readFrame', () => {
  it('reads the tab, the size of the page and the picture', () => {
    const bytes = new Uint8Array([3, 0, 0, 0, 0, 5, 0, 0, 32, 3, 0, 0, 0xff, 0xd8]);
    expect(readFrame(bytes)).toEqual({
      tab: 3,
      width: 1280,
      height: 800,
      jpeg: new Uint8Array([0xff, 0xd8]),
    });
  });

  it('takes nothing that is not a frame', () => {
    expect(readFrame(new Uint8Array())).toBeNull();
    expect(readFrame(new Uint8Array(12))).toBeNull();
    expect(readFrame(new Uint8Array(20))).toBeNull();
  });
});

describe('nextShown', () => {
  it('starts with the newest tab, and with none shows none', () => {
    expect(nextShown([tab(1, 10), tab(2, 20)], null, false)).toBe(2);
    expect(nextShown([], 2, true)).toBeNull();
  });

  it('goes with its agent, never to the tab of another', () => {
    const tabs = [tab(1, 10), tab(2, 20, { busy: true }), tab(3, 10)];
    expect(nextShown(tabs, 1, false)).toBe(1);
    expect(nextShown([...tabs.slice(0, 2), tab(3, 10, { busy: true })], 1, false)).toBe(3);
  });

  it('stays with the tab the user picked until it closes', () => {
    const busy = tab(3, 10, { busy: true });
    expect(nextShown([tab(1, 10), busy], 1, true)).toBe(1);
    expect(nextShown([busy], 1, true)).toBe(3);
  });
});

describe('the pointers', () => {
  beforeEach(() => useSkynnet.setState({ tabs: [], shown: null, picked: false, pointers: {} }));

  it('are where the agent left them, and count their clicks', () => {
    const { setTabs, movePointer } = useSkynnet.getState();
    setTabs([tab(1, 10, { pointer: { x: 5, y: 6 } })]);
    expect(useSkynnet.getState().pointers[1]).toEqual({ x: 5, y: 6, clicks: 0 });
    movePointer({ tab: 1, x: 40, y: 50, click: true });
    movePointer({ tab: 1, x: 60, y: 50, click: false });
    expect(useSkynnet.getState().pointers[1]).toEqual({ x: 60, y: 50, clicks: 1 });
  });

  it('go away with their tab, and a pick with the tab picked', () => {
    const { setTabs, movePointer, pick } = useSkynnet.getState();
    setTabs([tab(1, 10), tab(2, 20)]);
    movePointer({ tab: 1, x: 1, y: 1, click: false });
    pick(1);
    setTabs([tab(2, 20)]);
    expect(useSkynnet.getState()).toMatchObject({ shown: 2, picked: false, pointers: {} });
  });
});

describe('doingText', () => {
  it('says what the agent does, and on what', () => {
    expect(doingText({ what: 'click', on: 'Buscar' })).toBe('pulsa «Buscar»');
    expect(doingText({ what: 'click', on: ' ' })).toBe('hace clic');
    expect(doingText({ what: 'open', on: 'example.com' })).toBe('abre example.com');
  });

  it('says nothing of what it does not know', () => {
    expect(doingText(null)).toBe('');
    expect(doingText({ what: 'dance' })).toBe('');
  });
});
