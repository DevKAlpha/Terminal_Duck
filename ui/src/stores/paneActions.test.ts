import { describe, expect, it } from 'vitest';
import { registerPaneActions, runPaneAction } from './paneActions';

describe('pane actions', () => {
  it('runs the action of the terminal asked for, while it lives', () => {
    const stop = registerPaneActions(7, { 'show-folded': () => true });

    expect(runPaneAction(7, 'show-folded')).toBe(true);
    expect(runPaneAction(8, 'show-folded')).toBe(false);
    expect(runPaneAction(null, 'show-folded')).toBe(false);

    stop();
    expect(runPaneAction(7, 'show-folded')).toBe(false);
  });

  it('a pane that registered again is not removed by the old one', () => {
    const old = registerPaneActions(3, { 'show-folded': () => false });
    registerPaneActions(3, { 'show-folded': () => true });

    old();

    expect(runPaneAction(3, 'show-folded')).toBe(true);
  });
});
