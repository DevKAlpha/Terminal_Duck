import { describe, expect, it } from 'vitest';
import { foldedLinks, questionBelow } from './folded';

describe('foldedLinks', () => {
  // Claude Code 2.1.346, as seen in the terminal.
  it('finds what Claude Code folded after doing it', () => {
    expect(foldedLinks('     … +70 lines ')).toEqual([{ start: 5, end: 16, kind: 'expand' }]);
    expect(foldedLinks('  ⎿  +20 lines (ctrl+o to expand)')).toEqual([
      { start: 15, end: 33, kind: 'expand' },
    ]);
  });

  it('finds the rest of a preview, waiting above it', () => {
    expect(foldedLinks(' ↑ 66 more lines')).toEqual([{ start: 1, end: 16, kind: 'above' }]);
  });

  it('finds several in one line, left to right, and nothing in plain text', () => {
    const line = '↑ 1 more line · Read 3 files (ctrl+o to expand)';

    expect(foldedLinks(line).map((link) => link.kind)).toEqual(['above', 'expand']);
    expect(foldedLinks('ctrl+o abre el archivo · 3 lines')).toEqual([]);
  });
});

describe('questionBelow', () => {
  it('knows the question still waits while the agent shows what is above', () => {
    expect(questionBelow(['  76 76', '     Waiting for your answer (ctrl+end) ↓ '])).toBe(true);
    expect(questionBelow([' Do you want to create lista.txt?', ' ❯ 1. Yes'])).toBe(false);
  });
});
