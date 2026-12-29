/**
 * Where DuckBord's own page goes, over the side panel. The panel says what it
 * wants many times in a row (while its edge is dragged, for example): only the
 * last one counts, and one order at a time, so a late "show" never undoes a "hide".
 */
import { duckbordPageHide, duckbordPageShow, type BrowserArea } from '../ipc';

export interface PagePlace {
  board: string | null;
  area: BrowserArea;
}

const same = (a: PagePlace | null, b: PagePlace | null) => JSON.stringify(a) === JSON.stringify(b);

export function createPagePlacer(
  show: (place: PagePlace) => Promise<void>,
  hide: () => Promise<void>,
) {
  let wanted: PagePlace | null = null;
  let done: PagePlace | null = null;
  let busy = false;

  /** Shows the page at `place`, or hides it with `null`. `failed` hears why it could not. */
  return async (place: PagePlace | null, failed: (error: string) => void = () => {}) => {
    wanted = place;
    if (busy) return;
    busy = true;
    while (!same(wanted, done)) {
      const next: PagePlace | null = wanted;
      try {
        await (next ? show(next) : hide());
      } catch (error) {
        failed(String(error));
      }
      done = next;
    }
    busy = false;
  };
}

export const placeDuckbordPage = createPagePlacer(
  ({ board, area }) => duckbordPageShow(board, area),
  duckbordPageHide,
);
