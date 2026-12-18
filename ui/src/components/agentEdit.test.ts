import type { Terminal } from '@xterm/xterm';
import { describe, expect, it } from 'vitest';
import { attachAgentEdit } from './agentEdit';

const RULE = '─';

/**
 * Claude Code's box as seen live (2.1.348), reduced to what the edit reads:
 * the text wraps at spaces, and the space at a break is not drawn; a word
 * longer than a row is cut. Rows are filled with spaces. The box sits at
 * the bottom of the screen, between two lines, so it moves when the text
 * takes fewer rows. Arrows move the caret one character, Backspace deletes
 * the one before it, other characters are typed.
 */
class FakeClaude {
  caret: number;
  /** What it marked after a drag, as offsets into the text. */
  marked: [number, number] | null = null;
  /** Ignores the arrows: the caret never goes where the edit expects. */
  frozen = false;
  sent = '';
  private listeners = new Set<() => void>();

  constructor(
    public text: string,
    readonly cols = 24,
    readonly rows = 10,
  ) {
    this.caret = text.length;
  }

  /** Each row of the box: the stretch of the text drawn on it. */
  layout() {
    const width = this.cols - 2;
    const rows: { start: number; end: number }[] = [];
    let at = 0;
    for (;;) {
      if (this.text.length - at <= width) {
        rows.push({ start: at, end: this.text.length });
        return rows;
      }
      const space = this.text.lastIndexOf(' ', at + width);
      if (space > at) {
        rows.push({ start: at, end: space });
        at = space + 1;
      } else {
        rows.push({ start: at, end: at + width });
        at += width;
      }
    }
  }

  private top() {
    return this.rows - 2 - this.layout().length;
  }

  cursor() {
    const rows = this.layout();
    let index = 0;
    rows.forEach((row, i) => {
      if (row.start <= this.caret) index = i;
    });
    return { x: 2 + this.caret - rows[index]!.start, y: this.top() + index };
  }

  screen(): string[] {
    const rows = this.layout();
    const top = this.top();
    const pad = (row: string) => row.padEnd(this.cols, ' ');
    return Array.from({ length: this.rows }, (_, y) => {
      if (y === top - 1 || y === this.rows - 2) return RULE.repeat(this.cols);
      if (y === this.rows - 1) return pad('  ⏸ manual mode on');
      const row = rows[y - top];
      if (!row) return '';
      return pad((y === top ? '❯\u00a0' : '  ') + this.text.slice(row.start, row.end));
    });
  }

  /** Whether the cell at `x` of screen row `y` shows marked text. */
  isMarked(x: number, y: number) {
    const row = this.layout()[y - this.top()];
    if (!row || !this.marked || x < 2) return false;
    const offset = row.start + x - 2;
    return offset < row.end && offset >= this.marked[0] && offset < this.marked[1];
  }

  listen(listener: () => void) {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  }

  receive(data: string) {
    this.sent += data;
    let rest = data;
    while (rest) {
      if (rest.startsWith('\x1b[C') || rest.startsWith('\x1b[D')) {
        if (!this.frozen) {
          const step = rest[2] === 'C' ? 1 : -1;
          this.caret = Math.min(this.text.length, Math.max(0, this.caret + step));
        }
        rest = rest.slice(3);
      } else if (rest[0] === '\x7f') {
        if (this.caret > 0) {
          this.text = this.text.slice(0, this.caret - 1) + this.text.slice(this.caret);
          this.caret--;
        }
        this.marked = null;
        rest = rest.slice(1);
      } else {
        const char = [...rest][0]!;
        this.text = this.text.slice(0, this.caret) + char + this.text.slice(this.caret);
        this.caret += char.length;
        rest = rest.slice(char.length);
      }
    }
    setTimeout(() => this.listeners.forEach((listener) => listener()), 2);
  }
}

/** A terminal showing the fake, with the parts of xterm.js the edit uses. */
function terminalOf(claude: FakeClaude) {
  let selection: { x: number; y: number; length: number } | null = null;
  const pointer: Record<string, ((event: Partial<PointerEvent>) => void)[]> = {};
  const lineOf = (text: string, y: number) => ({
    translateToString: () => text,
    getCell: (x: number) => ({
      getWidth: () => 1,
      getChars: () => text[x] ?? '',
      getBgColorMode: () => (claude.isMarked(x, y) ? 1 : 0),
      getBgColor: () => 4,
    }),
  });
  const term = {
    rows: claude.rows,
    cols: claude.cols,
    modes: { applicationCursorKeysMode: false },
    buffer: {
      get active() {
        const screen = claude.screen();
        const cursor = claude.cursor();
        return {
          cursorX: cursor.x,
          cursorY: cursor.y,
          baseY: 0,
          getLine: (y: number) => (screen[y] === undefined ? undefined : lineOf(screen[y], y)),
        };
      },
    },
    onWriteParsed: (listener: () => void) => claude.listen(listener),
    getSelectionPosition: () => {
      if (!selection) return undefined;
      const end = selection.x + selection.length;
      return {
        start: { x: selection.x, y: selection.y },
        end: { x: end % claude.cols, y: selection.y + Math.floor(end / claude.cols) },
      };
    },
    hasSelection: () => selection !== null,
    clearSelection: () => {
      selection = null;
    },
    select: (x: number, y: number, length: number) => {
      selection = { x, y, length };
    },
    element: {
      addEventListener: (type: string, listener: (event: Partial<PointerEvent>) => void) => {
        (pointer[type] ??= []).push(listener);
      },
    },
  };
  const edit = attachAgentEdit(term as unknown as Terminal, {
    active: () => true,
    send: (data) => claude.receive(data),
  });
  return {
    edit,
    term,
    /** Presses a key; returns whether the edit took it. */
    press: (key: string, mods: { shift?: boolean; ctrl?: boolean } = {}) =>
      edit.handleKey({
        key,
        shiftKey: !!mods.shift,
        ctrlKey: !!mods.ctrl,
        altKey: false,
        metaKey: false,
        isComposing: false,
      } as KeyboardEvent),
    drag: (from: number, to: number) => {
      pointer.pointerdown?.forEach((listener) => listener({ clientX: from, clientY: 5 }));
      pointer.pointerup?.forEach((listener) => listener({ clientX: to, clientY: 5 }));
    },
  };
}

/** Waits until the fake has received nothing for a while: the edit is over. */
async function settled(claude: FakeClaude) {
  let seen = -1;
  while (seen !== claude.sent.length) {
    seen = claude.sent.length;
    await new Promise((resolve) => setTimeout(resolve, 450));
  }
}

describe('attachAgentEdit', () => {
  it('Shift and the arrows select, Backspace deletes the selection', async () => {
    const claude = new FakeClaude('hola mundo bonito');
    const { press, term } = terminalOf(claude);
    for (let i = 0; i < 6; i++) {
      expect(press('ArrowLeft', { shift: true })).toBe(true);
      await settled(claude);
    }
    expect(term.getSelectionPosition()).toEqual({ start: { x: 13, y: 7 }, end: { x: 19, y: 7 } });
    expect(press('Backspace')).toBe(true);
    await settled(claude);
    expect(claude.text).toBe('hola mundo ');
  });

  it('deletes a selection over rows exactly, though the box moves as the text shrinks', async () => {
    // Width 22: "uno dos tres cuatro" | "cinco seis siete ocho" | "nueve diez".
    const claude = new FakeClaude('uno dos tres cuatro cinco seis siete ocho nueve diez');
    const { press, term } = terminalOf(claude);
    expect(claude.screen()[5]).toContain('uno dos tres cuatro');
    // From "tres" (row 5) to "seis" included (row 6), with the mouse.
    term.select(10, 5, 24 + 2 + 10 - 10);
    expect(press('Delete')).toBe(true);
    await settled(claude);
    expect(claude.text).toBe('uno dos  siete ocho nueve diez');
    expect(claude.caret).toBe(8);
  });

  it('a word cut at the end of a row: nothing hides between the rows', async () => {
    const claude = new FakeClaude('abcdefghijklmnopqrstuvwxyz0123456789');
    const { press, term } = terminalOf(claude);
    // Row 6 holds the first 22 characters; select "uvwxyz01": end of 6, start of 7.
    term.select(22, 6, 2 + 2 + 6);
    expect(press('Backspace')).toBe(true);
    await settled(claude);
    expect(claude.text).toBe('abcdefghijklmnopqrst23456789');
  });

  it('typing over a selection replaces it', async () => {
    const claude = new FakeClaude('hola mundo bonito');
    const { press, term } = terminalOf(claude);
    term.select(7, 7, 5);
    expect(press('z')).toBe(true);
    await settled(claude);
    expect(claude.text).toBe('hola z bonito');
  });

  it('what Claude Code marked is a selection only right after a drag', async () => {
    const claude = new FakeClaude('hola mundo bonito');
    const { press, drag } = terminalOf(claude);
    claude.marked = [5, 10];
    // Marked, but not by a drag: Backspace is Claude Code's own.
    expect(press('Backspace')).toBe(false);
    drag(40, 90);
    expect(press('Backspace')).toBe(true);
    await settled(claude);
    expect(claude.text).toBe('hola  bonito');
    // A key that moves the caret ends it.
    claude.marked = [0, 4];
    drag(10, 60);
    expect(press('End')).toBe(false);
    expect(press('Backspace')).toBe(false);
  });

  it('deletes nothing when the caret does not go where expected', async () => {
    const claude = new FakeClaude('hola mundo bonito');
    const { press, term } = terminalOf(claude);
    claude.caret = 2;
    claude.frozen = true;
    term.select(7, 7, 5);
    expect(press('Delete')).toBe(true);
    await settled(claude);
    expect(claude.text).toBe('hola mundo bonito');
    expect(claude.sent).not.toContain('\x7f');
  });

  it('leaves keys alone outside the box, or with nothing selected', () => {
    const claude = new FakeClaude('hola');
    const { press, term } = terminalOf(claude);
    expect(press('Backspace')).toBe(false);
    expect(press('a')).toBe(false);
    term.select(0, 1, 5);
    expect(press('Delete')).toBe(false);
  });
});
