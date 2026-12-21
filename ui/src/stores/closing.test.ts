import { describe, expect, it } from 'vitest';
import type { Place } from '../ipc';
import { closingChoices, samePath } from './closing';
import type { Project, Tab, TerminalSet } from './tabs';

const place = (path: string, label = path): Place => ({
  path,
  label,
  branch: null,
  can_open: true,
  needs: [],
});

const tab = (id: number, projectId: string | null, more: Partial<Tab> = {}): Tab => ({
  id,
  title: `T${id}`,
  shellId: 'pwsh',
  projectId,
  started: true,
  ...more,
});

const projects: Project[] = [
  { id: 'web', name: 'web', path: 'C:\\work\\web' },
  { id: 'api', name: 'api', path: 'C:\\work\\api', start: 'C:\\work\\api\\src' },
];
const sets: TerminalSet[] = [{ id: 's1', name: 'Agentes', projectId: 'web' }];

describe('samePath', () => {
  it('ignores case, the kind of slash and a slash at the end', () => {
    expect(samePath('C:\\Work\\Web\\', 'c:/work/web')).toBe(true);
    expect(samePath('C:\\work\\web', 'C:\\work\\web2')).toBe(false);
  });
});

describe('closingChoices', () => {
  it('offers the terminals of projects that are not where they would start', () => {
    const tabs = [
      tab(1, 'web'),
      tab(2, 'web', { setId: 's1' }),
      tab(3, 'api'),
      tab(4, 'api'),
      tab(5, 'web', { folder: 'C:\\work\\web\\ui' }),
    ];
    const places = {
      1: place('C:\\work\\web'),
      2: place('C:\\work\\web\\docs'),
      // The start folder of its project, not the project's folder.
      3: place('C:\\work\\api\\src'),
      4: place('C:\\work\\api'),
      // The folder kept for it last time.
      5: place('C:\\work\\web\\ui\\'),
    };

    const { terminals, general } = closingChoices(
      { tabs, projects, sets, activeId: 1 },
      places,
      null,
    );

    expect(terminals.map((choice) => [choice.tabId, choice.group, choice.folder])).toEqual([
      [2, 'web · Agentes', 'C:\\work\\web\\docs'],
      [4, 'api', 'C:\\work\\api'],
    ]);
    expect(general).toBeNull();
  });

  it('leaves out one-off work, terminals not started and folders of other machines', () => {
    const tabs = [
      tab(1, 'web', { transient: true }),
      tab(2, 'web', { started: false }),
      tab(3, 'web'),
    ];
    const places = {
      1: place('C:\\tmp'),
      2: place('C:\\tmp'),
      3: { ...place('/home/me'), can_open: false },
    };

    const choices = closingChoices({ tabs, projects, sets, activeId: null }, places, null);

    expect(choices).toEqual({ terminals: [], general: null });
  });

  it('offers the folder of a General terminal as the start folder, the one on screen first', () => {
    const tabs = [tab(1, null), tab(2, null), tab(3, null)];
    const places = {
      1: place('C:\\Users\\me', '~'),
      2: place('C:\\work\\notes', '~\\..\\work\\notes'),
      3: place('C:\\work\\other', '~\\..\\work\\other'),
    };

    expect(
      closingChoices({ tabs, projects, sets, activeId: 3 }, places, null).general,
    ).toMatchObject({
      tabId: 3,
      folder: 'C:\\work\\other',
    });
    expect(closingChoices({ tabs, projects, sets, activeId: 1 }, places, null).general?.tabId).toBe(
      2,
    );
    // Already the start folder: nothing to offer for it.
    const atStart = closingChoices(
      { tabs: [tab(2, null)], projects, sets, activeId: 2 },
      places,
      'c:/work/notes',
    );
    expect(atStart.general).toBeNull();
  });
});
