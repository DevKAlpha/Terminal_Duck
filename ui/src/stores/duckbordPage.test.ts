import { describe, expect, it, vi } from 'vitest';
import { createPagePlacer, type PagePlace } from './duckbordPage';

const at = (width: number, board: string | null = 'a'): PagePlace => ({
  board,
  area: { x: 0, y: 0, width, height: 10 },
});

/** A page that takes its time: each order ends when the test says. */
function slowPage() {
  const orders: string[] = [];
  const ends: (() => void)[] = [];
  const wait = (order: string) => {
    orders.push(order);
    return new Promise<void>((end) => ends.push(end));
  };
  const place = createPagePlacer(
    ({ board, area }) => wait(`${board} ${area.width}`),
    () => wait('hide'),
  );
  const end = async () => {
    ends.shift()?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { orders, place, end };
}

describe('createPagePlacer', () => {
  it('jumps to the last place asked for', async () => {
    const { orders, place, end } = slowPage();
    void place(at(1));
    void place(at(2));
    void place(at(3));
    await end();
    await end();
    expect(orders).toEqual(['a 1', 'a 3']);
  });

  it('ends hidden when it was hidden while it was being shown', async () => {
    const { orders, place, end } = slowPage();
    void place(at(1));
    void place(null);
    await end();
    await end();
    expect(orders).toEqual(['a 1', 'hide']);
  });

  it('asks nothing when nothing changed', async () => {
    const { orders, place, end } = slowPage();
    void place(null);
    void place(at(1));
    await end();
    void place(at(1));
    expect(orders).toEqual(['a 1']);
  });

  it('says why it could not, and goes on with the next', async () => {
    const show = vi.fn().mockRejectedValueOnce('no room').mockResolvedValue(undefined);
    const place = createPagePlacer(show, () => Promise.resolve());
    const failed = vi.fn();
    await place(at(1), failed);
    expect(failed).toHaveBeenCalledWith('no room');
    await place(at(2), failed);
    expect(show).toHaveBeenCalledTimes(2);
    expect(failed).toHaveBeenCalledTimes(1);
  });
});
