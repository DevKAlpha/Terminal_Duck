/**
 * How the tabs share the room of their row. Each tab has marks that never
 * shrink (its duck, the autopilot, a badge, the terminals it works with,
 * its ×) and a name and folder that are cut first. With many tabs, the
 * folders and the extra marks give way, so the marks never pile up.
 */

/**
 * How much room each tab gets: plenty (`roomy`); little, so the folder
 * shows only on the tab in use and one mark of work together per tab
 * (`crowded`); very little, so the × of the other tabs also waits for the
 * pointer (`tight`). It depends on the room of the row and the number of
 * tabs only, not on what they show, so it does not flicker.
 */
export type TabDensity = 'roomy' | 'crowded' | 'tight';

/** Room per tab, in units of the letter, below which the row is crowded. */
export const CROWDED_EM = 16;
/** Room per tab, in units of the letter, below which the row is tight. */
export const TIGHT_EM = 10;

export function tabDensity(roomPx: number, count: number, emPx: number): TabDensity {
  if (count === 0 || emPx <= 0) return 'roomy';
  const each = roomPx / count / emPx;
  return each < TIGHT_EM ? 'tight' : each < CROWDED_EM ? 'crowded' : 'roomy';
}

/** The marks a tab shows, which never shrink. */
export interface TabMarks {
  duck: boolean;
  autopilot: boolean;
  badge: boolean;
  /** Marks of the terminals it works with. */
  pairs: number;
  /** Its folder shows: a few letters of it, after the name. */
  folder?: boolean;
}

/**
 * The narrowest a tab can be, in units of its letter: its marks with their
 * gaps, its ×, and room for a few letters of its name. Below it the row
 * scrolls, instead of the marks going one over the other. The × counts
 * even while it waits for the pointer: when it shows, the name makes room.
 * A folder that shows keeps a few letters too, or only its dot would show.
 */
export function tabMinEm(marks: TabMarks): number {
  return (
    4 +
    (marks.duck ? 1.9 : 0) +
    (marks.autopilot ? 1.3 : 0) +
    (marks.badge ? 1.7 : 0) +
    marks.pairs * 2.2 +
    (marks.folder ? 5 : 0) +
    1.6
  );
}

/** Screens narrower than this, in pixels of the page, count as a laptop's. */
export const LAPTOP_SCREEN_PX = 1600;

/**
 * How many tabs the row shows at once: 4 on a laptop, 5 on a desktop
 * screen. A laptop of 1920 pixels at 125 % is 1536 pixels of the page; a
 * large monitor on a laptop counts as a desktop.
 */
export function tabsInSight(screenPx: number): number {
  return screenPx < LAPTOP_SCREEN_PX ? 4 : 5;
}

/**
 * The width, in pixels, of each tab when there are more than `inSight`:
 * that many fill the row, with `gapPx` between them and `padPx` at its two
 * ends together, and the others are reached by scrolling it. `null` while
 * all of them fit: each tab takes what its name needs.
 */
export function tabWidth(
  roomPx: number,
  count: number,
  inSight: number,
  gapPx: number,
  padPx: number,
): number | null {
  if (count <= inSight || inSight <= 0) return null;
  return Math.max(0, Math.floor((roomPx - padPx - gapPx * (inSight - 1)) / inSight));
}

/** Where an item of a list starts and ends along the list, in pixels. */
export interface Span {
  id: number;
  start: number;
  end: number;
}

/**
 * Where an item dragged to `at` lands among `items`, in their order: the
 * item it goes before, or `null` for after the last. The dragged one
 * (`dragged`) does not count: it is the one that moves.
 */
export function dropBefore(items: Span[], at: number, dragged: number): number | null {
  for (const item of items) {
    if (item.id === dragged) continue;
    if (at < (item.start + item.end) / 2) return item.id;
  }
  return null;
}

/** What is being dragged, and where it would land. */
export interface Dragging {
  id: number;
  group: string;
  /** The item it would go before, or `null` for the end of its group. */
  before: number | null;
}

/**
 * Where to draw the mark of a drop in a group whose items are `ids`, in
 * order: before item `id` (`'before'`), after it as the last (`'after'`), or
 * nowhere. Nothing shows where the item would land on itself.
 */
export function dropMark(
  dragging: Dragging | null,
  group: string,
  ids: number[],
  id: number,
): 'before' | 'after' | null {
  if (!dragging || dragging.group !== group) return null;
  const from = ids.indexOf(dragging.id);
  if (dragging.before === null) {
    const last = ids[ids.length - 1];
    return id === last && last !== dragging.id ? 'after' : null;
  }
  if (dragging.before !== id) return null;
  return ids[from + 1] === id ? null : 'before';
}
