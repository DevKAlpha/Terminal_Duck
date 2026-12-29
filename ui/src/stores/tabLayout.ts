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
