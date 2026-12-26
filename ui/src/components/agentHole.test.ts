import { describe, expect, it } from 'vitest';
import { holeBelow, lastWritten } from './agentHole';

// A screen of 8 rows at lines 100 to 107 of the buffer.
const screen = (rows: string[]) => (line: number) => rows[line - 100] ?? '';

describe('lastWritten', () => {
  it('the lowest row with text under the cursor', () => {
    const rows = ['', '> /caveman', '', '  auto mode on', '', '', '', ''];
    expect(lastWritten(screen(rows), 101, 107)).toBe(103);
  });

  it("the cursor's row when nothing is written under it", () => {
    expect(lastWritten(screen(['texto', '', '', '', '', '', '', '']), 102, 107)).toBe(102);
  });

  it('spaces are blank', () => {
    expect(lastWritten(screen(['texto', '   ', '\t', '', '', '', '', '']), 100, 107)).toBe(100);
  });
});

describe('holeBelow', () => {
  it('the rows the agent filled and erased since', () => {
    // The menu of / reached the bottom (107); the box ends at 103 now.
    expect(holeBelow(103, 107, 107, true)).toBe(4);
  });

  it('the last row it reached counts, also above the bottom: agents leave the last row blank', () => {
    expect(holeBelow(93, 105, 106, true)).toBe(12);
  });

  it('no hole in a screen it never filled: a new one, or one just cleared', () => {
    expect(holeBelow(103, 106, 107, false)).toBe(0);
  });

  it('rows it never reached are no hole', () => {
    expect(holeBelow(103, 103, 107, true)).toBe(0);
  });

  it('what scrolled into the history counts only down to the bottom', () => {
    expect(holeBelow(103, 140, 107, true)).toBe(4);
  });

  it('a screen filled down to the bottom has none', () => {
    expect(holeBelow(107, 107, 107, true)).toBe(0);
    expect(holeBelow(107, 90, 107, true)).toBe(0);
  });
});
