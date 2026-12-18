import type { Terminal } from '@xterm/xterm';
import {
  before,
  charsBetween,
  inBox,
  inputBox,
  markedRange,
  sameCell,
  type Cell,
  type CellInfo,
  type InputBox,
} from '../stores/agentInput';

/** Selecting and deleting in the box where the user writes to an AI agent, as in a chat. */
export interface AgentEdit {
  /** Takes a key press that edits a selection. Returns whether it took it. */
  handleKey(event: KeyboardEvent): boolean;
}

interface AgentEditOptions {
  /** Whether Claude Code is open in this terminal now. */
  active: () => boolean;
  /** Sends keys to the program, as if typed. */
  send: (data: string) => void;
}

/** How long a key may take to move the caret before the edit gives up. */
const MOVE_WAIT_MS = 400;
/** Quiet after a redraw before the caret is read: the agent draws in several writes. */
const SETTLE_MS = 40;
/** How far the pointer must go between pressing and letting go to be a drag, in pixels. */
const DRAG_PX = 3;
/** Steps an edit may take at most, so a screen that is not understood cannot loop. */
const MAX_STEPS = 400;

type Move = 'left' | 'right' | 'up' | 'down' | 'home' | 'end';
const MOVES: Record<string, Move> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  Home: 'home',
  End: 'end',
};

/**
 * Selection in the box of Claude Code, as in a chat: Shift and the arrows
 * select (with Ctrl, by words), and Delete, Backspace or a typed character
 * replace what is selected, whether it was selected with the keyboard, by
 * dragging with Shift (the terminal's selection) or by dragging alone
 * (Claude Code's own, which it only copies).
 *
 * Claude Code has no selection a key acts on: Backspace deletes before its
 * caret, at the end of the text. So the terminal moves the caret with the
 * arrows over the selection, counting its characters, and then deletes
 * exactly that many. A step that does not take the caret where expected
 * ends the edit before anything is deleted: nothing outside the selection
 * goes.
 */
export function attachAgentEdit(term: Terminal, options: AgentEditOptions): AgentEdit {
  /** Where a keyboard selection started. */
  let anchor: Cell | null = null;
  /** An edit is under way: keys wait for it. */
  let busy = false;
  /** Characters typed during an edit, sent once it ends. */
  let queued = '';
  /**
   * The mouse was dragged without Shift, so what Claude Code marked is a
   * selection, until a key moves the caret. Other marks in the box (a
   * background colour it draws for something else) never are.
   */
  let dragged = false;
  let pressedAt: { x: number; y: number } | null = null;
  term.element?.addEventListener(
    'pointerdown',
    (event) => {
      dragged = false;
      pressedAt = event.shiftKey ? null : { x: event.clientX, y: event.clientY };
    },
    true,
  );
  term.element?.addEventListener(
    'pointerup',
    (event) => {
      if (pressedAt) {
        dragged = Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) > DRAG_PX;
      }
      pressedAt = null;
    },
    true,
  );

  const buffer = () => term.buffer.active;
  const caret = (): Cell => ({ x: buffer().cursorX, y: buffer().cursorY });
  const line = (y: number) => buffer().getLine(buffer().baseY + y);
  const rows = () =>
    Array.from({ length: term.rows }, (_, y) => line(y)?.translateToString(true) ?? '');
  const widths = (y: number) => {
    const row = line(y);
    return Array.from({ length: term.cols }, (_, x) => row?.getCell(x)?.getWidth() ?? 1);
  };
  const cells = (box: InputBox): CellInfo[][] =>
    Array.from({ length: term.rows }, (_, y) => {
      if (y < box.top || y > box.bottom) return [];
      const row = line(y);
      return Array.from({ length: term.cols }, (_, x) => {
        const cell = row?.getCell(x);
        const mode = cell?.getBgColorMode() ?? 0;
        const chars = cell?.getChars() ?? '';
        return {
          bg: mode ? `${mode}:${cell!.getBgColor()}` : null,
          blank: chars === '' || chars === ' ',
        };
      });
    });
  /** The column after the last character of row `y`. */
  // The agent fills its rows with spaces: they are not text.
  const textEnd = (box: InputBox, y: number) =>
    Math.max(box.left, (line(y)?.translateToString(true) ?? '').trimEnd().length);

  const keys = (move: Move, word = false) => {
    const app = term.modes.applicationCursorKeysMode;
    if (word && (move === 'left' || move === 'right')) {
      return move === 'left' ? '\x1b[1;5D' : '\x1b[1;5C';
    }
    const letter = { up: 'A', down: 'B', right: 'C', left: 'D', end: 'F', home: 'H' }[move];
    return app ? `\x1bO${letter}` : `\x1b[${letter}`;
  };

  /**
   * Waits until the caret leaves `from` and the redraw is over. Resolves
   * whether it moved. Writes that leave the caret where it was (the agent
   * redrawing something else) do not end the wait.
   */
  const moved = (from: Cell) =>
    new Promise<boolean>((resolve) => {
      let quiet: ReturnType<typeof setTimeout> | undefined;
      const finish = () => {
        clearTimeout(quiet);
        clearTimeout(limit);
        writes.dispose();
        resolve(!sameCell(caret(), from));
      };
      const writes = term.onWriteParsed(() => {
        clearTimeout(quiet);
        if (!sameCell(caret(), from)) quiet = setTimeout(finish, SETTLE_MS);
      });
      const limit = setTimeout(finish, MOVE_WAIT_MS);
    });

  /**
   * Whether two cells are the same place for the caret: the end of a row
   * and the start of the next one are, when the agent broke a word there
   * and no space lies between them.
   */
  const samePlace = (box: InputBox, a: Cell, b: Cell) => {
    if (sameCell(a, b)) return true;
    const [first, second] = before(a, b) ? [a, b] : [b, a];
    return second.y === first.y + 1 && second.x === box.left && first.x >= textEnd(box, first.y);
  };

  /**
   * Moves the caret to `target` and counts the characters it went over:
   * each arrow moves the agent's caret one character, a line break or a
   * space hidden at the end of a row included. On a row it goes in one
   * batch; across rows, to the edge of the row, then one character. Returns
   * the count, or `null` when the caret did not go where expected: then
   * nothing more is done. Only moves: the text and where it is drawn stay.
   */
  const walk = async (target: Cell): Promise<number | null> => {
    let count = 0;
    for (let step = 0; step < MAX_STEPS; step++) {
      const now = caret();
      const box = inputBox(rows(), now);
      if (!box) return null;
      if (samePlace(box, now, target)) return count;
      const forward = before(now, target);
      const row = widths(now.y);
      /** Where the batch should leave the caret, or `null` for one step over a row's edge. */
      let landing: Cell | null;
      if (now.y === target.y) landing = target;
      else if (forward) landing = { x: textEnd(box, now.y), y: now.y };
      else landing = { x: box.left, y: now.y };
      let presses = 1;
      if (landing) {
        presses = charsBetween(row, Math.min(now.x, landing.x), Math.max(now.x, landing.x));
        if (presses === 0) {
          // At the edge of its row already, or past the end of the text.
          if (now.y === target.y) return count;
          landing = null;
          presses = 1;
        }
      }
      options.send(keys(forward ? 'right' : 'left').repeat(presses));
      if (!(await moved(now))) return null;
      const after = caret();
      const right = landing
        ? samePlace(box, after, landing)
        : Math.abs(after.y - now.y) <= 1 && (forward ? before(now, after) : before(after, now));
      if (!right) return null;
      count += presses;
    }
    return null;
  };

  /**
   * Deletes from `start` up to, not including, `end`. The caret goes to the
   * start and then to the end, counting the characters; then exactly that
   * many go with Backspace, in one go. Deleting makes the agent wrap the
   * text again and move the box, so nothing is read from the screen after
   * it. If the caret does not go where expected, nothing is deleted.
   */
  const deleteRange = async (start: Cell, end: Cell) => {
    if ((await walk(start)) === null) return;
    const count = await walk(end);
    if (!count) return;
    options.send('\x7f'.repeat(count));
  };

  /** What is selected in the box: the terminal's selection, or the one Claude Code marked. */
  const selected = (box: InputBox): { start: Cell; end: Cell } | null => {
    let range: { start: Cell; end: Cell } | null;
    const position = term.getSelectionPosition();
    if (position) {
      const base = buffer().baseY;
      const start = { x: position.start.x, y: position.start.y - base };
      // xterm.js gives the cell after the end; on the next row when the
      // selection ends at the last column.
      let end = { x: position.end.x, y: position.end.y - base };
      if (end.x < box.left && end.y > box.top) end = { x: textEnd(box, end.y - 1), y: end.y - 1 };
      if (!inBox(box, start) || end.y < box.top || end.y > box.bottom) return null;
      range = { start, end };
    } else {
      range = dragged ? markedRange(box, cells(box)) : null;
    }
    if (!range) return null;
    const start = {
      x: Math.min(Math.max(box.left, range.start.x), textEnd(box, range.start.y)),
      y: range.start.y,
    };
    const end = { x: Math.min(range.end.x, textEnd(box, range.end.y)), y: range.end.y };
    return before(start, end) ? { start, end } : null;
  };

  /** Shows the keyboard selection, from the anchor to the caret. */
  const show = () => {
    const focus = caret();
    if (!anchor || sameCell(anchor, focus)) return term.clearSelection();
    const [from, to] = before(anchor, focus) ? [anchor, focus] : [focus, anchor];
    const length = (to.y - from.y) * term.cols + (to.x - from.x);
    term.select(from.x, buffer().baseY + from.y, length);
  };

  /** Runs an edit, holding the keys typed meanwhile and sending them after it. */
  const run = (edit: () => Promise<void>) => {
    busy = true;
    void edit().finally(() => {
      busy = false;
      if (queued) options.send(queued);
      queued = '';
    });
  };

  const typed = (event: KeyboardEvent) =>
    [...event.key].length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey;

  return {
    handleKey(event) {
      if (!options.active() || event.isComposing) {
        anchor = null;
        return false;
      }
      if (busy) {
        // Typed meanwhile: it goes after the edit, in order.
        if (typed(event)) queued += event.key;
        else if (event.key === 'Enter' && !event.shiftKey) queued += '\r';
        return true;
      }
      const box = inputBox(rows(), caret());
      if (!box) {
        anchor = null;
        return false;
      }
      const plain = !event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey;
      const move = MOVES[event.key];

      if (move && event.shiftKey && !event.altKey && !event.metaKey) {
        const now = caret();
        dragged = false;
        // A selection made or cleared with the mouse starts again here.
        if (!term.hasSelection()) anchor = null;
        anchor ??= now;
        // Up on the first row and down on the last would go through the
        // agent's history: the selection stops at the edge of the box.
        if ((move === 'up' && now.y === box.top) || (move === 'down' && now.y === box.bottom)) {
          return true;
        }
        options.send(keys(move, event.ctrlKey));
        run(async () => {
          await moved(now);
          show();
        });
        return true;
      }

      if ((event.key === 'Delete' || event.key === 'Backspace') && plain) {
        const range = selected(box);
        dragged = false;
        if (!range) return false;
        term.clearSelection();
        anchor = null;
        run(() => deleteRange(range.start, range.end));
        return true;
      }

      if (typed(event)) {
        const range = selected(box);
        anchor = null;
        dragged = false;
        if (!range) return false;
        // Typing over a selection replaces it.
        term.clearSelection();
        queued = event.key;
        run(() => deleteRange(range.start, range.end));
        return true;
      }

      if (event.key === 'Escape' && plain && anchor) {
        anchor = null;
        term.clearSelection();
        return true;
      }
      if (!MODIFIER_KEYS.has(event.key)) {
        anchor = null;
        dragged = false;
      }
      return false;
    },
  };
}

/** Keys that are held, not typed. Pressing one changes nothing by itself. */
const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta']);
