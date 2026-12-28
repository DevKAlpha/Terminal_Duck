/**
 * The browser agents drive in the background (BrowserSkynnet): its tabs,
 * and which one the panel shows. It is another program; this only follows
 * what it says, and never opens the panel or changes what it shows.
 */
import { create } from 'zustand';
import type { SkynnetDoing, SkynnetPointer, SkynnetTab } from '../ipc';
import { tr } from '../i18n';

/** Bytes before the picture in a frame: the tab, its width and its height. */
const FRAME_HEAD = 12;

/** A picture of a page, and the size of the page in its own pixels. */
export interface Frame {
  tab: number;
  width: number;
  height: number;
  jpeg: Uint8Array<ArrayBuffer>;
}

/** A frame as it comes from the app, or `null` when it is not one. */
export function readFrame(bytes: Uint8Array<ArrayBuffer>): Frame | null {
  if (bytes.length <= FRAME_HEAD) return null;
  const head = new DataView(bytes.buffer, bytes.byteOffset, FRAME_HEAD);
  const [tab, width, height] = [0, 4, 8].map((at) => head.getUint32(at, true)) as [
    number,
    number,
    number,
  ];
  if (!width || !height) return null;
  return { tab, width, height, jpeg: bytes.subarray(FRAME_HEAD) };
}

/**
 * The tab to show. The one the user picked stays while it exists; without
 * one, the view stays with an agent and goes with it from tab to tab, and
 * once that agent ended, to one still at work.
 */
export function nextShown(
  tabs: SkynnetTab[],
  shown: number | null,
  picked: boolean,
): number | null {
  const now = tabs.find((tab) => tab.id === shown);
  if (!now) return (atWork(tabs) ?? tabs.at(-1))?.id ?? null;
  if (picked) return now.id;
  if (now.agent.left) return (atWork(tabs) ?? now).id;
  const same = tabs.filter((tab) => tab.agent.process === now.agent.process);
  return (same.find((tab) => tab.busy) ?? now).id;
}

/** The agent at work in the background to point the user to, if any. */
export function atWork(tabs: SkynnetTab[]): SkynnetTab | undefined {
  const working = tabs.filter((tab) => !tab.agent.left && !tab.stopped);
  return working.find((tab) => tab.busy) ?? working.at(-1);
}

/** What the agent does, in a few words. */
export function doingText(doing: SkynnetDoing | null): string {
  if (!doing) return '';
  const on = doing.on?.trim();
  switch (doing.what) {
    case 'open':
      return on ? tr(`abre ${on}`, `opens ${on}`) : tr('abre una página', 'opens a page');
    case 'read':
      return tr('lee la página', 'reads the page');
    case 'click':
      return on ? tr(`pulsa «${on}»`, `clicks «${on}»`) : tr('hace clic', 'clicks');
    case 'type':
      return on ? tr(`escribe en «${on}»`, `types in «${on}»`) : tr('escribe', 'types');
    case 'press':
      return on
        ? tr(`pulsa la tecla ${on}`, `presses ${on}`)
        : tr('pulsa una tecla', 'presses a key');
    case 'down':
      return tr('baja por la página', 'scrolls down');
    case 'up':
      return tr('sube por la página', 'scrolls up');
    case 'look':
      return tr('mira la página', 'looks at the page');
    case 'back':
      return tr('vuelve atrás', 'goes back');
    case 'wait':
      return tr('espera a la página', 'waits for the page');
    default:
      // A newer version does something this one has no words for.
      return '';
  }
}

/** How long a pointer moves when the program does not say. */
const USUAL_MOVE_MS = 200;

/** Where a pointer is, and how many clicks it has made: each one is drawn. */
export interface PointerAt {
  x: number;
  y: number;
  clicks: number;
  /** How long it takes to get there from where it was. */
  ms: number;
}

interface SkynnetState {
  tabs: SkynnetTab[];
  shown: number | null;
  /** The user picked the tab shown: it does not change with the agent. */
  picked: boolean;
  /** By tab. */
  pointers: Record<number, PointerAt>;
  setTabs: (tabs: SkynnetTab[]) => void;
  movePointer: (pointer: SkynnetPointer) => void;
  pick: (id: number) => void;
  /** The user comes to look: the agent at work is shown, unless they picked a tab. */
  showWork: () => void;
}

export const useSkynnet = create<SkynnetState>()((set) => ({
  tabs: [],
  shown: null,
  picked: false,
  pointers: {},
  setTabs: (tabs) =>
    set((state) => {
      const shown = nextShown(tabs, state.shown, state.picked);
      const pointers: Record<number, PointerAt> = {};
      for (const { id, pointer } of tabs) {
        const known = state.pointers[id];
        if (known) pointers[id] = known;
        else if (pointer) pointers[id] = { ...pointer, clicks: 0, ms: 0 };
      }
      return { tabs, shown, pointers, picked: state.picked && shown === state.shown };
    }),
  movePointer: ({ tab, x, y, click, ms = USUAL_MOVE_MS }) =>
    set((state) => {
      const clicks = (state.pointers[tab]?.clicks ?? 0) + (click ? 1 : 0);
      return { pointers: { ...state.pointers, [tab]: { x, y, clicks, ms } } };
    }),
  pick: (id) => set({ shown: id, picked: true }),
  showWork: () =>
    set((state) => (state.picked ? state : { shown: atWork(state.tabs)?.id ?? state.shown })),
}));
