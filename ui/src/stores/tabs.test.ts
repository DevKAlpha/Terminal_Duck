import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShellProfile, Workspace } from '../ipc';
import { nextSetName, persistWorkspace, tabsOf, toWorkspace, useTabs } from './tabs';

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
    setPlaces: {},
    tabs: [],
    activeProjectId: null,
    activeId: null,
    lastActive: {},
    split: null,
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
      },
    ],
    sets: [
      {
        id: 's1',
        name: 'Agentes',
        folders: ['/work/docs'],
        terminals: [
          {
            title: 'Claude Code',
            shell_id: 'pwsh',
            command: 'claude',
            project: 'p1',
            folder: null,
          },
          {
            title: 'Codex',
            shell_id: 'pwsh',
            command: 'codex',
            project: null,
            folder: '/work/docs',
          },
        ],
      },
    ],
  };

  it('restores projects without starting their terminals', () => {
    const [general] = openTabs('a');

    store().restore(saved);

    expect(store().projects).toEqual([{ id: 'p1', name: 'Web', path: '/work/web' }]);
    expect(tabsOf(store().tabs, 'p1').map((tab) => [tab.title, tab.started])).toEqual([
      ['Servidor', false],
      ['Claude Code', false],
    ]);
    expect(store().activeId).toBe(general);
  });

  it('starts a restored terminal only when the user opens it', () => {
    store().restore(saved);

    store().selectProject('p1');

    const [first, second] = tabsOf(store().tabs, 'p1');
    expect(first!.started).toBe(true);
    expect(second!.started).toBe(false);

    store().activate(second!.id);
    expect(tabsOf(store().tabs, 'p1')[1]!.started).toBe(true);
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

describe('sets', () => {
  /** Adds a set and returns its id. It becomes the group on screen. */
  const addSet = (name = 'Agentes') => store().addSet(name);

  it('a new set is empty, on screen, and named after the ones before', () => {
    const id = addSet(nextSetName(store().sets));

    expect(store().sets).toEqual([{ id, name: 'Conjunto 1', folders: [] }]);
    expect(store().activeProjectId).toBe(id);
    expect(store().activeId).toBeNull();
    expect(nextSetName(store().sets)).toBe('Conjunto 2');
  });

  it('holds terminals of different projects, each in its own folder', () => {
    const web = addProject('web');
    const api = addProject('api');
    const set = addSet();

    store().setSetPlace(set, { projectId: web });
    const [first] = openTabs('pwsh');
    store().setSetPlace(set, { projectId: api });
    const [second] = openTabs('bash');

    const own = tabsOf(store().tabs, set);
    expect(own.map((tab) => [tab.id, tab.projectId])).toEqual([
      [first, web],
      [second, api],
    ]);
    // Listed in the set, not in their projects.
    expect(tabsOf(store().tabs, web)).toEqual([]);
  });

  it('a folder chosen for the set is where its next terminals start', () => {
    const set = addSet();

    store().addSetFolder(set, '/work/docs');
    store().addSetFolder(set, '/work/docs');
    openTabs('pwsh');

    expect(store().sets[0]!.folders).toEqual(['/work/docs']);
    expect(tabsOf(store().tabs, set)[0]).toMatchObject({ projectId: null, folder: '/work/docs' });
  });

  it('without a choice, a new terminal starts where the last one of the set is', () => {
    const web = addProject('web');
    const set = addSet();
    store().setSetPlace(set, { projectId: web });
    openTabs('pwsh');
    useTabs.setState({ setPlaces: {} });

    openTabs('bash');

    expect(tabsOf(store().tabs, set).map((tab) => tab.projectId)).toEqual([web, web]);
  });

  it('moves a running terminal into a set and back, without restarting it', () => {
    const web = addProject('web');
    const [tab] = openTabs('pwsh');
    const set = addSet();
    store().activate(tab!);

    store().moveToSet(tab!, set);
    const moved = store().tabs.find((candidate) => candidate.id === tab);
    expect(moved).toMatchObject({ setId: set, projectId: web, started: true });
    // The user goes with the terminal on screen.
    expect(store().activeProjectId).toBe(set);

    store().moveToSet(tab!, null);
    expect(tabsOf(store().tabs, web).map((candidate) => candidate.id)).toEqual([tab]);
    expect(store().activeProjectId).toBe(web);
  });

  it('cycles, splits and closes within the set on screen', () => {
    addProject('web');
    const set = addSet();
    const [a, b] = openTabs('a', 'b');

    store().cycle(1);
    expect(store().activeId).toBe(a);
    store().toggleSplit();
    expect(store().split).toEqual({ left: a, right: b });
    store().close(a!);
    expect([store().activeId, store().activeProjectId]).toEqual([b, set]);
  });

  it('removing a set sends its terminals back, still running', () => {
    const web = addProject('web');
    const set = addSet();
    store().setSetPlace(set, { projectId: web });
    const [inProject] = openTabs('pwsh');
    store().addSetFolder(set, '/work/docs');
    const [inFolder] = openTabs('bash');

    store().removeSet(set);

    expect(store().sets).toEqual([]);
    expect(tabsOf(store().tabs, web).map((tab) => tab.id)).toEqual([inProject]);
    expect(tabsOf(store().tabs, null)).toMatchObject([{ id: inFolder, folder: '/work/docs' }]);
    expect(store().activeProjectId).toBeNull();
  });

  it('removing a project closes its terminals in sets too', () => {
    const web = addProject('web');
    const set = addSet();
    store().setSetPlace(set, { projectId: web });
    openTabs('pwsh');
    const [kept] = openTabs('bash');
    store().setSetPlace(set, { projectId: null });
    const [home] = openTabs('cmd');
    store().activate(kept!);

    store().removeProject(web);

    expect(tabsOf(store().tabs, set).map((tab) => tab.id)).toEqual([home]);
    expect([store().activeProjectId, store().activeId]).toEqual([set, home]);
    expect(store().setPlaces[set]).toEqual({ projectId: null });
  });

  it('saves a set with its folders and where each terminal starts, and restores it', () => {
    const web = addProject('web');
    const set = addSet('Agentes');
    store().setSetPlace(set, { projectId: web });
    store().open(shell('pwsh'), { title: 'Claude Code', initialCommand: 'claude' });
    store().addSetFolder(set, '/work/docs');
    openTabs('bash');

    const workspace = toWorkspace(store());
    expect(workspace.sets).toEqual([
      {
        id: set,
        name: 'Agentes',
        folders: ['/work/docs'],
        terminals: [
          { title: 'Claude Code', shell_id: 'pwsh', command: 'claude', project: web, folder: null },
          { title: 'BASH', shell_id: 'bash', command: null, project: null, folder: '/work/docs' },
        ],
      },
    ]);

    useTabs.setState({ projects: [], sets: [], tabs: [], activeProjectId: null, activeId: null });
    store().restore(workspace);
    expect(toWorkspace(store())).toEqual(workspace);
    expect(tabsOf(store().tabs, set).every((tab) => !tab.started)).toBe(true);
  });
});
