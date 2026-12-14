/**
 * What a terminal pane can do when a shortcut of the window asks, by tab id.
 * The pane registers its actions while it lives; the window calls the one
 * of the terminal on screen. An action answers whether it had something to
 * do: if not, the key goes on to the program, as if it were not ours.
 */
type PaneAction = 'show-folded';

const actions = new Map<number, Partial<Record<PaneAction, () => boolean>>>();

/** Registers what the pane of tab `tabId` does. Returns a function that removes it. */
export function registerPaneActions(
  tabId: number,
  handlers: Partial<Record<PaneAction, () => boolean>>,
): () => void {
  actions.set(tabId, handlers);
  return () => {
    if (actions.get(tabId) === handlers) actions.delete(tabId);
  };
}

/** Runs `action` in the pane of tab `tabId`. `false` when it had nothing to do. */
export function runPaneAction(tabId: number | null, action: PaneAction): boolean {
  if (tabId === null) return false;
  return actions.get(tabId)?.[action]?.() ?? false;
}
