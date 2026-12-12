import { describe, expect, it } from 'vitest';
import { loudness } from './duckSound';

describe('loudness', () => {
  it('makes the middle of the scale clearly heard', () => {
    expect(loudness(0.5)).toBeGreaterThan(0.7);
    expect(loudness(1)).toBe(1);
  });

  it('keeps silence silent and stays in range', () => {
    expect(loudness(0)).toBe(0);
    expect(loudness(-1)).toBe(0);
    expect(loudness(3)).toBe(1);
  });
});
