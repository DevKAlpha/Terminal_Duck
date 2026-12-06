/**
 * Where a menu of the app opens and how its keyboard moves. Pure functions:
 * `components/PopupMenu` measures and draws.
 *
 * The menus of the app are drawn by the app, not by the system: a native
 * list is measured by the system with its own letter and then drawn with
 * the app's, so long entries came out cut.
 */

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Space kept between a menu and the edges of the window, in pixels. */
const MARGIN = 8;
/** Space between a menu and the control that opened it, in pixels. */
const GAP = 4;

/**
 * Where to put a menu of size `menu`, opened from `trigger`, so that all of
 * it is in the window: on the side asked for (`prefer`) when it fits there,
 * else on the side with more room; lined up with the start or the end of
 * the control, and pushed back in at the edges. `maxHeight` is the room on
 * that side: a taller menu scrolls.
 */
export function placeMenu(
  trigger: Box,
  menu: Size,
  window: Size,
  prefer: 'below' | 'above',
  align: 'start' | 'end',
): { left: number; top: number; maxHeight: number } {
  const below = window.height - (trigger.top + trigger.height) - GAP - MARGIN;
  const above = trigger.top - GAP - MARGIN;
  const fits = prefer === 'below' ? menu.height <= below : menu.height <= above;
  const side = fits ? prefer : below >= above ? 'below' : 'above';
  const maxHeight = Math.max(0, side === 'below' ? below : above);
  const height = Math.min(menu.height, maxHeight);
  const top = side === 'below' ? trigger.top + trigger.height + GAP : trigger.top - GAP - height;
  const width = Math.min(menu.width, window.width - 2 * MARGIN);
  const wanted = align === 'start' ? trigger.left : trigger.left + trigger.width - width;
  const left = Math.max(MARGIN, Math.min(wanted, window.width - MARGIN - width));
  return { left, top, maxHeight };
}

/** `text` without accents or case, for matching what is typed. */
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * The entry a typed letter moves to, as in the menus of the system: the
 * next one after `from` whose label starts with that letter, going round.
 * `-1` when none does.
 */
export function nextByLetter(labels: string[], from: number, letter: string): number {
  const wanted = plain(letter);
  for (let step = 1; step <= labels.length; step++) {
    const index = (from + step) % labels.length;
    if (plain(labels[index]!).startsWith(wanted)) return index;
  }
  return -1;
}
