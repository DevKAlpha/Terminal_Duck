import { beforeEach, describe, expect, it } from 'vitest';
import { isOnline, useNetwork } from './network';

describe('network', () => {
  beforeEach(() => useNetwork.setState({ offlineSince: null }));

  it('is online only with a network and, where Windows says, internet', () => {
    expect(isOnline(null, true)).toBe(true);
    expect(isOnline(true, true)).toBe(true);
    expect(isOnline(false, true)).toBe(false);
    expect(isOnline(null, false)).toBe(false);
    expect(isOnline(true, false)).toBe(false);
  });

  it('keeps when the internet went until it comes back', () => {
    const { setOnline } = useNetwork.getState();
    setOnline(false, 100);
    setOnline(false, 200);
    expect(useNetwork.getState().offlineSince).toBe(100);
    setOnline(true, 300);
    expect(useNetwork.getState().offlineSince).toBeNull();
    setOnline(false, 400);
    expect(useNetwork.getState().offlineSince).toBe(400);
  });
});
