import { describe, expect, it } from 'vitest';
import { SLOW_CALL_MS, callNote, describeError, isNoise } from './ipcWatch';

describe('which calls go to the log', () => {
  it('writes a call that failed, by its command', () => {
    expect(callNote('save_session', 5, 'disk full')).toEqual({
      level: 'error',
      area: 'ipc',
      code: 'save_session',
      message: 'save_session: disk full',
    });
  });

  it('leaves out failures that are a normal answer, and the log of its own', () => {
    expect(callNote('open_folder', 5, 'gone')).toBeNull();
    expect(callNote('browser_go', 5, 'bad address')).toBeNull();
    expect(callNote('pty_write', 5, 'closed')).toBeNull();
    expect(callNote('diag_record', 5, 'no')).toBeNull();
    expect(callNote('diag_faults', SLOW_CALL_MS * 5)).toBeNull();
  });

  it('writes a slow call unless it is slow by design', () => {
    expect(callNote('history_list', SLOW_CALL_MS)).toBeNull();
    expect(callNote('history_list', SLOW_CALL_MS + 300.4)).toEqual({
      level: 'warn',
      area: 'perf',
      code: 'slow_ipc',
      message: 'history_list tardó 1300 ms.',
    });
    expect(callNote('pick_folder', 60_000)).toBeNull();
    expect(callNote('browser_new_tab', 5000)).toBeNull();
    expect(callNote('pty_spawn', 5000)).toBeNull();
  });
});

describe('describeError', () => {
  it('gives the kind, the message and where it was thrown', () => {
    const error = new TypeError('x is undefined');
    error.stack =
      'TypeError: x is undefined\n    at draw (http://localhost:5183/src/A.tsx:3:5)\n    at run (B.tsx:1:1)';
    expect(describeError(error)).toBe(
      'TypeError: x is undefined | at draw (http://localhost:5183/src/A.tsx:3:5) | at run (B.tsx:1:1)',
    );
  });

  it('takes texts and anything else, cut to a length', () => {
    expect(describeError('plain')).toBe('plain');
    expect(describeError({ code: 3 })).toBe('{"code":3}');
    expect(describeError('x'.repeat(5000))).toHaveLength(2000);
  });

  it('knows the errors that say nothing about the app', () => {
    expect(isNoise('ResizeObserver loop completed with undelivered notifications.')).toBe(true);
    expect(isNoise('Script error.')).toBe(true);
    expect(isNoise('TypeError: x')).toBe(false);
  });
});
