import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShellProfile, Workspace } from '../ipc';
import { nextSetName, persistWorkspace, projectOrder, tabsOf, toWorkspace, useTabs } from './tabs';

const shell = (id: string): ShellProfile => ({ id, name: id.toUpperCase(), program: id, args: [] });

const store = () => useTabs.getState();

/** Opens one terminal per shell id in the active project; returns their ids. */
function openTabs(...shellIds: string[]) {
  const before = new Set(store().tabs.map((tab) => tab.id));
  for (const id of shellIds) store().open(shell(id));
  return store()
    .tabs.filter((tab) => !before.has(tab.id))
    .map((tab) => tab.id);
}

/** Adds a project and returns its id. It becomes the active project. */
function addProject(name: string) {
  store().addProject(name, `/work/${name}`);
  return store().activeProjectId!;
}

beforeEach(() =>
  useTabs.setState({
    projects: [],
    sets: [],
    tabs: [],
    activeProjectId: null,
    activeId: null,
    lastActive: {},
    split: null,
    picked: [],
    pickAnchor: null,
    renamingSet: null,
  }),
);

describe('terminals', () => {
  it('opens a terminal named after its shell and shows it', () => {
    const [first, second] = openTabs('pwsh', 'bash');

    expect(store().tabs.map((tab) => tab.title)).toEqual(['PWSH', 'BASH']);
    expect(first).not.toBe(second);
    expect(store().activeId).toBe(second);
  });

  it('lets a terminal carry its own title and a command to run', () => {
    store().open(shell('pwsh'), { title: 'Install', initialCommand: 'winget list' });

    expect(store().tabs[0]).toMatchObject({
      title: 'Install',
      shellId: 'pwsh',
      initialCommand: 'winget list',
    });
  });

  it('keeps the terminal on screen when another one closes', () => {
    const [first, , third] = openTabs('a', 'b', 'c');

    store().close(first!);

    expect(store().activeId).toBe(third);
  });

  it('shows the terminal that takes the place of a closed one', () => {
    const [, second, third] = openTabs('a', 'b', 'c');
    store().activate(second!);

    store().close(second!);

    expect(store().activeId).toBe(third);
  });

  it('shows the previous terminal when the last one closes', () => {
    const [, second, third] = openTabs('a', 'b', 'c');

    store().close(third!);

    expect(store().activeId).toBe(second);
  });

  it('shows nothing after the only terminal closes', () => {
    const [only] = openTabs('a');

    store().close(only!);

    expect(store()).toMatchObject({ tabs: [], activeId: null });
  });

  it('cycles through terminals and wraps around', () => {
    const [first, , third] = openTabs('a', 'b', 'c');

    store().cycle(1);
    expect(store().activeId).toBe(first);

    store().cycle(-1);
    expect(store().activeId).toBe(third);
  });

  it('renames a terminal', () => {
    const [id] = openTabs('a');

    store().rename(id!, 'Servidor');

    expect(store().tabs[0]!.title).toBe('Servidor');
    expect(store().tabs[0]!.named).toBe(true);
  });

  it('a new terminal is not named, and an empty name gives it back its own', () => {
    const [id] = openTabs('a');
    expect(store().tabs[0]!.named).toBe(false);

    store().rename(id!, 'Servidor');
    store().rename(id!, '  ', 'Windows PowerShell');

    expect(store().tabs[0]).toMatchObject({ title: 'Windows PowerShell', named: false });
  });
});

describe('moving terminals', () => {
  const order = () => tabsOf(store().tabs, store().activeProjectId).map((tab) => tab.id);

  it('puts a terminal before another of its group, or at its end', () => {
    const [a, b, c] = openTabs('pwsh', 'cmd', 'bash');
    store().moveTab(c!, a!);
    expect(order()).toEqual([c, a, b]);
    store().moveTab(c!, null);
    expect(order()).toEqual([a, b, c]);
  });

  it('never takes a terminal out of its group', () => {
    const [general] = openTabs('pwsh');
    addProject('api');
    const [own] = openTabs('cmd');
    const before = store().tabs;
    store().moveTab(own!, general!);
    expect(store().tabs).toBe(before);
  });

  it('leaves the list as it was when nothing moves', () => {
    const [a, b] = openTabs('pwsh', 'cmd');
    const before = store().tabs;
    store().moveTab(a!, b!);
    store().moveTab(b!, null);
    store().moveTab(a!, a!);
    expect(store().tabs).toBe(before);
  });

  it('moves one place with the keyboard, and stops at the edges', () => {
    const [a, b, c] = openTabs('pwsh', 'cmd', 'bash');
    store().nudgeTab(a!, 1);
    expect(order()).toEqual([b, a, c]);
    store().nudgeTab(a!, 1);
    expect(order()).toEqual([b, c, a]);
    store().nudgeTab(a!, 1);
    expect(order()).toEqual([b, c, a]);
    store().nudgeTab(b!, -1);
    expect(order()).toEqual([b, c, a]);
    store().nudgeTab(a!, -1);
    expect(order()).toEqual([b, a, c]);
  });
});

describe('projects', () => {
  it('opens new terminals inside the project on screen', () => {
    const [general] = openTabs('a');
    const web = addProject('web');
    const [inWeb] = openTabs('b');

    expect(tabsOf(store().tabs, null).map((tab) => tab.id)).toEqual([general]);
    expect(tabsOf(store().tabs, web).map((tab) => tab.id)).toEqual([inWeb]);
  });

  it('remembers which terminal each project showed', () => {
    const [general] = openTabs('a');
    const web = addProject('web');
    const [first] = openTabs('b', 'c');
    store().activate(first!);

    store().selectProject(null);
    expect(store().activeId).toBe(general);

    store().selectProject(web);
    expect(store().activeId).toBe(first);
  });

  it('cycles only within the project on screen', () => {
    openTabs('a');
    addProject('web');
    const [first, second] = openTabs('b', 'c');

    store().cycle(1);
    expect(store().activeId).toBe(first);
    store().cycle(1);
    expect(store().activeId).toBe(second);
  });

  it('switches project when a terminal of another one is opened from the list', () => {
    const [general] = openTabs('a');
    addProject('web');

    store().activate(general!);

    expect(store().activeProjectId).toBeNull();
  });

  it('closing a terminal picks a neighbour from the same project only', () => {
    openTabs('a');
    addProject('web');
    const [only] = openTabs('b');

    store().close(only!);

    expect(store().activeId).toBeNull();
    expect(store().tabs).toHaveLength(1);
  });

  it('removing a project closes its terminals and returns to the general group', () => {
    const [general] = openTabs('a');
    const web = addProject('web');
    openTabs('b', 'c');

    store().removeProject(web);

    expect(store().projects).toEqual([]);
    expect(store().tabs.map((tab) => tab.id)).toEqual([general]);
    expect(store()).toMatchObject({ activeProjectId: null, activeId: general });
  });

  it('renames a project', () => {
    const web = addProject('web');

    store().renameProject(web, 'Tienda');

    expect(store().projects[0]).toMatchObject({ name: 'Tienda', path: '/work/web' });
  });
});

describe('saved layout', () => {
  const saved: Workspace = {
    projects: [
      {
        id: 'p1',
        name: 'Web',
        path: '/work/web',
        terminals: [
          { title: 'Servidor', shell_id: 'pwsh', command: null },
          { title: 'Claude Code', shell_id: 'pwsh', command: 'claude' },
        ],
        sets: [
          {
            id: 's1',
            name: 'Agentes',
            terminals: [
              { title: 'Gemini', shell_id: 'pwsh', command: 'gemini' },
              { title: 'Codex', shell_id: 'pwsh', command: 'codex' },
            ],
          },
        ],
      },
    ],
  };

  it('restores each project with as many terminals as it had, all started', () => {
    const [general] = openTabs('a');

    store().restore(saved);

    expect(store().projects).toEqual([{ id: 'p1', name: 'Web', path: '/work/web' }]);
    expect(tabsOf(store().tabs, 'p1').map((tab) => [tab.title, tab.started])).toEqual([
      ['Servidor', true],
      ['Claude Code', true],
    ]);
    expect(tabsOf(store().tabs, 's1')).toHaveLength(2);
    expect(store().tabs.every((tab) => tab.started)).toBe(true);
    // What is on screen does not change.
    expect(store().activeId).toBe(general);
  });

  it('restores the start folder of a project and the folder kept for a terminal', () => {
    const withFolders: Workspace = {
      projects: [
        {
          ...saved.projects[0]!,
          start: '/work/web/app',
          terminals: [
            { title: 'Servidor', shell_id: 'pwsh', command: null, folder: '/work/web/api' },
          ],
        },
      ],
    };

    store().restore(withFolders);

    expect(store().projects[0]!.start).toBe('/work/web/app');
    expect(tabsOf(store().tabs, 'p1')[0]!.folder).toBe('/work/web/api');
    expect(toWorkspace(store())).toEqual(withFolders);
  });

  it('saves the folders the user chose to keep on closing, without moving any terminal', () => {
    store().restore(saved);
    const [servidor, claude] = tabsOf(store().tabs, 'p1');

    const workspace = toWorkspace(store(), { [claude!.id]: '/work/web/ui' });

    expect(workspace.projects[0]!.terminals).toEqual([
      { title: 'Servidor', shell_id: 'pwsh', command: null },
      { title: 'Claude Code', shell_id: 'pwsh', command: 'claude', folder: '/work/web/ui' },
    ]);
    expect(store().tabs.find((tab) => tab.id === claude!.id)!.folder).toBeUndefined();
    expect(servidor).toBeDefined();
  });

  it('a project can start its new terminals in another folder, and back in its own', () => {
    const web = addProject('web');

    store().setProjectStart(web, '/work/web/app');
    expect(store().projects[0]).toEqual({
      id: web,
      name: 'web',
      path: '/work/web',
      start: '/work/web/app',
    });
    store().setProjectStart(web, '/work/web');
    expect(store().projects[0]!.start).toBeUndefined();
    store().setProjectStart(web, '/work/web/app');
    store().setProjectStart(web, null);
    expect(store().projects[0]!.start).toBeUndefined();
  });

  it('keeps the board of DuckBord linked to a project, until it is unlinked', () => {
    const board = { board: 'b1', name: 'Web', web: true };
    store().restore({ projects: [{ ...saved.projects[0]!, duckbord: board }] });
    expect(toWorkspace(store()).projects[0]!.duckbord).toEqual(board);

    store().setProjectBoard('p1', { board: 'b2', name: 'Red' });
    expect(toWorkspace(store()).projects[0]!.duckbord).toEqual({ board: 'b2', name: 'Red' });
    store().setProjectBoard('p1', null);
    expect(toWorkspace(store())).toEqual(saved);
  });

  it('keeps the board up to date only where the user wants, also with another board', () => {
    const link = () => toWorkspace(store()).projects[0]!.duckbord;
    store().restore(saved);
    store().setBoardTracking('p1', true);
    expect(link()).toBeUndefined();

    store().setProjectBoard('p1', { board: 'b1', name: 'Web' });
    expect(link()).toEqual({ board: 'b1', name: 'Web' });
    store().setBoardTracking('p1', true);
    store().setProjectBoard('p1', { board: 'b2', name: 'Red' });
    expect(link()).toEqual({ board: 'b2', name: 'Red', track: true });
    store().setBoardTracking('p1', false);
    expect(link()).toEqual({ board: 'b2', name: 'Red' });

    store().setBoardTracking('p1', true);
    store().setProjectBoard('p1', null);
    expect(toWorkspace(store())).toEqual(saved);
  });

  it('does not save a command that was only typed', () => {
    addProject('web');
    store().open(shell('pwsh'), { title: '#1', typed: 'claude "x"' });

    expect(store().tabs[0]!.typed).toBe('claude "x"');
    expect(JSON.stringify(toWorkspace(store()))).not.toContain('claude');
  });

  it('saves projects with their terminals, and what it restored comes back equal', () => {
    store().restore(saved);

    expect(toWorkspace(store())).toEqual(saved);
  });

  it('leaves out the general group and one-off terminals', () => {
    openTabs('a');
    addProject('web');
    store().open(shell('pwsh'), {
      title: 'Instalar',
      initialCommand: 'npm i -g x',
      transient: true,
    });

    expect(toWorkspace(store()).projects[0]!.terminals).toEqual([]);
  });

  it('saves when the layout changes and not when the user only switches terminals', () => {
    const save = vi.fn();
    addProject('web');
    const [first] = openTabs('a', 'b');
    const stop = persistWorkspace(save);

    store().activate(first!);
    store().cycle(1);
    store().selectProject(null);
    expect(save).not.toHaveBeenCalled();

    // Editing a name is not saved; the new name is.
    store().setRenaming(first!);
    store().setRenaming(null);
    expect(save).not.toHaveBeenCalled();
    store().rename(first!, 'Servidor');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]![0].projects[0].terminals[0].title).toBe('Servidor');

    stop();
    store().removeProject(store().projects[0]!.id);
    expect(save).toHaveBeenCalledTimes(1);
  });
});

describe('split view', () => {
  it('shows the active terminal next to the following one', () => {
    const [a, b, c] = openTabs('pwsh', 'cmd', 'bash');
    store().activate(a!);

    store().toggleSplit();

    expect(store().split).toEqual({ left: a, right: b });
    expect(store().activeId).toBe(a);
    void c;
  });

  it('wraps around from the last terminal, and goes back to one', () => {
    const [a, , c] = openTabs('pwsh', 'cmd', 'bash');

    store().toggleSplit();
    expect(store().split).toEqual({ left: c, right: a });

    store().toggleSplit();
    expect(store().split).toBeNull();
  });

  it('needs two terminals', () => {
    openTabs('pwsh');

    store().toggleSplit();

    expect(store().split).toBeNull();
  });

  it('gives the keyboard to the other half without moving anything', () => {
    const [a, b] = openTabs('pwsh', 'cmd');
    store().setSplit(a!, b!);

    store().activate(a!);

    expect(store().split).toEqual({ left: a, right: b });
    expect(store().activeId).toBe(a);
  });

  it('puts another terminal in the half that has the keyboard', () => {
    const [a, b, c] = openTabs('pwsh', 'cmd', 'bash');
    store().setSplit(a!, b!);

    store().activate(c!);
    expect(store().split).toEqual({ left: a, right: c });

    store().activate(a!);
    store().activate(b!);
    expect(store().split).toEqual({ left: b, right: c });
  });

  it('opens a new terminal in the half that has the keyboard', () => {
    const [a, b] = openTabs('pwsh', 'cmd');
    store().setSplit(a!, b!);

    const [c] = openTabs('bash');

    expect(store().split).toEqual({ left: a, right: c });
    expect(store().activeId).toBe(c);
  });

  it('starts a restored terminal when it becomes one of the halves', () => {
    const [a, b] = openTabs('pwsh', 'cmd');
    useTabs.setState({
      tabs: store().tabs.map((tab) => (tab.id === b ? { ...tab, started: false } : tab)),
    });
    store().activate(a!);

    store().toggleSplit();

    expect(store().tabs.find((tab) => tab.id === b)!.started).toBe(true);
  });

  it('closing one half leaves the other filling the window, with the keyboard', () => {
    const [a, b] = openTabs('pwsh', 'cmd');
    store().setSplit(a!, b!);

    store().close(b!);

    expect(store().split).toBeNull();
    expect(store().activeId).toBe(a);
  });

  it('closing the half without the keyboard also ends the split', () => {
    const [a, b] = openTabs('pwsh', 'cmd');
    store().setSplit(a!, b!);

    store().close(a!);

    expect(store().split).toBeNull();
    expect(store().activeId).toBe(b);
  });

  it('closing a terminal outside the split changes nothing', () => {
    const [a, b, c] = openTabs('pwsh', 'cmd', 'bash');
    store().setSplit(a!, b!);

    store().close(c!);

    expect(store().split).toEqual({ left: a, right: b });
  });

  it('belongs to the project on screen', () => {
    const [a, b] = openTabs('pwsh', 'cmd');
    store().setSplit(a!, b!);

    addProject('web');
    expect(store().split).toBeNull();

    store().selectProject(null);
    store().setSplit(a!, b!);
    store().selectProject(null);
    expect(store().split).toEqual({ left: a, right: b });
  });

  it('refuses terminals of another project or the same one twice', () => {
    const [a] = openTabs('pwsh');
    addProject('web');
    const [b] = openTabs('cmd');

    store().setSplit(a!, b!);
    expect(store().split).toBeNull();

    store().setSplit(b!, b!);
    expect(store().split).toBeNull();
  });

  it('is not saved with the projects', () => {
    addProject('web');
    const [a, b] = openTabs('pwsh', 'cmd');
    const before = JSON.stringify(toWorkspace(store()));

    store().setSplit(a!, b!);

    expect(JSON.stringify(toWorkspace(store()))).toBe(before);
  });
});

describe('picking terminals', () => {
  it('Ctrl+click picks the terminal on screen and the one clicked, then one more or one less', () => {
    addProject('web');
    const [a, b, c] = openTabs('a', 'b', 'c');
    store().activate(a!);

    store().pick(b!, 'toggle');
    expect(store().picked).toEqual([a, b]);
    store().pick(c!, 'toggle');
    expect(store().picked).toEqual([a, b, c]);
    store().pick(a!, 'toggle');
    expect(store().picked).toEqual([b, c]);
    // Picking changes nothing on screen.
    expect(store().activeId).toBe(a);
  });

  it('Shift+click picks the run from the terminal picked last, in the order of the sidebar', () => {
    addProject('web');
    const [a, b, c, d] = openTabs('a', 'b', 'c', 'd');
    store().activate(b!);

    store().pick(d!, 'range');
    expect(store().picked).toEqual([b, c, d]);
    store().pick(a!, 'range');
    expect(store().picked).toEqual([a, b]);
  });

  it('keeps to one project: a click in another one starts again there', () => {
    addProject('web');
    const [a, b] = openTabs('a', 'b');
    addProject('api');
    const [c] = openTabs('c');
    store().activate(a!);
    store().pick(b!, 'toggle');

    store().pick(c!, 'toggle');

    expect(store().picked).toEqual([c]);
  });

  it('a plain click, or closing a picked terminal, lets it go', () => {
    addProject('web');
    const [a, b, c] = openTabs('a', 'b', 'c');
    store().activate(a!);
    store().pick(b!, 'toggle');
    store().pick(c!, 'toggle');

    store().close(b!);
    expect(store().picked).toEqual([a, c]);
    store().activate(c!);
    expect(store().picked).toEqual([]);
  });
});

describe('sets', () => {
  /** Picks the terminals `ids` of one project and groups them in a set. */
  function group(ids: number[], name = 'Agentes') {
    store().activate(ids[0]!);
    for (const id of ids.slice(1)) store().pick(id, 'toggle');
    return store().addSet(name);
  }

  it('groups the picked terminals of a project, running, and shows the set', () => {
    const web = addProject('web');
    const [a, b, c] = openTabs('a', 'b', 'c');

    const set = group([a!, c!])!;

    expect(store().sets).toEqual([{ id: set, name: 'Agentes', projectId: web }]);
    expect(tabsOf(store().tabs, set).map((tab) => tab.id)).toEqual([a, c]);
    expect(tabsOf(store().tabs, web).map((tab) => tab.id)).toEqual([b]);
    expect(store().tabs.every((tab) => tab.started)).toBe(true);
    expect([store().activeProjectId, store().activeId]).toEqual([set, a]);
    expect(store().picked).toEqual([]);
    // Listed in the sidebar under the project, before its other terminals.
    expect(projectOrder(store(), web).map((tab) => tab.id)).toEqual([a, c, b]);
  });

  it('makes a set straight away, with one new terminal, and puts its name up for editing', () => {
    const web = addProject('web');
    const [a] = openTabs('a');

    const set = store().addEmptySet(web, 'Conjunto 1', shell('pwsh'))!;

    const own = tabsOf(store().tabs, set);
    expect(store().sets).toEqual([{ id: set, name: 'Conjunto 1', projectId: web }]);
    expect(own.map((tab) => [tab.title, tab.projectId, tab.started])).toEqual([
      ['PWSH', web, true],
    ]);
    expect([store().activeProjectId, store().activeId]).toEqual([set, own[0]!.id]);
    expect(store().renamingSet).toBe(set);
    // The other terminals of the project stay where they were.
    expect(tabsOf(store().tabs, web).map((tab) => tab.id)).toEqual([a]);
    store().clearRenamingSet();
    expect(store().renamingSet).toBeNull();
    // A second one of the same project, next to it.
    expect(store().addEmptySet(web, 'Conjunto 2', shell('bash'))).not.toBeNull();
    expect(store().sets).toHaveLength(2);
    // Only in a project that exists.
    expect(store().addEmptySet('nope', 'X', shell('bash'))).toBeNull();
  });

  it('opens a terminal in another group without moving the user', () => {
    const web = addProject('web');
    const [a, b] = openTabs('a', 'b');
    const set = group([a!, b!])!;
    store().selectProject(web);
    const before = [store().activeProjectId, store().activeId];

    const id = store().openBeside(set, shell('codex'))!;

    expect(tabsOf(store().tabs, set).map((tab) => tab.id)).toEqual([a, b, id]);
    expect(store().tabs.find((tab) => tab.id === id)?.started).toBe(true);
    expect([store().activeProjectId, store().activeId]).toEqual(before);
    expect(store().openBeside('nope', shell('codex'))).toBeNull();
  });

  it('starts the terminal of an agent beside its session, for this run only', () => {
    const web = addProject('web');
    openTabs('a');

    const id = store().openBeside(web, shell('codex'), { beside: 7 })!;

    expect(store().tabs.find((tab) => tab.id === id)?.beside).toBe(7);
    // The session is gone when the app closes: another one can have its number.
    expect(JSON.stringify(toWorkspace(store()))).not.toContain('beside');
  });

  it('needs two terminals of one group', () => {
    addProject('web');
    const [a] = openTabs('a');
    store().selectProject(null);
    const [b] = openTabs('b');

    store().activate(a!);
    expect(store().addSet('Uno')).toBeNull();
    // Picked in two groups: only those of the first one count.
    expect(group([a!, b!])).toBeNull();
    expect(store().sets).toEqual([]);
  });

  it('groups terminals of General in a set of General, saved by its name only', () => {
    const [a, b, c] = openTabs('a', 'b', 'c');

    const set = group([a!, b!], nextSetName(store().sets, null))!;

    expect(store().sets).toEqual([{ id: set, name: 'Conjunto 1', projectId: null }]);
    expect(tabsOf(store().tabs, set).map((tab) => tab.id)).toEqual([a, b]);
    expect(tabsOf(store().tabs, null).map((tab) => tab.id)).toEqual([c]);
    expect(projectOrder(store(), null).map((tab) => tab.id)).toEqual([a, b, c]);
    // Its terminals live in the session; the workspace keeps the set.
    const saved = toWorkspace(store());
    expect(saved.general_sets).toEqual([{ id: set, name: 'Conjunto 1' }]);
    expect(saved.projects).toEqual([]);

    // Removed, its terminals stay open and go back to General.
    store().removeSet(set);
    expect(tabsOf(store().tabs, null).map((tab) => tab.id)).toEqual([a, b, c]);
    expect(store().activeProjectId).toBeNull();
    expect(toWorkspace(store()).general_sets).toBeUndefined();
  });

  it('makes a set of General straight away', () => {
    const set = store().addEmptySet(null, 'Duck Stack', shell('pwsh'))!;

    expect(store().sets).toEqual([{ id: set, name: 'Duck Stack', projectId: null }]);
    expect(tabsOf(store().tabs, set).map((tab) => tab.projectId)).toEqual([null]);
  });

  it('brings back the sets of General, and keeps their terminals on a restore', () => {
    const [a, b] = openTabs('a', 'b');
    const set = group([a!, b!])!;

    store().restore({ projects: [], general_sets: [{ id: set, name: 'Agentes' }] });

    expect(store().sets).toEqual([{ id: set, name: 'Agentes', projectId: null }]);
    expect(tabsOf(store().tabs, set).map((tab) => tab.id)).toEqual([a, b]);
    // The run brings them back by the id of their set.
    store().restoreRun({ projects: [], general_sets: [{ id: 'g1', name: 'Duck Stack' }] }, () => ({
      tabs: [],
      activeProjectId: null,
      activeId: null,
      split: null,
      lastActive: {},
    }));
    expect(store().sets).toEqual([{ id: 'g1', name: 'Duck Stack', projectId: null }]);
  });

  it('names a new set after the ones of its project', () => {
    const web = addProject('web');
    const [a, b, c, d] = openTabs('a', 'b', 'c', 'd');
    group([a!, b!], nextSetName(store().sets, web));
    const api = addProject('api');

    expect(nextSetName(store().sets, web)).toBe('Conjunto 2');
    expect(nextSetName(store().sets, api)).toBe('Conjunto 1');
    group([c!, d!], nextSetName(store().sets, web));
    expect(store().sets.map((item) => item.name)).toEqual(['Conjunto 1', 'Conjunto 2']);
    // A name the user chose does not count: the first number free is taken.
    store().renameSet(store().sets[0]!.id, 'Agentes');
    expect(nextSetName(store().sets, web)).toBe('Conjunto 1');
  });

  it('opens a new terminal of the set in it, in the folder of its project', () => {
    const web = addProject('web');
    const [a, b] = openTabs('a', 'b');
    const set = group([a!, b!])!;

    const [c] = openTabs('c');

    expect(store().tabs.find((tab) => tab.id === c)).toMatchObject({ setId: set, projectId: web });
  });

  it('moves a terminal into a set of its project only, and back', () => {
    const web = addProject('web');
    const [a, b, c] = openTabs('a', 'b', 'c');
    const set = group([a!, b!])!;
    addProject('api');
    const [other] = openTabs('x');

    store().moveToSet(other!, set);
    expect(tabsOf(store().tabs, set)).toHaveLength(2);

    store().moveToSet(c!, set);
    expect(tabsOf(store().tabs, set).map((tab) => tab.id)).toEqual([a, b, c]);
    store().activate(c!);
    store().moveToSet(c!, null);
    expect(tabsOf(store().tabs, web).map((tab) => tab.id)).toEqual([c]);
    expect(store().activeProjectId).toBe(web);
  });

  it('does not keep a set whose terminals all went to another one', () => {
    const web = addProject('web');
    const [a, b, c] = openTabs('a', 'b', 'c');
    const first = group([a!, b!])!;

    // A new set made of all the terminals of the first one.
    const second = group([a!, b!, c!])!;
    expect(store().sets.map((item) => item.id)).toEqual([second]);

    // The last terminal taken out of a set by its menu.
    store().moveToSet(a!, null);
    store().moveToSet(b!, null);
    expect(store().sets.map((item) => item.id)).toEqual([second]);
    store().activate(c!);
    store().moveToSet(c!, null);
    expect(store().sets).toEqual([]);
    expect(tabsOf(store().tabs, web)).toHaveLength(3);
    expect(store().activeProjectId).toBe(web);
    expect(first).not.toBe(second);
  });

  it('cycles, splits and closes within the set on screen', () => {
    addProject('web');
    const [a, b] = openTabs('a', 'b');
    const set = group([a!, b!])!;

    store().cycle(1);
    expect(store().activeId).toBe(b);
    store().toggleSplit();
    expect(store().split).toEqual({ left: b, right: a });
    store().close(b!);
    expect([store().activeId, store().activeProjectId]).toEqual([a, set]);
  });

  it('removing a set sends its terminals back to its project, still running', () => {
    const web = addProject('web');
    const [a, b, c] = openTabs('a', 'b', 'c');
    const set = group([a!, b!])!;

    store().removeSet(set);

    expect(store().sets).toEqual([]);
    expect(tabsOf(store().tabs, web).map((tab) => tab.id)).toEqual([a, b, c]);
    expect([store().activeProjectId, store().activeId]).toEqual([web, a]);
  });

  it('removing a project removes its sets and closes their terminals', () => {
    const web = addProject('web');
    const [a, b] = openTabs('a', 'b');
    group([a!, b!]);
    store().selectProject(null);
    const [general] = openTabs('g');
    store().activate(a!);

    store().removeProject(web);

    expect(store().sets).toEqual([]);
    expect(store().tabs.map((tab) => tab.id)).toEqual([general]);
    expect([store().activeProjectId, store().activeId]).toEqual([null, general]);
  });

  it('saves a set inside its project, and restores it', () => {
    const web = addProject('web');
    store().open(shell('pwsh'), { title: 'Claude Code', initialCommand: 'claude' });
    const [b, c] = openTabs('bash', 'cmd');
    const first = store().tabs[0]!.id;
    const set = group([first, b!])!;

    const workspace = toWorkspace(store());
    expect(workspace.projects).toEqual([
      {
        id: web,
        name: 'web',
        path: '/work/web',
        terminals: [{ title: 'CMD', named: false, shell_id: 'cmd', command: null }],
        sets: [
          {
            id: set,
            name: 'Agentes',
            terminals: [
              { title: 'Claude Code', named: false, shell_id: 'pwsh', command: 'claude' },
              { title: 'BASH', named: false, shell_id: 'bash', command: null },
            ],
          },
        ],
      },
    ]);
    expect(c).toBeDefined();

    useTabs.setState({ projects: [], sets: [], tabs: [], activeProjectId: null, activeId: null });
    store().restore(workspace);
    expect(toWorkspace(store())).toEqual(workspace);
    expect(tabsOf(store().tabs, set).every((tab) => tab.started)).toBe(true);
  });
});
