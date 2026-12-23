import { describe, expect, it } from 'vitest';
import {
  MIN_THUMB,
  edgesOf,
  linesExtent,
  offsetForDrag,
  offsetToReveal,
  scrolledBack,
  sidewaysDelta,
  thumbOf,
  wheelLines,
} from './scrollbar';

describe('thumbOf', () => {
  it('draws no thumb while the whole list is on screen', () => {
    expect(thumbOf({ client: 300, content: 300, offset: 0 }, 296)).toBeNull();
    // Overflowing by a rounded pixel is not overflowing.
    expect(thumbOf({ client: 300, content: 301, offset: 0 }, 296)).toBeNull();
  });

  it('is as long as the share of the list on screen, and moves with it', () => {
    const extent = { client: 200, content: 800, offset: 0 };
    expect(thumbOf(extent, 200)).toEqual({ size: 50, start: 0 });
    expect(thumbOf({ ...extent, offset: 300 }, 200)).toEqual({ size: 50, start: 75 });
    expect(thumbOf({ ...extent, offset: 600 }, 200)).toEqual({ size: 50, start: 150 });
  });

  it('stays long enough to grab in a very long list, and inside its track', () => {
    const long = { client: 100, content: 100_000, offset: 99_900 };
    expect(thumbOf(long, 100)).toEqual({ size: MIN_THUMB, start: 100 - MIN_THUMB });
    // Scrolled past the end, as a bounce can.
    expect(thumbOf({ ...long, offset: 200_000 }, 100)!.start).toBe(100 - MIN_THUMB);
    expect(thumbOf({ client: 10, content: 50, offset: 0 }, 10)!.size).toBe(10);
  });
});

describe('edgesOf', () => {
  it('tells which ends of the list are out of sight', () => {
    expect(edgesOf({ client: 200, content: 200, offset: 0 })).toEqual({
      before: false,
      after: false,
    });
    expect(edgesOf({ client: 200, content: 600, offset: 0 })).toEqual({
      before: false,
      after: true,
    });
    expect(edgesOf({ client: 200, content: 600, offset: 150 })).toEqual({
      before: true,
      after: true,
    });
    expect(edgesOf({ client: 200, content: 600, offset: 400 })).toEqual({
      before: true,
      after: false,
    });
  });
});

describe('offsetForDrag', () => {
  it('moves the list as far as the thumb moves along its track, in proportion', () => {
    const extent = { client: 200, content: 800, offset: 0 };
    // Track 200, thumb 50: 150 pixels of track for 600 of list.
    expect(offsetForDrag(0, 75, extent, 200)).toBe(300);
    expect(offsetForDrag(300, -30, extent, 200)).toBe(180);
  });

  it('stops at the ends, and leaves a list that fits alone', () => {
    const extent = { client: 200, content: 800, offset: 0 };
    expect(offsetForDrag(0, 999, extent, 200)).toBe(600);
    expect(offsetForDrag(100, -999, extent, 200)).toBe(0);
    expect(offsetForDrag(0, 50, { client: 200, content: 200, offset: 0 }, 200)).toBe(0);
  });
});

describe('offsetToReveal', () => {
  it('leaves the list where it is when the item is already in sight', () => {
    expect(offsetToReveal(100, 300, 40, 80, 20)).toBe(100);
  });

  it('scrolls back to an item above, or on to one below, clear of the faded ends', () => {
    expect(offsetToReveal(100, 300, -50, -10, 20)).toBe(30);
    expect(offsetToReveal(100, 300, 290, 330, 20)).toBe(150);
    expect(offsetToReveal(10, 300, -50, -10, 20)).toBe(0);
  });

  it('shows the start of an item longer than the screen', () => {
    expect(offsetToReveal(0, 300, 100, 700, 20)).toBe(80);
  });
});

describe('sidewaysDelta', () => {
  it('turns an ordinary wheel into a move sideways', () => {
    expect(sidewaysDelta({ deltaX: 0, deltaY: 100, deltaMode: 0 }, 500)).toBe(100);
    expect(sidewaysDelta({ deltaX: 0, deltaY: -3, deltaMode: 1 }, 500)).toBe(-48);
    expect(sidewaysDelta({ deltaX: 0, deltaY: 1, deltaMode: 2 }, 500)).toBe(500);
  });

  it('leaves a sideways swipe of a touchpad to the list', () => {
    expect(sidewaysDelta({ deltaX: 40, deltaY: 5, deltaMode: 0 }, 500)).toBe(0);
    expect(sidewaysDelta({ deltaX: 0, deltaY: 0, deltaMode: 0 }, 500)).toBe(0);
  });
});

describe('the history of a terminal', () => {
  it('has no thumb with no history: a fresh shell, or a program that takes the whole screen', () => {
    const lines = { rows: 30, length: 30, top: 0 };
    expect(thumbOf(linesExtent(lines, 20), 596)).toBeNull();
    expect(scrolledBack(lines)).toBe(false);
  });

  it('puts the thumb at the bottom while the last lines are on screen', () => {
    const lines = { rows: 30, length: 300, top: 270 };
    const thumb = thumbOf(linesExtent(lines, 20), 596)!;
    expect(thumb.size).toBeCloseTo(59.6);
    expect(thumb.start + thumb.size).toBeCloseTo(596);
    expect(scrolledBack(lines)).toBe(false);
  });

  it('knows when the screen is back in the history', () => {
    expect(scrolledBack({ rows: 30, length: 300, top: 0 })).toBe(true);
    expect(scrolledBack({ rows: 30, length: 300, top: 269 })).toBe(true);
  });

  it('drags through the history in lines', () => {
    const lines = { rows: 30, length: 300, top: 270 };
    const extent = linesExtent(lines, 20);
    // From the bottom to the top of the track: the first line.
    expect(offsetForDrag(270 * 20, -596, extent, 596) / 20).toBe(0);
    // Half way up the room left by the thumb: half way through the history.
    const half = offsetForDrag(270 * 20, -(596 - 59.6) / 2, extent, 596) / 20;
    expect(Math.round(half)).toBe(135);
  });

  it('moves as much as the wheel over the text: 50 pixels a notch', () => {
    // A notch down, as Chromium tells it: 120 of the old count, upwards.
    expect(wheelLines({ deltaY: 100, deltaMode: 0, wheelDeltaY: -120 }, 20)).toBe(2.5);
    expect(wheelLines({ deltaY: -100, deltaMode: 0, wheelDeltaY: 120 }, 20)).toBe(-2.5);
    // A touchpad: a part of a line.
    expect(wheelLines({ deltaY: 4, deltaMode: 0, wheelDeltaY: -4.8 }, 20)).toBeCloseTo(0.1);
    // Faster with the sensitivity, and five times with Alt.
    expect(wheelLines({ deltaY: 100, deltaMode: 0, wheelDeltaY: -120 }, 20, 2)).toBe(5);
    expect(wheelLines({ deltaY: 100, deltaMode: 0, wheelDeltaY: -120, altKey: true }, 20)).toBe(
      12.5,
    );
  });

  it('falls back on the new count where the old one is missing', () => {
    expect(wheelLines({ deltaY: 120, deltaMode: 0 }, 20)).toBe(7.5);
    expect(wheelLines({ deltaY: -3, deltaMode: 1 }, 20)).toBe(-7.5);
    expect(wheelLines({ deltaY: 100, deltaMode: 0, wheelDeltaY: -120 }, 0)).toBe(0);
  });
});
