/**
 * What Claude Code folds away, and the keys that show it.
 *
 * Claude Code folds what it did into a line such as «… +70 lines» or
 * «(ctrl+o to expand)»: Ctrl+O shows its whole record. When it asks to
 * write a long file, the preview fills its window and the rest waits
 * above it, marked «↑ 66 more lines»: Page Up shows it, in its own view,
 * and Ctrl+End takes it back to the question. The terminal only sends
 * those keys: what shows is the agent's, whole and as it will do it.
 */

/** One piece of a line that can be clicked. Columns count from 0; `end` is excluded. */
export interface FoldedLink {
  start: number;
  end: number;
  /** `expand`: what it did, Ctrl+O shows it. `above`: the rest of a preview, above it. */
  kind: 'expand' | 'above';
}

const LINKS: { kind: FoldedLink['kind']; pattern: RegExp }[] = [
  { kind: 'expand', pattern: /\(ctrl\+o to (?:expand|see all)\)/gi },
  { kind: 'expand', pattern: /…\s?\+\d+ lines?\b/gi },
  { kind: 'above', pattern: /↑ ?\d+ more lines?\b/gi },
];

/** The folded marks in one line of the screen, left to right. */
export function foldedLinks(line: string): FoldedLink[] {
  const links: FoldedLink[] = [];
  for (const { kind, pattern } of LINKS) {
    for (const match of line.matchAll(pattern)) {
      links.push({ start: match.index, end: match.index + match[0].length, kind });
    }
  }
  return links.sort((a, b) => a.start - b.start);
}

/** What each mark sends to the agent: Ctrl+O, or Page Up. */
export const FOLDED_KEYS: Record<FoldedLink['kind'], string> = {
  expand: '\x0f',
  above: '\x1b[5~',
};

/**
 * Whether Claude Code shows its record scrolled up while a question waits
 * below («Waiting for your answer (ctrl+end) ↓»). The question is out of
 * sight but not answered.
 */
export function questionBelow(rows: string[]): boolean {
  return rows.some((row) => /Waiting for your answer \(ctrl\+end\)/i.test(row));
}
