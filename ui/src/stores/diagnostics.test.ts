import { describe, expect, it, vi } from 'vitest';
import type { Fault } from '../ipc';

vi.mock('../ipc', () => ({}));

const { faultKey, faultText, timesText, whenText, withFault } = await import('./diagnostics');

const fault = (over: Partial<Fault> = {}): Fault => ({
  area: 'pty',
  code: 'exited_early',
  message: 'PowerShell se cerró con el código 1 a los 300 ms de abrirse.',
  level: 'error',
  since: '0.3.0',
  version: '0.3.0',
  first_seen: 10,
  last_seen: 20,
  count: 1,
  seen: false,
  ...over,
});

describe('faults in words', () => {
  it('says what happened by area and code', () => {
    expect(faultText(fault())).toBe('Un shell se cerró solo nada más abrirse');
    expect(faultText(fault({ area: 'panic', code: 'crash' }))).toBe('La app se cerró de golpe');
    expect(faultText(fault({ area: 'ipc', code: 'save_session' }))).toBe(
      'Falló una orden de la ventana (save_session)',
    );
    expect(faultText(fault({ area: 'otro', code: 'raro' }))).toBe('otro/raro');
  });

  it('counts times and writes moments in the user’s own time', () => {
    expect(timesText(1)).toBe('1 vez');
    expect(timesText(4)).toBe('4 veces');
    const when = whenText(Date.UTC(2026, 11, 24, 12, 0), 'es');
    expect(when).toMatch(/24\/12\/26/);
  });
});

describe('withFault', () => {
  it('puts a fault that came back first, once', () => {
    const a = fault({ code: 'a', first_seen: 1 });
    const b = fault({ code: 'b', first_seen: 2 });
    const again = { ...a, count: 2, last_seen: 99 };
    expect(withFault([b, a], again)).toEqual([again, b]);
    expect(withFault([b], a).map(faultKey)).toEqual([faultKey(a), faultKey(b)]);
  });
});
