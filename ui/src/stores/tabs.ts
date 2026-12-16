import { create } from 'zustand';
import type { SavedTerminal, ShellProfile, Workspace } from '../ipc';

/** A named folder that groups terminals, like a folder of chats. */
export interface Project {
  id: string;
  name: string;
  /** Folder the project's terminals start in. */
  path: string;
}

/**
 * Terminals the user groups by hand, from different folders: an agent in
 * each project of a task, side by side in one list. Each terminal keeps the
 * folder it started in.
 */
export interface TerminalSet {
  id: string;
  name: string;
  /** Folders the user chose for terminals of this set, outside projects. */
  folders: string[];
}

/**
 * Where the next terminal of a set starts: the folder of a project, one of
 * the set's own folders, or (neither) the home folder.
 */
export interface SetPlace {
  projectId: string | null;
  folder?: string;
}

/** One terminal. Its shell process belongs to the `TerminalPane` that shows it. */
export interface Tab {
  id: number;
  title: string;
  shellId: string;
  /** Typed and run in the shell as soon as it starts. */
  initialCommand?: string;
  /**
   * Project whose folder it starts in, and whose autopilot rules it uses.
   * `null` is outside any project: the general group, or the home folder.
   */
  projectId: string | null;
  /**
   * The set it is shown in, if any. A terminal of a set is listed there and
   * not in its project, which it still belongs to for its folder and rules.
   */
  setId?: string;
  /** In a set: a folder the user chose for it, which wins over the project's. */
  folder?: string;
  /**
   * Whether its shell has been started. Terminals restored from the last run
   * wait until the user opens them: a saved agent must not start, and use the
   * machine, just because the app opened.
   */
  started: boolean;
  /** One-off work (an install) that is not saved with the project. */
  transient?: boolean;
}

/** Two terminals side by side, by tab id. */
export interface Split {
  left: number;
  right: number;
}

/** What a new tab can override. */
export type TabOptions = Partial<Pick<Tab, 'title' | 'initialCommand' | 'transient'>>;

interface TabsState {
  projects: Project[];
  sets: TerminalSet[];
  /** Where the next terminal of each set starts, by set id. Not saved. */
  setPlaces: Record<string, SetPlace>;
  tabs: Tab[];
  /**
   * The group on screen: a project, a set (by its id), or `null` for the
   * general group.
   */
  activeProjectId: string | null;
  /** The terminal on screen. Always one of the active group, or `null`. */
  activeId: number | null;
  /** The terminal each group showed last, by group key. */
  lastActive: Record<string, number>;
  /**
   * Two terminals of the active group shown side by side, or `null` for
   * one terminal filling the window. `activeId` is always one of the two:
   * the one that has the keyboard.
   */
  split: Split | null;
  /** The tab whose name is being edited in the tab bar, or `null`. Not saved. */
  renaming: number | null;

  /** Opens a terminal for `shell` in the active group and shows it. */
  open: (shell: ShellProfile, options?: TabOptions) => void;
  /** Closes a terminal. If it was on screen, its neighbour takes its place. */
  close: (id: number) => void;
  /** Shows a terminal, switching to its group if needed. */
  activate: (id: number) => void;
  /** Moves `step` terminals within the active group, wrapping around. */
  cycle: (step: 1 | -1) => void;
  rename: (id: number, title: string) => void;
  /** Starts editing the name of a tab in the tab bar, or stops with `null`. */
  setRenaming: (id: number | null) => void;
  /** Shows a group (a project, a set, or `null`) with the terminal it showed last. */
  selectProject: (id: string | null) => void;
  /** Creates a project for the folder `path` and shows it. */
  addProject: (name: string, path: string) => void;
  renameProject: (id: string, name: string) => void;
  /**
   * Shows the active terminal next to the following one of its group, or
   * goes back to one terminal. Does nothing with a single terminal.
   */
  toggleSplit: () => void;
  /** Shows two terminals of the active group side by side; `right` gets the keyboard. */
  setSplit: (left: number, right: number) => void;
  /**
   * Removes a project and closes its terminals, those in sets too: their
   * folder is no longer one the terminal knows. The folder is not touched.
   */
  removeProject: (id: string) => void;
  /** Creates an empty set, shows it and returns its id. */
  addSet: (name: string) => string;
  renameSet: (id: string, name: string) => void;
  /** Removes a set. Its terminals go back to their project, or to the general group. */
  removeSet: (id: string) => void;
  /** Puts a terminal in a set, or back in its project with `null`. It keeps running. */
  moveToSet: (tabId: number, setId: string | null) => void;
  /** Where the next terminal of the set `id` starts. */
  setSetPlace: (id: string, place: SetPlace) => void;
  /** Adds a folder the user chose to the set `id` and starts its next terminal there. */
  addSetFolder: (id: string, folder: string) => void;
  /** Loads the projects and sets of the last run. Their terminals are not started. */
  restore: (workspace: Workspace) => void;
}

// Ids are never reused, so a closing tab cannot be confused with a new one.
let nextId = 1;

const keyOf = (groupId: string | null) => groupId ?? '';

/** The group a terminal is listed in: its set, else its project. */
export function groupOf(tab: Tab): string | null {
  return tab.setId ?? tab.projectId;
}

/** The terminals of one group (a project, a set, or `null`), in order. */
export function tabsOf(tabs: Tab[], groupId: string | null): Tab[] {
  return tabs.filter((tab) => groupOf(tab) === groupId);
}

/**
 * The split after the terminal `next` takes the keyboard from `previous`.
 * One of the two shown only gets the keyboard. Any other terminal takes the
 * place of the one that had it: the other half stays where it is.
 */
function splitAfter(split: Split | null, previous: number | null, next: number): Split | null {
  if (!split || next === split.left || next === split.right) return split;
  return previous === split.right ? { ...split, right: next } : { ...split, left: next };
}

/** A copy of `tabs` where the terminal `id` is marked as started. */
const start = (tabs: Tab[], id: number | null) =>
  tabs.map((tab) => (tab.id === id && !tab.started ? { ...tab, started: true } : tab));

/** Where a new terminal of a set starts, when the user did not choose. */
export function defaultPlace(
  state: Pick<TabsState, 'tabs' | 'setPlaces'>,
  setId: string,
): SetPlace {
  const chosen = state.setPlaces[setId];
  if (chosen) return chosen;
  // Where its last terminal is: a set is mostly opened again in the same place.
  const last = tabsOf(state.tabs, setId).at(-1);
  return last ? { projectId: last.projectId, folder: last.folder } : { projectId: null };
}

/** `tab` out of its set: back in its project, or the general group. */
function outOfSet(tab: Tab): Tab {
  const copy = { ...tab };
  delete copy.setId;
  return copy;
}

/** The state after leaving the group on screen, for the general group. */
function toGeneral(state: Pick<TabsState, 'lastActive'>, tabs: Tab[]) {
  const general = tabsOf(tabs, null);
  const target = general.find((tab) => tab.id === state.lastActive['']) ?? general[0];
  return {
    tabs: start(tabs, target?.id ?? null),
    activeProjectId: null,
    activeId: target?.id ?? null,
    split: null,
  };
}

/** A restored terminal, not started. */
function restored(terminal: SavedTerminal, projectId: string | null, setId?: string): Tab {
  return {
    id: nextId++,
    title: terminal.title,
    shellId: terminal.shell_id,
    initialCommand: terminal.command ?? undefined,
    projectId,
    ...(setId ? { setId } : {}),
    ...(terminal.folder ? { folder: terminal.folder } : {}),
    started: false,
  };
}

export const useTabs = create<TabsState>((set) => ({
  projects: [],
  sets: [],
  setPlaces: {},
  tabs: [],
  activeProjectId: null,
  activeId: null,
  lastActive: {},
  split: null,
  renaming: null,

  open: (shell, options) =>
    set((state) => {
      const group = state.activeProjectId;
      const inSet = state.sets.some((candidate) => candidate.id === group);
      const place = inSet && group ? defaultPlace(state, group) : null;
      const tab: Tab = {
        id: nextId++,
        title: shell.name,
        shellId: shell.id,
        projectId: place ? place.projectId : group,
        ...(place && group ? { setId: group } : {}),
        ...(place?.folder ? { folder: place.folder } : {}),
        started: true,
        ...options,
      };
      return {
        tabs: [...state.tabs, tab],
        activeId: tab.id,
        lastActive: { ...state.lastActive, [keyOf(group)]: tab.id },
        split: splitAfter(state.split, state.activeId, tab.id),
      };
    }),

  close: (id) =>
    set((state) => {
      const closing = state.tabs.find((tab) => tab.id === id);
      if (!closing) return state;
      const group = groupOf(closing);
      const tabs = state.tabs.filter((tab) => tab.id !== id);
      // Closing one half of a split leaves the other one filling the window.
      const { split } = state;
      const other = split?.left === id ? split.right : split?.right === id ? split.left : null;
      if (state.activeId !== id) return { tabs, split: other === null ? split : null };
      if (other !== null) {
        return {
          tabs,
          activeId: other,
          split: null,
          lastActive: { ...state.lastActive, [keyOf(group)]: other },
        };
      }

      // Same position within the group, or the new last one.
      const index = tabsOf(state.tabs, group).indexOf(closing);
      const siblings = tabsOf(tabs, group);
      const neighbour = siblings[index] ?? siblings[index - 1];
      const lastActive = { ...state.lastActive };
      if (neighbour) lastActive[keyOf(group)] = neighbour.id;
      else delete lastActive[keyOf(group)];
      return {
        tabs: start(tabs, neighbour?.id ?? null),
        activeId: neighbour?.id ?? null,
        lastActive,
      };
    }),

  activate: (id) =>
    set((state) => {
      const tab = state.tabs.find((candidate) => candidate.id === id);
      if (!tab) return state;
      const group = groupOf(tab);
      return {
        tabs: start(state.tabs, id),
        activeProjectId: group,
        activeId: id,
        lastActive: { ...state.lastActive, [keyOf(group)]: id },
        // A split belongs to the group on screen.
        split: group === state.activeProjectId ? splitAfter(state.split, state.activeId, id) : null,
      };
    }),

  cycle: (step) =>
    set((state) => {
      const visible = tabsOf(state.tabs, state.activeProjectId);
      const index = visible.findIndex((tab) => tab.id === state.activeId);
      if (index === -1) return state;
      const next = visible[(index + step + visible.length) % visible.length]!;
      return {
        tabs: start(state.tabs, next.id),
        activeId: next.id,
        lastActive: { ...state.lastActive, [keyOf(groupOf(next))]: next.id },
        split: splitAfter(state.split, state.activeId, next.id),
      };
    }),

  rename: (id, title) =>
    set((state) => ({
      tabs: state.tabs.map((tab) => (tab.id === id ? { ...tab, title } : tab)),
    })),

  setRenaming: (id) => set({ renaming: id }),

  selectProject: (id) =>
    set((state) => {
      const own = tabsOf(state.tabs, id);
      const target = own.find((tab) => tab.id === state.lastActive[keyOf(id)]) ?? own[0];
      return {
        tabs: start(state.tabs, target?.id ?? null),
        activeProjectId: id,
        activeId: target?.id ?? null,
        split: id === state.activeProjectId ? state.split : null,
      };
    }),

  toggleSplit: () =>
    set((state) => {
      if (state.split) return { split: null };
      const visible = tabsOf(state.tabs, state.activeProjectId);
      const index = visible.findIndex((tab) => tab.id === state.activeId);
      if (index === -1 || visible.length < 2) return state;
      const companion = visible[(index + 1) % visible.length]!;
      return {
        tabs: start(state.tabs, companion.id),
        split: { left: visible[index]!.id, right: companion.id },
      };
    }),

  setSplit: (left, right) =>
    set((state) => {
      const visible = tabsOf(state.tabs, state.activeProjectId).map((tab) => tab.id);
      if (left === right || !visible.includes(left) || !visible.includes(right)) return state;
      return {
        tabs: start(start(state.tabs, left), right),
        activeId: right,
        lastActive: { ...state.lastActive, [keyOf(state.activeProjectId)]: right },
        split: { left, right },
      };
    }),

  addProject: (name, path) =>
    set((state) => {
      const project: Project = { id: crypto.randomUUID(), name, path };
      return {
        projects: [...state.projects, project],
        activeProjectId: project.id,
        activeId: null,
        split: null,
      };
    }),

  renameProject: (id, name) =>
    set((state) => ({
      projects: state.projects.map((project) =>
        project.id === id ? { ...project, name } : project,
      ),
    })),

  removeProject: (id) =>
    set((state) => {
      const projects = state.projects.filter((project) => project.id !== id);
      const tabs = state.tabs.filter((tab) => tab.projectId !== id);
      // A set that would start its next terminal there starts it at home.
      const setPlaces = Object.fromEntries(
        Object.entries(state.setPlaces).filter(([, place]) => place.projectId !== id),
      );
      // Back to the general group, on the terminal it showed last.
      if (state.activeProjectId === id) return { projects, setPlaces, ...toGeneral(state, tabs) };
      if (tabs.some((tab) => tab.id === state.activeId)) return { projects, tabs, setPlaces };
      // The terminal on screen was in a set: another of that set takes its place.
      const next = tabsOf(tabs, state.activeProjectId)[0] ?? null;
      return {
        projects,
        setPlaces,
        tabs: start(tabs, next?.id ?? null),
        activeId: next?.id ?? null,
        split: null,
      };
    }),

  addSet: (name) => {
    const id = crypto.randomUUID();
    set((state) => ({
      sets: [...state.sets, { id, name, folders: [] }],
      activeProjectId: id,
      activeId: null,
      split: null,
    }));
    return id;
  },

  renameSet: (id, name) =>
    set((state) => ({
      sets: state.sets.map((item) => (item.id === id ? { ...item, name } : item)),
    })),

  removeSet: (id) =>
    set((state) => {
      const sets = state.sets.filter((item) => item.id !== id);
      const setPlaces = { ...state.setPlaces };
      delete setPlaces[id];
      // Back where they belong, still running. One in a folder of the set
      // alone goes to the general group.
      const tabs = state.tabs.map((tab) => (tab.setId === id ? outOfSet(tab) : tab));
      if (state.activeProjectId !== id) return { sets, setPlaces, tabs };
      return { sets, setPlaces, ...toGeneral(state, tabs) };
    }),

  moveToSet: (tabId, setId) =>
    set((state) => {
      const tab = state.tabs.find((candidate) => candidate.id === tabId);
      if (!tab || (setId !== null && !state.sets.some((item) => item.id === setId))) return state;
      const moved: Tab = setId === null ? outOfSet(tab) : { ...tab, setId };
      const tabs = state.tabs.map((candidate) => (candidate.id === tabId ? moved : candidate));
      const group = groupOf(moved);
      // The terminal on screen goes with the user, to the group it went to.
      if (state.activeId === tabId) {
        return {
          tabs,
          activeProjectId: group,
          lastActive: { ...state.lastActive, [keyOf(group)]: tabId },
          split: null,
        };
      }
      // A half of the split that leaves the group on screen ends the split.
      const leaves = state.split?.left === tabId || state.split?.right === tabId;
      return { tabs, split: leaves ? null : state.split };
    }),

  setSetPlace: (id, place) => set((state) => ({ setPlaces: { ...state.setPlaces, [id]: place } })),

  addSetFolder: (id, folder) =>
    set((state) => ({
      sets: state.sets.map((item) =>
        item.id === id && !item.folders.includes(folder)
          ? { ...item, folders: [...item.folders, folder] }
          : item,
      ),
      setPlaces: { ...state.setPlaces, [id]: { projectId: null, folder } },
    })),

  restore: (workspace) =>
    set((state) => ({
      projects: workspace.projects.map(({ id, name, path }) => ({ id, name, path })),
      sets: (workspace.sets ?? []).map(({ id, name, folders }) => ({ id, name, folders })),
      tabs: [
        ...tabsOf(state.tabs, null),
        ...workspace.projects.flatMap((project) =>
          project.terminals.map((terminal) => restored(terminal, project.id)),
        ),
        ...(workspace.sets ?? []).flatMap((item) =>
          item.terminals.map((terminal) => restored(terminal, terminal.project ?? null, item.id)),
        ),
      ],
    })),
}));

/** A terminal as it is saved: what it is, and in a set, where it starts. */
function saved(tab: Tab, inSet: boolean): SavedTerminal {
  const terminal: SavedTerminal = {
    title: tab.title,
    shell_id: tab.shellId,
    command: tab.initialCommand ?? null,
  };
  if (inSet) {
    terminal.project = tab.projectId;
    terminal.folder = tab.folder ?? null;
  }
  return terminal;
}

/**
 * What is saved between runs: the projects and the sets, with the terminals
 * kept in each. The general group and one-off terminals are left out.
 */
export function toWorkspace(state: Pick<TabsState, 'projects' | 'sets' | 'tabs'>): Workspace {
  const kept = (groupId: string) => tabsOf(state.tabs, groupId).filter((tab) => !tab.transient);
  return {
    projects: state.projects.map((project) => ({
      ...project,
      terminals: kept(project.id).map((tab) => saved(tab, false)),
    })),
    sets: state.sets.map((item) => ({
      ...item,
      terminals: kept(item.id).map((tab) => saved(tab, true)),
    })),
  };
}

/**
 * Calls `save` each time the saved layout changes, and only then: switching
 * terminals changes the state all the time without changing what is saved.
 * Returns a function that stops it.
 */
export function persistWorkspace(save: (workspace: Workspace) => void): () => void {
  let last = JSON.stringify(toWorkspace(useTabs.getState()));
  return useTabs.subscribe((state) => {
    const workspace = toWorkspace(state);
    const next = JSON.stringify(workspace);
    if (next === last) return;
    last = next;
    save(workspace);
  });
}

/** Whether `groupId` is a set, rather than a project or the general group. */
export function isSet(sets: TerminalSet[], groupId: string | null): boolean {
  return groupId !== null && sets.some((item) => item.id === groupId);
}

/** Names `Conjunto 1`, `Conjunto 2`... the first one not taken. */
export function nextSetName(sets: TerminalSet[]): string {
  const taken = new Set(sets.map((item) => item.name));
  let number = sets.length + 1;
  while (taken.has(`Conjunto ${number}`)) number++;
  return `Conjunto ${number}`;
}
