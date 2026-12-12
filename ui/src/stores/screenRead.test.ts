import { describe, expect, it } from 'vitest';
import { readDelay, SETTLE_MAX_MS, SETTLE_MS, sight, type Sighting } from './screenRead';

describe('readDelay', () => {
  it('waits for a pause in the output', () => {
    expect(readDelay(1000, 1000)).toBe(SETTLE_MS);
    expect(readDelay(1000, 1200)).toBe(SETTLE_MS);
  });

  it('reads an agent that never pauses, a moment after its oldest unread output', () => {
    // As measured with Claude Code at work: output every ~106 ms, unread since 0.
    let readAt = Infinity;
    for (let now = 0; now < 5000 && readAt === Infinity; now += 106) {
      const due = now + readDelay(0, now);
      // Otherwise the next output comes first, and the timer starts again.
      if (due <= now + 106) readAt = due;
    }
    expect(readAt).toBe(SETTLE_MAX_MS);
    expect(readDelay(0, SETTLE_MAX_MS + 50)).toBe(0);
  });
});

describe('sight', () => {
  const read = (ids: (string | null)[], start: Sighting = { shown: null }) => {
    let state = start;
    return ids.map((id) => {
      const { now, verdict } = sight(state, id);
      state = now;
      return `${verdict}:${now.shown}`;
    });
  };

  it('counts a request once it reads the same twice', () => {
    expect(read(['A', 'A', 'A'])).toEqual(['again:null', 'changed:A', 'same:A']);
  });

  it('lets a request go once it is gone twice', () => {
    expect(read([null, null], { shown: 'A' })).toEqual(['again:A', 'changed:null']);
  });

  it('keeps a request that a read in the middle of a redraw missed: no second squeak', () => {
    expect(read([null, 'A', 'A'], { shown: 'A' })).toEqual(['again:A', 'same:A', 'same:A']);
  });

  it('does not count half a question', () => {
    expect(read(['A-half', 'A', 'A'])).toEqual(['again:null', 'again:null', 'changed:A']);
  });

  it('counts the same request asked again once it was gone', () => {
    expect(read([null, null, 'A', 'A'], { shown: 'A' })).toEqual([
      'again:A',
      'changed:null',
      'again:null',
      'changed:A',
    ]);
  });
});
