import type { IDisposable, Terminal } from '@xterm/xterm';
import {
  linesExtent,
  offsetForDrag,
  scrolledBack,
  thumbOf,
  wheelLines,
  type Lines,
} from './scrollbar';

/** Room left at each end of the track, in pixels, as in the lists (ScrollArea). */
const INSET = 2;
/** The thumb stays this long after the history stops moving, in milliseconds. */
const LINGER = 900;

/**
 * The app's own scroll bar over the history of a terminal: the thin thumb
 * of the lists (ScrollArea), in the strip xterm.js keeps on the right for
 * its own bar (`overviewRuler` in TerminalPane), which index.css hides.
 *
 * It shows while the pointer is on the terminal, while the history moves,
 * and all the time the screen is back in the history: the user sees that
 * the last lines are below. New lines at the bottom do not bring it up.
 * Dragging it goes through the history, a click above or below it moves a
 * screen, and the wheel over it scrolls as it does over the text. A program
 * that takes the whole screen (an editor, a pager) has no history to show:
 * there is no thumb, and the strip lets the pointer through. The blank rows
 * kept under the screen (`hidden`, see agentHole) are not part of the
 * history: with them out of sight, the screen is at the bottom.
 */
export function attachScrollbar(
  term: Terminal,
  host: HTMLElement,
  hidden: () => number = () => 0,
): IDisposable {
  const track = document.createElement('div');
  track.className = 'term-track';
  track.setAttribute('aria-hidden', 'true');
  track.style.width = `${term.options.overviewRuler?.width ?? 8}px`;
  const thumb = document.createElement('div');
  thumb.className = 'term-thumb';
  track.append(thumb);
  host.append(track);

  let frame = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let last: Lines | null = null;
  let grab: { pointer: number; from: number } | null = null;
  // Part of a line the wheel moved and the terminal did not scroll yet.
  let carry = 0;

  const linesOf = (): Lines => {
    const buffer = term.buffer.active;
    return { rows: term.rows, length: buffer.length - hidden(), top: buffer.viewportY };
  };
  // Only the proportions count: a line is its share of the strip.
  const lineHeight = () => track.clientHeight / Math.max(1, term.rows);
  // The wheel moves the text by its real lines.
  const cellHeight = () => {
    const screen = term.element?.querySelector<HTMLElement>('.xterm-screen');
    return screen && screen.clientHeight > 0
      ? screen.clientHeight / Math.max(1, term.rows)
      : lineHeight();
  };
  const trackLength = () => track.clientHeight - 2 * INSET;

  const draw = () => {
    frame = 0;
    const lines = linesOf();
    const place = thumbOf(linesExtent(lines, lineHeight()), trackLength());
    track.toggleAttribute('data-needed', place !== null);
    if (place) {
      thumb.style.top = `${INSET + place.start}px`;
      thumb.style.height = `${place.size}px`;
    }
    track.toggleAttribute('data-back', scrolledBack(lines));
    if (last && lines.top !== last.top && (scrolledBack(lines) || scrolledBack(last))) {
      track.setAttribute('data-moving', '');
      clearTimeout(idle);
      idle = setTimeout(() => track.removeAttribute('data-moving'), LINGER);
    }
    last = lines;
  };
  const measure = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };

  // A scroll redraws the screen, and so does every new line.
  const subscriptions = [
    term.onRender(measure),
    term.onScroll(measure),
    term.onResize(measure),
    term.buffer.onBufferChange(measure),
  ];
  const sizes = new ResizeObserver(measure);
  sizes.observe(host);

  // The keyboard stays in the terminal.
  const keepFocus = (event: MouseEvent) => event.preventDefault();

  const onTrackDown = (event: PointerEvent) => {
    if (event.button !== 0 || event.target !== track) return;
    event.preventDefault();
    term.scrollPages(event.clientY < thumb.getBoundingClientRect().top ? -1 : 1);
  };

  const onThumbDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    thumb.setPointerCapture(event.pointerId);
    grab = { pointer: event.clientY, from: linesOf().top * lineHeight() };
    track.setAttribute('data-dragging', '');
  };

  const onThumbMove = (event: PointerEvent) => {
    if (!grab) return;
    const line = lineHeight();
    const offset = offsetForDrag(
      grab.from,
      event.clientY - grab.pointer,
      linesExtent(linesOf(), line),
      trackLength(),
    );
    term.scrollToLine(Math.round(offset / line));
  };

  const onThumbUp = (event: PointerEvent) => {
    if (!grab) return;
    grab = null;
    track.removeAttribute('data-dragging');
    if (thumb.hasPointerCapture(event.pointerId)) thumb.releasePointerCapture(event.pointerId);
  };

  const onWheel = (event: WheelEvent & { wheelDeltaY?: number }) => {
    carry += wheelLines(
      event,
      cellHeight(),
      term.options.scrollSensitivity,
      term.options.fastScrollSensitivity,
    );
    // Rounded, as xterm.js does with the lines of its text.
    const whole = Math.round(carry);
    if (whole === 0) return;
    carry -= whole;
    term.scrollLines(whole);
  };

  track.addEventListener('mousedown', keepFocus);
  track.addEventListener('pointerdown', onTrackDown);
  track.addEventListener('wheel', onWheel, { passive: true });
  thumb.addEventListener('pointerdown', onThumbDown);
  thumb.addEventListener('pointermove', onThumbMove);
  thumb.addEventListener('pointerup', onThumbUp);
  thumb.addEventListener('pointercancel', onThumbUp);
  measure();

  return {
    dispose() {
      cancelAnimationFrame(frame);
      clearTimeout(idle);
      for (const subscription of subscriptions) subscription.dispose();
      sizes.disconnect();
      track.remove();
    },
  };
}
