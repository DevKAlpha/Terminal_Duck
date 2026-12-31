import { describe, expect, it } from 'vitest';
import {
  crispSide,
  ICON_DOTS,
  ICON_SIZE,
  mirror,
  PIXEL_ICONS,
  POINTER,
  transpose,
} from './pixelIcons';

describe('pixel icons', () => {
  const icons = Object.entries(PIXEL_ICONS);

  it('are squares of the same side, of dots and nothing else', () => {
    for (const [name, rows] of icons) {
      expect(rows, name).toHaveLength(ICON_DOTS);
      for (const row of rows) expect(row, name).toMatch(new RegExp(`^[.#]{${ICON_DOTS}}$`));
    }
  });

  it('are all different, and none is empty', () => {
    const drawn = icons.map(([, rows]) => rows.join(''));
    expect(new Set(drawn).size).toBe(drawn.length);
    for (const picture of drawn) expect(picture).toContain('#');
  });

  it('point the other ways by turning one drawing', () => {
    expect(PIXEL_ICONS.up).toEqual([...PIXEL_ICONS.down].reverse());
    expect(PIXEL_ICONS.right[3]).toBe('....##...');
    expect(transpose(transpose(PIXEL_ICONS.down))).toEqual(PIXEL_ICONS.down);
    expect(mirror(PIXEL_ICONS.back)).toEqual(PIXEL_ICONS.forward);
  });

  it('the «+» and the «×» have their middle in the middle', () => {
    const middle = (ICON_DOTS - 1) / 2;
    for (const name of ['plus', 'close'] as const) {
      expect(PIXEL_ICONS[name][middle]![middle]).toBe('#');
      expect(mirror(PIXEL_ICONS[name])).toEqual(PIXEL_ICONS[name]);
    }
  });

  it('a side is a whole number of screen pixels for each dot, two at least', () => {
    expect(crispSide(1.1)).toBe(
      'calc(max(18px, round(nearest, 1.1em * var(--dpr, 1), 9px)) / var(--dpr, 1))',
    );
  });

  it('are a little smaller than the letter: two screen pixels a dot at 150 %', () => {
    // What crispSide works out, in pixels of the screen.
    const side = (textPx: number, dpr: number) =>
      Math.max(2 * ICON_DOTS, Math.round((ICON_SIZE * textPx * dpr) / ICON_DOTS) * ICON_DOTS);
    expect(ICON_SIZE).toBeLessThan(1);
    for (const textPx of [12, 13, 14, 15, 16, 17]) expect(side(textPx, 1.5)).toBe(18);
    expect(side(14, 1.25)).toBe(18);
    expect(side(16, 2)).toBe(27);
  });

  it('the pointer has its tip at the top left, and all its rows as wide', () => {
    expect(POINTER[0]![0]).toBe('W');
    expect(new Set(POINTER.map((row) => row.length)).size).toBe(1);
  });
});
