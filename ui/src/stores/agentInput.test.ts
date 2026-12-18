import { describe, expect, it } from 'vitest';
import { before, charsBetween, inBox, inputBox, markedRange, type CellInfo } from './agentInput';

// The bottom of Claude Code 2.1.348 with a message that wraps, as seen live.
const rule = '─'.repeat(60);
const rows = [
  'Some answer above.',
  rule,
  // Claude Code writes a no-break space after its mark.
  '❯\u00a0uno dos tres cuatro cinco seis siete ocho nueve',
  '  diez once doce',
  rule,
  '  ⏸ manual mode on',
];

describe('inputBox', () => {
  it('finds the box between the two lines, with the text two columns in', () => {
    const box = inputBox(rows, { x: 17, y: 3 });
    expect(box).toEqual({ top: 2, bottom: 3, left: 2 });
    expect(inBox(box!, { x: 2, y: 2 })).toBe(true);
    expect(inBox(box!, { x: 0, y: 2 })).toBe(false);
    expect(inBox(box!, { x: 3, y: 5 })).toBe(false);
  });

  it('nothing when the cursor is elsewhere, or the agent asks something', () => {
    expect(inputBox(rows, { x: 3, y: 0 })).toBeNull();
    const question = [rule, ' Bash command', '   git --version', ' ❯ 1. Yes', rule];
    expect(inputBox(question, { x: 3, y: 3 })).toBeNull();
    expect(inputBox(['❯ hola'], { x: 6, y: 0 })).toBeNull();
  });
});

describe('positions', () => {
  it('compares cells in reading order', () => {
    expect(before({ x: 9, y: 2 }, { x: 2, y: 3 })).toBe(true);
    expect(before({ x: 2, y: 3 }, { x: 9, y: 2 })).toBe(false);
    expect(before({ x: 4, y: 2 }, { x: 4, y: 2 })).toBe(false);
  });

  it('counts characters, a wide one once', () => {
    expect(charsBetween([1, 1, 1, 1], 1, 3)).toBe(2);
    // «日» takes two cells: the second one has no width.
    expect(charsBetween([1, 2, 0, 1], 0, 4)).toBe(3);
    expect(charsBetween([1, 1], 3, 9)).toBe(0);
  });
});

describe('markedRange', () => {
  const box = { top: 1, bottom: 2, left: 2 };
  /** A row from its text and the columns Claude Code marked. */
  const row = (text: string, marked: [number, number] | null, colour = 'blue'): CellInfo[] =>
    [...text.padEnd(20)].map((char, x) => ({
      bg: marked && x >= marked[0] && x < marked[1] ? colour : null,
      blank: char === ' ',
    }));

  it('the text Claude Code marked after a drag', () => {
    const cells = [[], row('❯ hola mundo bonito', [7, 12]), row('  y largo', null)];
    expect(markedRange(box, cells)).toEqual({ start: { x: 7, y: 1 }, end: { x: 12, y: 1 } });
  });

  it('over a row it wraps, the empty end of the row may stay unmarked', () => {
    const cells = [[], row('❯ hola mundo', [7, 12]), row('  y largo', [2, 5])];
    expect(markedRange(box, cells)).toEqual({ start: { x: 7, y: 1 }, end: { x: 5, y: 2 } });
  });

  it('nothing when nothing is marked, or the marks are not one selection', () => {
    expect(markedRange(box, [[], row('❯ hola', null), row('', null)])).toBeNull();
    // Two separate marks.
    const apart = [[], row('❯ hola mundo bonito', [2, 4]), row('  y largo', [4, 6])];
    expect(markedRange(box, apart)).toBeNull();
    // Two colours.
    const colours = [[], row('❯ hola mundo', [7, 12]), row('  y largo', [2, 3], 'red')];
    expect(markedRange(box, colours)).toBeNull();
    // Only spaces.
    expect(markedRange(box, [[], row('❯ a    b', [3, 6]), row('', null)])).toBeNull();
  });
});
