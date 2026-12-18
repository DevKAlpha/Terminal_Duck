/**
 * The box where the user writes to Claude Code, read from the screen, so
 * its text can be selected and deleted as in a chat.
 *
 * Claude Code draws its input between two lines across the screen: the
 * first row starts with its prompt mark («❯ », «! » in bash mode) and the
 * text starts two columns in, also on the rows it wraps to. It puts the
 * terminal's cursor where its caret is (seen live, version 2.1.348), moves
 * it with the arrows, one character at a time, and deletes the character
 * before it with Backspace. It keeps no selection of its own that a key
 * could act on: a drag selects and copies, and Backspace deletes at the
 * caret. Pure functions: the terminal pane reads the cells and drives the
 * caret (see `components/agentEdit`).
 */

/** A cell of the screen: column, and row from the top of the screen, both from 0. */
export interface Cell {
  x: number;
  y: number;
}

/** The rows of the box, top and bottom included, and the column its text starts at. */
export interface InputBox {
  top: number;
  bottom: number;
  left: number;
}

/** A line across the screen, above and below the box. */
const RULE = /^\s*─{8,}\s*$/;
/**
 * The first row of the box: its prompt mark, a space, then the text.
 * Claude Code writes a no-break space after its mark (U+00A0).
 */
const FIRST = /^\S\s/;

/**
 * The box Claude Code writes in, given the rows of the screen and where the
 * cursor is, or `null` when the cursor is not in such a box.
 */
export function inputBox(rows: string[], cursor: Cell): InputBox | null {
  let top = cursor.y - 1;
  while (top >= 0 && !RULE.test(rows[top] ?? '')) top--;
  let bottom = cursor.y + 1;
  while (bottom < rows.length && !RULE.test(rows[bottom] ?? '')) bottom++;
  if (top < 0 || bottom >= rows.length) return null;
  const box = { top: top + 1, bottom: bottom - 1, left: 2 };
  if (!FIRST.test(rows[box.top] ?? '') || cursor.x < box.left) return null;
  return box;
}

/** Whether `cell` is in the text of the box. */
export function inBox(box: InputBox, cell: Cell): boolean {
  return cell.y >= box.top && cell.y <= box.bottom && cell.x >= box.left;
}

/** Whether `a` comes before `b` in reading order. */
export function before(a: Cell, b: Cell): boolean {
  return a.y < b.y || (a.y === b.y && a.x < b.x);
}

export const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;

/**
 * The characters of a row between two columns, `from` included and `to`
 * not: a character two cells wide counts once. `widths` are the widths of
 * the cells of the row (0 for the second half of a wide character).
 */
export function charsBetween(widths: number[], from: number, to: number): number {
  let count = 0;
  for (let x = Math.max(0, from); x < Math.min(to, widths.length); x++) {
    if ((widths[x] ?? 1) > 0) count++;
  }
  return count;
}

/** The parts of a cell of the screen this module reads. */
export interface CellInfo {
  /** Its background, `null` for the default one. */
  bg: string | null;
  /** Whether it shows nothing (a space, or nothing written). */
  blank: boolean;
}

/**
 * The text Claude Code marked with its own selection (it does so when the
 * user drags over it, and copies it): the cells of the box with a
 * background, all of the same colour, one after the other with no
 * unmarked character between them. Returns where it starts and the cell
 * after its end, or `null` when nothing is marked or the marks do not look
 * like one selection.
 */
export function markedRange(box: InputBox, cells: CellInfo[][]): { start: Cell; end: Cell } | null {
  let start: Cell | null = null;
  let last: Cell | null = null;
  let colour: string | null = null;
  for (let y = box.top; y <= box.bottom; y++) {
    const row = cells[y] ?? [];
    for (let x = box.left; x < row.length; x++) {
      const bg = row[x]!.bg;
      if (bg === null) continue;
      if (colour !== null && bg !== colour) return null;
      colour = bg;
      start ??= { x, y };
      last = { x, y };
    }
  }
  if (!start || !last) return null;
  // One run: every character from its start to its end is marked. The
  // empty end of a row it wraps over may be left unmarked.
  let written = false;
  for (let y = start.y; y <= last.y; y++) {
    const row = cells[y] ?? [];
    let rowEnd = row.length;
    while (rowEnd > box.left && row[rowEnd - 1]!.blank) rowEnd--;
    const from = y === start.y ? start.x : box.left;
    const to = y === last.y ? last.x + 1 : rowEnd;
    for (let x = from; x < to; x++) {
      if (row[x]!.bg !== colour) return null;
      if (!row[x]!.blank) written = true;
    }
  }
  return written ? { start, end: { x: last.x + 1, y: last.y } } : null;
}
