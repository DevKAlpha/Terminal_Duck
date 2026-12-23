/**
 * The arithmetic of the app's own scroll bars (ScrollArea): a thin thumb
 * drawn over the list, so that it takes no room from it and the layout
 * stays the same with ten terminals or a hundred.
 */

/** `y` for a list down the screen, `x` for a row across it. */
export type Axis = 'x' | 'y';

/** How much of a list there is, and how much of it is on screen. */
export interface Extent {
  /** Length of the part on screen, in pixels. */
  client: number;
  /** Length of the whole list. */
  content: number;
  /** How far the list is scrolled from its start. */
  offset: number;
}

/** Where the thumb goes along its track, in pixels. */
export interface Thumb {
  size: number;
  start: number;
}

/** Shorter than this, a thumb is hard to see and to grab. */
export const MIN_THUMB = 24;

/** What the browser rounds away: a list that overflows by less fits. */
const SLACK = 1;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The thumb for a list, or `null` when the whole list is on screen. */
export function thumbOf(extent: Extent, track: number, min = MIN_THUMB): Thumb | null {
  const hidden = extent.content - extent.client;
  if (hidden <= SLACK || extent.client <= 0 || track <= 0) return null;
  const size = clamp((extent.client / extent.content) * track, Math.min(min, track), track);
  return { size, start: clamp(extent.offset / hidden, 0, 1) * (track - size) };
}

/** Whether part of the list is out of sight before what is on screen, and after it. */
export function edgesOf(extent: Extent): { before: boolean; after: boolean } {
  const hidden = extent.content - extent.client;
  return {
    before: hidden > SLACK && extent.offset > SLACK,
    after: hidden > SLACK && extent.offset < hidden - SLACK,
  };
}

/**
 * Where the list goes when the thumb is dragged `moved` pixels from where
 * it was grabbed, with the list then at `from`.
 */
export function offsetForDrag(
  from: number,
  moved: number,
  extent: Extent,
  track: number,
  min = MIN_THUMB,
): number {
  const thumb = thumbOf(extent, track, min);
  const room = thumb ? track - thumb.size : 0;
  if (!thumb || room <= 0) return from;
  const hidden = extent.content - extent.client;
  return clamp(from + (moved * hidden) / room, 0, hidden);
}

/**
 * Where to scroll so that an item is whole on screen, `margin` pixels from
 * the edges, where the list fades out. `start` and `end` are the item's
 * edges measured from the start of what is on screen. A list already
 * showing it does not move; an item longer than the screen shows its start.
 */
export function offsetToReveal(
  offset: number,
  client: number,
  start: number,
  end: number,
  margin: number,
): number {
  if (start < margin) return Math.max(0, offset + start - margin);
  if (end > client - margin) return offset + Math.min(start - margin, end - (client - margin));
  return offset;
}

/** Pixels per line and per page, for wheels that count in those. */
const LINE = 16;

/**
 * How far a turn of the wheel moves a list that scrolls sideways. An
 * ordinary wheel turns up and down, which such a list ignores; a touchpad
 * that swipes sideways already scrolls it, so that is left alone.
 */
export function sidewaysDelta(
  wheel: { deltaX: number; deltaY: number; deltaMode: number },
  page: number,
): number {
  if (Math.abs(wheel.deltaY) <= Math.abs(wheel.deltaX)) return 0;
  const unit = wheel.deltaMode === 1 ? LINE : wheel.deltaMode === 2 ? page : 1;
  return wheel.deltaY * unit;
}

/** The screen of a terminal and the history above it, in lines. */
export interface Lines {
  /** Lines on screen. */
  rows: number;
  /** Lines in all: the history and the screen. */
  length: number;
  /** The first line on screen, counted from the oldest of the history. */
  top: number;
}

/** A terminal as a list (`Extent`), each line `line` pixels high. */
export function linesExtent(lines: Lines, line: number): Extent {
  return { client: lines.rows * line, content: lines.length * line, offset: lines.top * line };
}

/** Whether the screen is back in the history, above its last lines. */
export function scrolledBack(lines: Lines): boolean {
  return lines.top < lines.length - lines.rows;
}

/** A turn of the wheel, as the browser tells it. */
export interface Wheel {
  deltaY: number;
  deltaMode: number;
  /** The old way, in notches of 120: what Chromium and WebKit also tell. */
  wheelDeltaY?: number;
  altKey?: boolean;
}

/** Pixels the text of xterm.js moves for a notch of the wheel. */
const NOTCH = 50;

/**
 * How many lines a turn of the wheel moves a terminal whose lines are
 * `cell` pixels high, down being more: the same as over its text, where
 * xterm.js counts the notches, `sensitivity` times faster (its
 * `scrollSensitivity`), and `fast` times more with Alt held. A touchpad
 * moves a part of a line.
 */
export function wheelLines(wheel: Wheel, cell: number, sensitivity = 1, fast = 5): number {
  if (cell <= 0) return 0;
  const notches =
    wheel.wheelDeltaY !== undefined
      ? -wheel.wheelDeltaY / 120
      : wheel.deltaMode === 1
        ? wheel.deltaY
        : wheel.deltaY / 40;
  return (notches * NOTCH * sensitivity * (wheel.altKey ? fast : 1)) / cell;
}

/** As wide as the faded ends of the list (1.25em, in index.css). */
const marginOf = (element: HTMLElement) =>
  1.25 * (parseFloat(getComputedStyle(element).fontSize) || 16);

/**
 * Scrolls a list of a ScrollArea so that one of its items is whole on
 * screen, clear of the faded ends. A list already showing it stays put.
 */
export function reveal(scroller: HTMLElement | null, item: Element | null | undefined, axis: Axis) {
  if (!scroller || !item) return;
  const box = scroller.getBoundingClientRect();
  const rect = item.getBoundingClientRect();
  const margin = marginOf(scroller);
  if (axis === 'y') {
    scroller.scrollTop = offsetToReveal(
      scroller.scrollTop,
      scroller.clientHeight,
      rect.top - box.top,
      rect.bottom - box.top,
      margin,
    );
  } else {
    scroller.scrollLeft = offsetToReveal(
      scroller.scrollLeft,
      scroller.clientWidth,
      rect.left - box.left,
      rect.right - box.left,
      margin,
    );
  }
}
