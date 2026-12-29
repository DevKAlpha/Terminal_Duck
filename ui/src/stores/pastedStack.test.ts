import { describe, expect, it } from 'vitest';
import {
  MAX_PASTED,
  PASTED_FOR_MS,
  addPasted,
  duePasted,
  nextDue,
  removePasted,
  restartPasted,
} from './pastedStack';

describe('pile of pasted pictures', () => {
  it('puts the newest paste on top, and keeps a few', () => {
    let stack = addPasted([], ['a.png'], 'Pegada como ruta', 0);
    stack = addPasted(stack, ['b.png'], 'Pegada como ruta', 10);
    expect(stack.map((item) => item.paths[0])).toEqual(['b.png', 'a.png']);
    for (let at = 0; at < MAX_PASTED + 2; at++) stack = addPasted(stack, [`${at}.png`], '', at);
    expect(stack).toHaveLength(MAX_PASTED);
    expect(stack[0]!.paths[0]).toBe(`${MAX_PASTED + 1}.png`);
    expect(new Set(stack.map((item) => item.id)).size).toBe(MAX_PASTED);
  });

  it('lets each card go when its time is up, one by one', () => {
    const stack = addPasted(addPasted([], ['a.png'], '', 0), ['b.png'], '', 2000);
    const [b, a] = stack;
    expect(nextDue(stack)).toBe(PASTED_FOR_MS);
    expect(duePasted(stack, PASTED_FOR_MS - 1)).toEqual([]);
    expect(duePasted(stack, PASTED_FOR_MS)).toEqual([a!.id]);
    expect(duePasted(stack, 2000 + PASTED_FOR_MS)).toEqual([b!.id, a!.id]);
    expect(nextDue([])).toBeNull();
  });

  it('closes one card or all of them', () => {
    const stack = addPasted(addPasted([], ['a.png'], '', 0), ['b.png'], '', 0);
    expect(removePasted(stack, [stack[0]!.id]).map((item) => item.paths[0])).toEqual(['a.png']);
    expect(
      removePasted(
        stack,
        stack.map((item) => item.id),
      ),
    ).toEqual([]);
  });

  it('gives every card its whole time again when the pointer leaves', () => {
    const stack = addPasted(addPasted([], ['a.png'], '', 0), ['b.png'], '', 3000);
    const again = restartPasted(stack, 4500);
    expect(duePasted(again, 4500 + PASTED_FOR_MS - 1)).toEqual([]);
    expect(nextDue(again)).toBe(4500 + PASTED_FOR_MS);
  });
});
