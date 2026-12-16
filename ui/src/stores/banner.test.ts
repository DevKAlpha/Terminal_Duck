import { describe, expect, it } from 'vitest';
import {
  DUCK,
  dotsPath,
  duckColours,
  duckGrid,
  hatOf,
  marksOf,
  ROBOT_DUCK,
  textDots,
} from './banner';

describe('textDots', () => {
  it('puts the letters side by side with one empty column between them', () => {
    const dots = textDots('DUCK');

    expect(dots).toHaveLength(8);
    // Four letters of 6 dots and three gaps.
    expect(dots.every((row) => row.length === 27)).toBe(true);
    expect(dots[0]).toBe('#####..##..##..#####.##..##');
  });

  it('writes the whole name in one row', () => {
    const dots = textDots('TERMINAL_DUCK');

    // Thirteen characters of 6 dots and twelve gaps.
    expect(dots.every((row) => row.length === 90)).toBe(true);
    // The underscore of the name is on the last two rows only.
    expect(dots[5]!.slice(56, 62)).toBe('......');
    expect(dots[7]!.slice(56, 62)).toBe('######');
    expect(() => textDots('X')).toThrow();
  });
});

describe('dotsPath', () => {
  it('joins the dots that touch in a row into one rectangle', () => {
    expect(dotsPath(['##.#'], '#')).toBe('M0 0h2v1h-2zM3 0h1v1h-1z');
  });

  it('only draws the dots of the mark asked for, row by row', () => {
    expect(dotsPath(['WY', 'YY'], 'W')).toBe('M0 0h1v1h-1z');
    expect(dotsPath(['WY', 'YY'], 'Y')).toBe('M1 0h1v1h-1zM0 1h2v1h-2z');
  });

  it('nothing to draw is an empty path', () => {
    expect(dotsPath(['..'], '#')).toBe('');
  });
});

describe('the duck', () => {
  it('is a rectangle', () => {
    expect(new Set(DUCK.map((row) => row.length)).size).toBe(1);
  });

  it('has a hat with its band, a body, a beak and an eye', () => {
    expect(marksOf(DUCK).sort()).toEqual(['B', 'D', 'E', 'H', 'K', 'O', 'P', 'S', 'W', 'Y']);
  });
});

describe('the hats', () => {
  it('the Original look wears the battered hat with a ghost, the others the plain one', () => {
    expect(hatOf('console')).toBe('gibus');
    expect(hatOf('dark')).toBe('top');
    expect(hatOf('high-contrast')).toBe('top');
  });

  it('every hat fits the duck: same width, same height', () => {
    const top = duckGrid('top');
    const gibus = duckGrid('gibus');
    expect(gibus).toHaveLength(top.length);
    expect(new Set(gibus.map((row) => row.length))).toEqual(new Set([top[0]!.length]));
    // The body is the same under both.
    expect(gibus.slice(6)).toEqual(top.slice(6));
  });

  it('the ghost has two eyes', () => {
    const ghost = duckGrid('gibus').slice(0, 6).join('\n');
    expect(ghost).toContain('G');
    expect(ghost.match(/K/g)).toHaveLength(2);
  });
});

describe('the robot duck of the autopilot', () => {
  const look = {
    preset: 'classic',
    ansi: Array.from({ length: 16 }, (_, i) => `#0000${i.toString(16).padStart(2, '0')}`),
    hat: '#ffffff',
    hat_band: '#000000',
  };

  it('has the shape of the small duck, every dot with a colour', () => {
    // Eleven dots wide, like the duck that swims in the tabs.
    expect(ROBOT_DUCK.every((row) => row.length === 11)).toBe(true);
    const colours = duckColours(look);
    for (const mark of marksOf(ROBOT_DUCK)) expect(colours[mark]).toBeDefined();
  });

  it('wears an antenna with a light where the others wear a hat', () => {
    expect(ROBOT_DUCK[0]).toContain('R');
    expect(duckColours(look).R).toBe(look.ansi[1]);
    expect(marksOf(ROBOT_DUCK)).not.toContain('W');
  });
});
