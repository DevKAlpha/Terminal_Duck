import { describe, expect, it } from 'vitest';
import { tabDensity, tabMinEm } from './tabLayout';

describe('room of the tabs', () => {
  it('is plenty with few tabs, crowded with many, and tight with very many', () => {
    // 1300 pixels with a letter of 16: 81 letters.
    expect(tabDensity(1300, 4, 16)).toBe('roomy');
    expect(tabDensity(1300, 6, 16)).toBe('crowded');
    expect(tabDensity(1300, 9, 16)).toBe('tight');
  });

  it('is plenty with no tabs, or before the letter is known', () => {
    expect(tabDensity(1300, 0, 16)).toBe('roomy');
    expect(tabDensity(1300, 6, 0)).toBe('roomy');
  });
});

describe('narrowest tab', () => {
  const none = { duck: false, autopilot: false, badge: false, pairs: 0 };

  it('keeps room for a few letters of the name and the ×', () => {
    expect(tabMinEm(none)).toBe(5.6);
  });

  it('grows with each mark, so the marks never pile up', () => {
    const plain = tabMinEm(none);
    const busy = tabMinEm({ duck: true, autopilot: true, badge: true, pairs: 2 });
    expect(busy).toBeGreaterThan(plain + 1.9 + 1.3 + 1.7 + 2 * 2.2 - 0.01);
    expect(tabMinEm({ ...none, pairs: 1 })).toBeLessThan(tabMinEm({ ...none, pairs: 2 }));
  });

  it('keeps a few letters of the folder when it shows', () => {
    expect(tabMinEm({ ...none, folder: true })).toBe(tabMinEm(none) + 5);
  });
});
