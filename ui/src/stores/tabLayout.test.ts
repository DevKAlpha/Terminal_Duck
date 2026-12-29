import { describe, expect, it } from 'vitest';
import {
  dropBefore,
  dropMark,
  LAPTOP_SCREEN_PX,
  tabDensity,
  tabMinEm,
  tabsInSight,
  tabWidth,
} from './tabLayout';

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

describe('tabs in sight', () => {
  it('shows 4 on a laptop and 5 on a desktop screen', () => {
    expect(tabsInSight(1366)).toBe(4);
    expect(tabsInSight(1536)).toBe(4);
    expect(tabsInSight(LAPTOP_SCREEN_PX)).toBe(5);
    expect(tabsInSight(2560)).toBe(5);
  });

  it('lets each tab take what it needs while all fit', () => {
    expect(tabWidth(1000, 4, 4, 4, 8)).toBeNull();
    expect(tabWidth(1000, 2, 5, 4, 8)).toBeNull();
  });

  it('fills the row with the tabs in sight when there are more', () => {
    // 1000 less the ends (8) and 3 gaps (12): 980 for 4 tabs.
    expect(tabWidth(1000, 9, 4, 4, 8)).toBe(245);
    // 1000 less the ends (8) and 4 gaps (16): 976 for 5 tabs.
    expect(tabWidth(1000, 6, 5, 4, 8)).toBe(195);
  });
});

describe('dropping a dragged item', () => {
  const items = [
    { id: 1, start: 0, end: 100 },
    { id: 2, start: 104, end: 204 },
    { id: 3, start: 208, end: 308 },
  ];

  it('lands before the first item whose middle is past the pointer', () => {
    expect(dropBefore(items, 10, 3)).toBe(1);
    expect(dropBefore(items, 120, 3)).toBe(2);
    expect(dropBefore(items, 160, 1)).toBe(3);
  });

  it('lands after the last past every middle', () => {
    expect(dropBefore(items, 300, 1)).toBeNull();
  });

  it('skips the item being dragged', () => {
    expect(dropBefore(items, 120, 2)).toBe(3);
  });
});

describe('the mark of a drop', () => {
  const ids = [1, 2, 3];
  const drag = (id: number, before: number | null) => ({ id, group: 'g', before });

  it('shows before the item it lands before, or after the last', () => {
    expect(dropMark(drag(3, 1), 'g', ids, 1)).toBe('before');
    expect(dropMark(drag(1, null), 'g', ids, 3)).toBe('after');
    expect(dropMark(drag(1, null), 'g', ids, 2)).toBeNull();
  });

  it('shows nothing where the item would land on itself', () => {
    expect(dropMark(drag(1, 2), 'g', ids, 2)).toBeNull();
    expect(dropMark(drag(3, null), 'g', ids, 3)).toBeNull();
  });

  it('shows nothing in another group, or with nothing dragged', () => {
    expect(dropMark(drag(3, 1), 'h', ids, 1)).toBeNull();
    expect(dropMark(null, 'g', ids, 1)).toBeNull();
  });
});
