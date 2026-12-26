import type { IDisposable, IMarker, Terminal } from '@xterm/xterm';

/**
 * The last row of the screen an AI agent wrote on, as a line of the buffer:
 * the lowest row with text between the cursor (`cursor`) and the bottom of
 * the screen (`bottom`), or the cursor's own row, blank or not.
 * `text(line)` reads a line of the buffer.
 */
export function lastWritten(
  text: (line: number) => string,
  cursor: number,
  bottom: number,
): number {
  for (let line = bottom; line > cursor; line--) {
    if (text(line).trim() !== '') return line;
  }
  return cursor;
}

/**
 * How many blank rows at the bottom of the screen an AI agent filled before
 * and erased since: `last` is the last row it wrote on now, `lowest` the
 * lowest one it reached, `bottom` the last row of the screen, all as lines
 * of the buffer. Only once its output went past the bottom and up into the
 * history (`filled`): the blank rows of a screen it never filled (a new
 * one, or one just cleared) are no hole, and the history above them stays
 * out of sight.
 */
export function holeBelow(last: number, lowest: number, bottom: number, filled: boolean): number {
  return filled ? Math.max(0, Math.min(bottom, lowest) - last) : 0;
}

/** What the terminal does with the hole an agent leaves at the bottom. */
export interface AgentHole extends IDisposable {
  /** The blank rows kept under the screen now. */
  hidden: () => number;
  /** An agent starts or stops, or the screen was cleared: what it reached before does not count. */
  reset: () => void;
}

/** The part of xterm.js that knows whether the user scrolled back. */
interface Scrolling {
  isUserScrolling: boolean;
}

/**
 * In their classic view, AI agents (Claude Code with its classic view,
 * Gemini CLI, Codex) draw their box at the end of the conversation and
 * redraw it in place. When it gets shorter (the menu of `/` closes, a
 * question is answered, the list of tasks goes), the rows it leaves are
 * erased, and nothing moves down: a black hole stays under the box until
 * more output comes. While an agent runs (`active`), the terminal shows its
 * screen that many rows higher, the history filling the top, so the box
 * stays at the bottom. The rows it hides are blank. New output brings the
 * bottom back, and the user can still scroll back in the history: the
 * screen is left alone until they come back to the bottom.
 *
 * It needs to know whether the user scrolled back, which xterm.js keeps to
 * itself: without it, the hole stays as it was.
 */
export function attachAgentHole(term: Terminal, active: () => boolean): AgentHole {
  const scrolling = (term as unknown as { _core?: { _bufferService?: Partial<Scrolling> } })._core
    ?._bufferService;
  const known = typeof scrolling?.isUserScrolling === 'boolean';
  // The lowest row the agent wrote on since it started.
  let lowest: IMarker | null = null;
  // The first row of the screen when it started, or when the screen was
  // cleared: once it went up into the history, the screen was filled.
  let start: IMarker | null = null;
  let hidden = 0;
  let queued = false;
  let disposed = false;

  const forget = () => {
    lowest?.dispose();
    lowest = null;
    start?.dispose();
    start = null;
  };

  const measure = (): number => {
    const buffer = term.buffer.active;
    if (!known || buffer.type !== 'normal' || !active()) {
      forget();
      return 0;
    }
    const cursor = buffer.baseY + buffer.cursorY;
    const bottom = buffer.baseY + term.rows - 1;
    const last = lastWritten(
      (line) => buffer.getLine(line)?.translateToString(true) ?? '',
      cursor,
      bottom,
    );
    start ??= term.registerMarker(buffer.baseY - cursor);
    if (!lowest || lowest.isDisposed || lowest.line < last) {
      lowest?.dispose();
      lowest = term.registerMarker(last - cursor);
    }
    // Trimmed from a full history, it went up too.
    const filled = start.isDisposed || start.line < buffer.baseY;
    return holeBelow(last, lowest.line, bottom, filled);
  };

  // Shows the screen as it is, `hole` rows higher, unless the user is back
  // in the history.
  const place = () => {
    queued = false;
    if (disposed || !known || scrolling!.isUserScrolling) return;
    const buffer = term.buffer.active;
    const hole = measure();
    const top = Math.max(0, buffer.baseY - hole);
    hidden = buffer.baseY - top;
    if (buffer.viewportY !== top) term.scrollToLine(top);
    // Not the user's doing: new lines still bring the bottom back.
    scrolling!.isUserScrolling = false;
  };
  // Scrolling from inside a scroll of xterm.js is lost: it waits until that
  // one is over, still before the screen is drawn.
  const queue = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(place);
  };

  const subscriptions = [
    term.onWriteParsed(queue),
    term.onResize(queue),
    term.buffer.onBufferChange(queue),
    // The bottom of the screen comes back (a key, the end of the bar, new
    // lines), or the wheel goes on past it: the hole goes under it again.
    term.onScroll((top) => {
      if (top >= term.buffer.active.baseY - hidden) queue();
    }),
    // A cleared screen starts again from the top.
    term.parser.registerCsiHandler({ final: 'J' }, (params) => {
      if (params[0] === 2 || params[0] === 3) forget();
      return false;
    }),
  ];

  return {
    hidden: () => hidden,
    reset: () => {
      forget();
      queue();
    },
    dispose() {
      disposed = true;
      forget();
      for (const subscription of subscriptions) subscription.dispose();
    },
  };
}
