import { useSyncExternalStore } from 'react';

/**
 * Clocks for the small ducks on screen, one per pace: the ducks of one pace
 * move in step, and a clock ticks only while at least one of them is drawn.
 * A sleeping duck needs a tick a second, a swimming one seven.
 */
interface Clock {
  now: number;
  subscribe: (listener: () => void) => () => void;
  read: () => number;
}

const clocks = new Map<number, Clock>();

function clockOf(ms: number): Clock {
  const known = clocks.get(ms);
  if (known) return known;
  const listeners = new Set<() => void>();
  let timer = 0;
  const clock: Clock = {
    now: Date.now(),
    subscribe: (listener) => {
      listeners.add(listener);
      if (listeners.size === 1) {
        clock.now = Date.now();
        timer = window.setInterval(() => {
          clock.now = Date.now();
          for (const notify of listeners) notify();
        }, ms);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.clearInterval(timer);
      };
    },
    read: () => clock.now,
  };
  clocks.set(ms, clock);
  return clock;
}

/** `Date.now()`, brought up to date every `ms` while the component is drawn. */
export function useClock(ms: number): number {
  const clock = clockOf(ms);
  return useSyncExternalStore(clock.subscribe, clock.read);
}
