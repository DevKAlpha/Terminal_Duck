import { describe, expect, it } from 'vitest';
import { nextByLetter, placeMenu } from './popupMenu';

const window = { width: 1000, height: 600 };

describe('placeMenu', () => {
  it('opens below and lined up with the start of the control when it fits', () => {
    const trigger = { left: 300, top: 0, width: 36, height: 36 };

    expect(placeMenu(trigger, { width: 220, height: 300 }, window, 'below', 'start')).toEqual({
      left: 300,
      top: 40,
      maxHeight: 552,
    });
  });

  it('opens on the other side when the asked one has no room', () => {
    // A control at the bottom of the window, like the bar under a terminal.
    const trigger = { left: 700, top: 560, width: 120, height: 24 };

    const place = placeMenu(trigger, { width: 260, height: 120 }, window, 'below', 'end');

    expect(place.top).toBe(560 - 4 - 120);
    expect(place.left).toBe(820 - 260);
  });

  it('never leaves the window at the sides', () => {
    const atRight = { left: 950, top: 10, width: 36, height: 36 };
    const atLeft = { left: 2, top: 10, width: 36, height: 36 };

    expect(placeMenu(atRight, { width: 300, height: 100 }, window, 'below', 'start').left).toBe(
      1000 - 8 - 300,
    );
    expect(placeMenu(atLeft, { width: 300, height: 100 }, window, 'below', 'end').left).toBe(8);
  });

  it('gives a menu wider or taller than the window what there is, to scroll', () => {
    const trigger = { left: 10, top: 10, width: 36, height: 36 };

    const place = placeMenu(trigger, { width: 2000, height: 900 }, window, 'below', 'start');

    expect(place.left).toBe(8);
    expect(place.maxHeight).toBe(600 - 46 - 4 - 8);
  });
});

describe('nextByLetter', () => {
  const labels = ['Windows PowerShell', 'Command Prompt', 'Git Bash', 'WSL', 'Ámbar'];

  it('moves to the next entry that starts with the letter, going round', () => {
    expect(nextByLetter(labels, 0, 'w')).toBe(3);
    expect(nextByLetter(labels, 3, 'W')).toBe(0);
    expect(nextByLetter(labels, -1, 'g')).toBe(2);
  });

  it('ignores accents and says when nothing starts with the letter', () => {
    expect(nextByLetter(labels, 0, 'a')).toBe(4);
    expect(nextByLetter(labels, 0, 'z')).toBe(-1);
  });
});
