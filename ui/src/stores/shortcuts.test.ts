import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  bindingsFrom,
  checkCombo,
  DEFAULT_BINDINGS,
  forAction,
  formatCombo,
  isAction,
  matchShortcut,
  parseCombo,
  shortcutLabel,
  type KeyLike,
} from './shortcuts';

/** A key press: `ctrl+shift+t`, `f1`, `ctrl+1`. */
function press(combo: string): KeyLike {
  const parts = combo.split('+');
  // "ctrl++" ends in an empty part: the key is the plus sign itself.
  const key = parts[parts.length - 1] === '' ? '+' : parts[parts.length - 1]!;
  const held = new Set(parts.slice(0, -1));
  return {
    key,
    ctrlKey: held.has('ctrl'),
    shiftKey: held.has('shift'),
    altKey: held.has('alt'),
    metaKey: held.has('meta'),
  };
}

const id = (combo: string, bindings = DEFAULT_BINDINGS) =>
  matchShortcut(press(combo), bindings)?.id ?? null;

describe('the factory shortcuts', () => {
  it('recognises the Ctrl+Shift+letter shortcuts in any case', () => {
    expect(id('ctrl+shift+T')).toBe('new-tab');
    expect(id('ctrl+shift+t')).toBe('new-tab');
    expect(id('ctrl+shift+W')).toBe('close-tab');
    expect(id('F2')).toBe('rename-tab');
    expect(id('ctrl+shift+B')).toBe('toggle-sidebar');
    expect(id('ctrl+shift+D')).toBe('toggle-split');
    expect(id('ctrl+shift+E')).toBe('other-half');
    expect(id('ctrl+shift+P')).toBe('templates-menu');
    expect(id('ctrl+shift+R')).toBe('remote-menu');
    expect(id('ctrl+shift+A')).toBe('autopilot');
  });

  it('moves between terminals and projects', () => {
    expect(id('ctrl+Tab')).toBe('next-tab');
    expect(id('ctrl+shift+Tab')).toBe('previous-tab');
    expect(id('ctrl+shift+ArrowDown')).toBe('next-project');
    expect(id('ctrl+shift+ArrowUp')).toBe('previous-project');
    expect(id('ctrl+shift+PageUp')).toBe('move-tab-left');
    expect(id('ctrl+shift+PageDown')).toBe('move-tab-right');
  });

  it('goes to a terminal by its number, counted from 1', () => {
    expect(matchShortcut(press('ctrl+1'))).toEqual({ id: 'go-to-tab', index: 0 });
    expect(matchShortcut(press('ctrl+9'))).toEqual({ id: 'go-to-tab', index: 8 });
  });

  it('keeps the zoom keys as they were', () => {
    expect(id('ctrl++')).toBe('zoom-in');
    expect(id('ctrl+shift++')).toBe('zoom-in');
    expect(id('ctrl+=')).toBe('zoom-in');
    expect(id('ctrl+-')).toBe('zoom-out');
    expect(id('ctrl+0')).toBe('zoom-reset');
  });

  it('gives the arrows to the half that should grow', () => {
    expect(id('ctrl+shift+ArrowRight')).toBe('grow-left');
    expect(id('ctrl+shift+ArrowLeft')).toBe('grow-right');
  });

  it('has two keys that need nothing held', () => {
    expect(id('F1')).toBe('help');
    expect(id('F11')).toBe('fullscreen');
  });

  it('leaves to the shell every key that is its own, and the edit keys to the terminal', () => {
    for (const combo of [
      'a',
      'Enter',
      'Tab',
      'ArrowUp',
      'ctrl+c',
      'ctrl+r',
      'ctrl+d',
      'ctrl+ArrowLeft',
      'shift+ArrowLeft',
      'shift+F1',
      'ctrl+shift+c',
      'ctrl+shift+v',
      'ctrl+shift+1',
    ]) {
      expect(id(combo), combo).toBeNull();
    }
  });

  it('uses neither Alt nor the system key', () => {
    expect(id('ctrl+alt+shift+T')).toBeNull();
    expect(id('alt+F1')).toBeNull();
    expect(id('meta+ctrl+1')).toBeNull();
    expect(id('alt+ArrowLeft')).toBeNull();
  });

  it('knows the edit keys the terminal handles', () => {
    expect(isAction(press('ctrl+shift+c'), 'copy', DEFAULT_BINDINGS)).toBe(true);
    expect(isAction(press('ctrl+v'), 'paste', DEFAULT_BINDINGS)).toBe(true);
    expect(isAction(press('ctrl+shift+v'), 'paste', DEFAULT_BINDINGS)).toBe(true);
    expect(isAction(press('Tab'), 'accept-suggestion', DEFAULT_BINDINGS)).toBe(true);
    expect(isAction(press('ctrl+.'), 'apply-fix', DEFAULT_BINDINGS)).toBe(true);
    expect(isAction(press('shift+Enter'), 'newline', DEFAULT_BINDINGS)).toBe(true);
  });

  it('lists every action once, each with keys that read', () => {
    const ids = ACTIONS.map((action) => action.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const action of ACTIONS) {
      for (const text of action.defaults) expect(parseCombo(text), text).not.toBeNull();
    }
  });
});

describe('combinations', () => {
  it('read and write back the same', () => {
    for (const text of [
      'Ctrl+Shift+T',
      'Ctrl++',
      'Ctrl+Shift+↓',
      'F1',
      'Alt+1-9',
      'Shift+Enter',
      'Ctrl+.',
    ]) {
      expect(formatCombo(parseCombo(text)!)).toBe(text);
    }
    expect(parseCombo('ctrl+shift+arrowdown')).toEqual(parseCombo('Ctrl+Shift+↓'));
    expect(parseCombo('Ctrl+')).toBeNull();
    expect(parseCombo('Ctrl+Nada')).toBeNull();
  });

  it('take the physical letter when a layout turns Alt+letter into a sign', () => {
    const pressed = {
      key: '∫',
      code: 'KeyB',
      ctrlKey: true,
      shiftKey: false,
      altKey: true,
      metaKey: false,
    };
    const { bindings } = bindingsFrom({ 'toggle-sidebar': 'Ctrl+Alt+B' });

    expect(matchShortcut(pressed, bindings)?.id).toBe('toggle-sidebar');
  });
});

describe('the keys the user chose', () => {
  const { bindings, ignored } = bindingsFrom({
    'toggle-sidebar': 'Ctrl+Alt+B',
    'go-to-tab': 'Alt+1-9',
    paste: 'Ctrl+Alt+V',
    nothing: 'Ctrl+K',
    'new-tab': 'nonsense+keys',
  });

  it('replace the factory keys of that action only', () => {
    expect(id('ctrl+alt+b', bindings)).toBe('toggle-sidebar');
    expect(id('ctrl+shift+b', bindings)).toBeNull();
    expect(id('ctrl+shift+t', bindings)).toBe('new-tab');
    expect(matchShortcut(press('alt+3'), bindings)).toEqual({ id: 'go-to-tab', index: 2 });
    expect(isAction(press('ctrl+alt+v'), 'paste', bindings)).toBe(true);
    expect(isAction(press('ctrl+v'), 'paste', bindings)).toBe(false);
  });

  it('leave out lines that name no action or no keys', () => {
    expect(ignored).toEqual(['nothing', 'new-tab']);
  });

  it('show in the labels', () => {
    expect(shortcutLabel('toggle-sidebar', bindings)).toBe('Ctrl+Alt+B');
    expect(shortcutLabel('zoom-in')).toBe('Ctrl++ o Ctrl+Shift++ o Ctrl+=');
  });
});

describe('checkCombo', () => {
  const check = (text: string, action: Parameters<typeof checkCombo>[1]) =>
    checkCombo(forAction(action, parseCombo(text)!), action, DEFAULT_BINDINGS);

  it('refuses keys another action uses, and says which', () => {
    expect(check('Ctrl+Shift+T', 'toggle-sidebar').error).toBe('Ya la usa «Nueva terminal».');
    expect(check('Ctrl+5', 'toggle-sidebar').error).toContain('Ir a la terminal 1 a 9');
  });

  it('refuses keys that only type, and Ctrl+C', () => {
    expect(check('B', 'toggle-sidebar').error).toBeDefined();
    expect(check('Enter', 'new-tab').error).toBeDefined();
    expect(check('Ctrl+C', 'copy').error).toContain('interrumpe');
  });

  it('lets the terminal use moving keys, and F keys anywhere', () => {
    expect(check('End', 'accept-suggestion')).toEqual({});
    expect(check('Home', 'new-tab').error).toBeDefined();
    expect(check('F3', 'new-tab')).toEqual({});
    expect(check('F2', 'new-tab').error).toContain('Cambiar el nombre');
  });

  it('warns about keys a shell uses, without refusing them', () => {
    expect(check('Ctrl+K', 'toggle-sidebar').warning).toContain('dejará de llegarles');
    expect(check('Ctrl+Alt+B', 'toggle-sidebar')).toEqual({});
  });

  it('keeps the numbers for going to a terminal', () => {
    expect(forAction('go-to-tab', parseCombo('Alt+3')!).key).toBe('1-9');
    expect(check('Alt+3', 'go-to-tab')).toEqual({});
  });
});
