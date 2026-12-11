import { useMemo } from 'react';
import { useSettings } from './settings';
import {
  bindingsFrom,
  DEFAULT_BINDINGS,
  formatCombo,
  shortcutLabel,
  type Bindings,
  type ShortcutId,
} from './shortcuts';

/**
 * The keys of every shortcut now: the factory ones with the user's changes
 * from `[shortcuts]`. Worked out again only when that section changes.
 */
let cachedFor: Record<string, string> | undefined;
let cached: Bindings = DEFAULT_BINDINGS;

export function currentBindings(): Bindings {
  const custom = useSettings.getState().config?.shortcuts;
  if (custom !== cachedFor) {
    cachedFor = custom;
    cached = custom ? bindingsFrom(custom).bindings : DEFAULT_BINDINGS;
  }
  return cached;
}

/** For components: the keys of every shortcut, and the lines of `[shortcuts]` that were left out. */
export function useBindings(): { bindings: Bindings; ignored: string[] } {
  const custom = useSettings((state) => state.config?.shortcuts);
  return useMemo(
    () => (custom ? bindingsFrom(custom) : { bindings: DEFAULT_BINDINGS, ignored: [] }),
    [custom],
  );
}

/**
 * For components: the keys of a shortcut as the user reads them, kept up to
 * date. `first` gives only the first combination, for tight places.
 */
export function useShortcutKeys(): (id: ShortcutId, first?: boolean) => string {
  const { bindings } = useBindings();
  return useMemo(
    () => (id: ShortcutId, first?: boolean) => {
      if (!first) return shortcutLabel(id, bindings);
      const combo = bindings.get(id)?.[0];
      return combo ? formatCombo(combo) : '';
    },
    [bindings],
  );
}
