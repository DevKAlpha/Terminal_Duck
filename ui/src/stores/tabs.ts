import { create } from 'zustand';
import type { BoardLink, SavedTerminal, SessionAgent, ShellProfile, Workspace } from '../ipc';
import type { Resumption } from './session';
import { tr } from '../i18n';

/** A named folder that groups terminals, like a folder of chats. */
export interface Project {
  id: string;
  name: string;
  /** Folder of the project. */
  path: string;
  /**
   * Folder its new terminals start in, when the user chose one other than
   * `path`: a subfolder, for example.
   */
  start?: string;
  /** The board of DuckBord the user linked to it: its agents work on that one. */
  duckbord?: BoardLink;
}

/**
 * Terminals of one project, or of the general group, that the user grouped,
 * to work with them together: an agent and the server it tests, side by
 * side in one list. They start where the rest of the group's terminals do.
 */
export interface TerminalSet {
  id: string;
  name: string;
  /** The project it belongs to; `null` for the general group. */
  projectId: string | null;
}

/**
 * What the last run left in a terminal, brought back when it starts (see
 * stores/session).
 */
export interface Restore {
  /** The folder its shell was last in. */
  folder: string | null;
  /** A command that was running: typed again at the prompt, not run. */
  running: string | null;
  /** The AI agent that was running. */
  agent: SessionAgent | null;
  /** The text of its screen, shown dimmed above the new shell. */
  screen: string | null;
  /** How its agent goes back to its conversation, run at once. */
  resume: Resumption | null;
  /** When the last run saved it, as `Date.now()`. */
  savedAt: number;
}

/** One terminal. Its shell process belongs to the `TerminalPane` that shows it. */
export interface Tab {
  id: number;
  /**
   * Its name: the one the user chose (`named`), or the name of its shell,
   * agent or template, which the tab replaces with what it does (see
   * stores/tabNames).
   */
  title: string;
  /** Whether `title` is a name the user chose. Unknown for tabs of earlier versions. */
  named?: boolean;
  shellId: string;
  /** Typed and run in the shell as soon as it starts. */
  initialCommand?: string;
  /** Typed in the shell as it starts and left there: the user runs it, or not. */
  typed?: string;
  /**
   * Project whose folder it starts in, and whose autopilot rules it uses.
   * `null` is outside any project: the general group, in the home folder.
   */
  projectId: string | null;
  /**
   * The set of its project it is shown in, if any. A terminal of a set is
   * listed there and not with the other terminals of its project.
   */
  setId?: string;
  /**
   * Folder it starts in, kept by the user when the app closed last time. It
   * wins over the start folder of its project.
   */
  folder?: string;
  /**
   * Session whose folder it starts in, for a terminal an agent opened: that
   * of the agent. Sessions end with the app, so it is not saved.
   */
  beside?: number;
  /**
   * Whether its shell has been started. The terminals restored from the last
   * run start with the app, as the user left them, agents included.
   */
  started: boolean;
  /** One-off work (an install) that is not saved with the project. */
  transient?: boolean;
  /**
   * What the last run left in it, until it starts. Then it is shown, and
   * forgotten.
   */
  restore?: Restore;
}

/** Two terminals side by side, by tab id. */
export interface Split {
  left: number;
  right: number;
}

/** What a new tab can override. */
export type TabOptions = Partial<
  Pick<Tab, 'title' | 'named' | 'initialCommand' | 'typed' | 'transient' | 'beside'>
>;

/** How a click with a key held picks terminals: one more (Ctrl), or a run of them (Shift). */
export type PickMode = 'toggle' | 'range';

interface TabsState {
  projects: Project[];
  sets: TerminalSet[];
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
  /** A set just made, whose name the sidebar puts up for editing, or `null`. Not saved. */
  renamingSet: string | null;
  /**
   * Terminals the user picked with Ctrl+click or Shift+click, all of one
   * project (or all outside projects), to group them in a set. Not saved.
   */
  picked: number[];
  /** Where the next Shift+click starts its run: the terminal picked last. Not saved. */
  pickAnchor: number | null;

  /** Opens a terminal for `shell` in the active group and shows it. */
  open: (shell: ShellProfile, options?: TabOptions) => void;
  /**
   * Opens a terminal for `shell` in the group `groupId` (a project or a
   * set), started but not shown: the user stays where they are. Its id, or
   * `null` when there is no such group.
   */
  openBeside: (groupId: string | null, shell: ShellProfile, options?: TabOptions) => number | null;
  /** Closes a terminal. If it was on screen, its neighbour takes its place. */
  close: (id: number) => void;
  /** Shows a terminal, switching to its group if needed. The picked terminals are let go. */
  activate: (id: number) => void;
  /** Moves `step` terminals within the active group, wrapping around. */
  cycle: (step: 1 | -1) => void;
  /**
   * Puts terminal `id` right before `beforeId`, or at the end of its group
   * with `null`, as the user drags it. Only within its group.
   */
  moveTab: (id: number, beforeId: number | null) => void;
  /** Moves terminal `id` one place to the left (`-1`) or the right (`1`) of its group. */
  nudgeTab: (id: number, step: 1 | -1) => void;
  /**
   * Names a terminal as the user chose. An empty name takes the user's name
   * away: the terminal is called `base` (its shell) and names itself after
   * what it does again.
   */
  rename: (id: number, title: string, base?: string) => void;
  /** Starts editing the name of a tab in the tab bar, or stops with `null`. */
  setRenaming: (id: number | null) => void;
  /** Shows a group (a project, a set, or `null`) with the terminal it showed last. */
  selectProject: (id: string | null) => void;
  /** Creates a project for the folder `path` and shows it. */
  addProject: (name: string, path: string) => void;
  renameProject: (id: string, name: string) => void;
  /**
   * Where the new terminals of the project `id` start: `start`, or the
   * project's own folder with `null`. Terminals already open stay where they are.
   */
  setProjectStart: (id: string, start: string | null) => void;
  /** Links the project `id` to a board of DuckBord, or to none with `null`. */
  setProjectBoard: (id: string, board: BoardLink | null) => void;
  /** Whether the agents of a project keep its board up to date by themselves. */
  setBoardTracking: (id: string, on: boolean) => void;
  /**
   * Shows the active terminal next to the following one of its group, or
   * goes back to one terminal. Does nothing with a single terminal.
   */
  toggleSplit: () => void;
  /** Shows two terminals of the active group side by side; `right` gets the keyboard. */
  setSplit: (left: number, right: number) => void;
  /**
   * Removes a project with its sets and closes its terminals. The folder is
   * not touched.
   */
  removeProject: (id: string) => void;
  /** Picks the terminal `id`, or lets it go, the way a file manager does (see `pickedAfter`). */
  pick: (id: number, mode: PickMode) => void;
  /** Lets go of every picked terminal. */
  clearPicked: () => void;
  /**
   * Groups the picked terminals of a project, or of the general group, in a
   * new set named `name`, shows it and returns its id. They keep running.
   * Returns `null`, and changes nothing, when fewer than two of one group
   * are picked.
   */
  addSet: (name: string) => string | null;
  /**
   * Makes a set `name` in the project `projectId` (`null`: the general
   * group) with one new terminal of `shell`, shows it and puts its name up
   * for editing. Its id, or `null` when there is no such project.
   */
  addEmptySet: (projectId: string | null, name: string, shell: ShellProfile) => string | null;
  /** The sidebar took the set to rename (see `renamingSet`). */
  clearRenamingSet: () => void;
  renameSet: (id: string, name: string) => void;
  /** Removes a set. Its terminals go back to its project, still running. */
  removeSet: (id: string) => void;
  /**
   * Puts a terminal in a set of its own project, or back with the other
   * terminals of its project with `null`. It keeps running.
   */
  moveToSet: (tabId: number, setId: string | null) => void;
  /**
   * Loads the projects and sets of the last run, with as many terminals as
   * each had, and starts them, each in the folder it starts in.
   */
  restore: (workspace: Workspace) => void;
  /**
   * Loads the projects and sets of `workspace` and the tabs of the last run
   * (`brought`, see `fromSession`), as they were. Only the tabs on screen start.
   */
  restoreRun: (
    workspace: Workspace,
    brought: (state: Pick<TabsState, 'projects' | 'sets'>) => Brought,
  ) => void;
  /** Forgets what the last run left in a terminal, once it is shown. */
  clearRestore: (id: number) => void;
}

/** The tabs of the last run, as `fromSession` makes them again. */
export interface Brought {
  tabs: Tab[];
  activeProjectId: string | null;
  activeId: number | null;
  split: Split | null;
  lastActive: Record<string, number>;
}

// Ids are never reused, so a closing tab cannot be confused with a new one.
let nextId = 1;

/** A new id for a tab. */
export const newTabId = () => nextId++;

const keyOf = (groupId: string | null) => groupId ?? '';

/** The group a terminal is listed in: its set, else its project. */
export function groupOf(tab: Tab): string | null {
  return tab.setId ?? tab.projectId;
}

/** The terminals of one group (a project, a set, or `null`), in order. */
export function tabsOf(tabs: Tab[], groupId: string | null): Tab[] {
  return tabs.filter((tab) => groupOf(tab) === groupId);
}

/** The sets of the project `projectId`, in order. */
export function setsOf(sets: TerminalSet[], projectId: string | null): TerminalSet[] {
  return sets.filter((item) => item.projectId === projectId);
}

/**
 * All the terminals of a project as the sidebar lists them: those of each
 * of its sets first, then the rest. `null` is the general group.
 */
export function projectOrder(
  state: Pick<TabsState, 'tabs' | 'sets'>,
  projectId: string | null,
): Tab[] {
  return [
    ...setsOf(state.sets, projectId).flatMap((item) => tabsOf(state.tabs, item.id)),
    ...tabsOf(state.tabs, projectId),
  ];
}

/**
 * The picked terminals after a click on `id` with Ctrl (`toggle`) or Shift
 * (`range`), as in a file manager. Ctrl picks one more or lets it go; the
 * first Ctrl+click also picks the terminal on screen, which reads as picked
 * already. Shift picks the run from the terminal picked last to `id`, in the
 * order of the sidebar. Picked terminals are of one project only: a click in
 * another one starts again there.
 */
/**
 * The terminals with `id` moved right before `beforeId`, or after the last
 * one of its group with `null`. A terminal only moves within its group (a
 * project, a set or General), where the tab bar and the sidebar show it in
 * this same order; anything else leaves the list as it was.
 */
export function moveTabIn(tabs: Tab[], id: number, beforeId: number | null): Tab[] {
  const moving = tabs.find((tab) => tab.id === id);
  if (!moving || beforeId === id) return tabs;
  const group = groupOf(moving);
  const rest = tabs.filter((tab) => tab.id !== id);
  let at: number;
  if (beforeId === null) {
    const last = rest.map(groupOf).lastIndexOf(group);
    if (last === -1) return tabs;
    at = last + 1;
  } else {
    at = rest.findIndex((tab) => tab.id === beforeId);
    if (at === -1 || groupOf(rest[at]!) !== group) return tabs;
  }
  const moved = [...rest.slice(0, at), moving, ...rest.slice(at)];
  return moved.every((tab, index) => tab === tabs[index]) ? tabs : moved;
}

/**
 * Where terminal `id` goes to move one place to the left (`-1`) or the
 * right (`1`) within its group: the terminal it goes before, `null` for the
 * end, or `undefined` when it is at that edge already.
 */
export function nudgeTarget(tabs: Tab[], id: number, step: 1 | -1): number | null | undefined {
  const moving = tabs.find((tab) => tab.id === id);
  if (!moving) return undefined;
  const group = tabsOf(tabs, groupOf(moving));
  const index = group.indexOf(moving);
  if (step === -1) return index > 0 ? group[index - 1]!.id : undefined;
  if (index === group.length - 1) return undefined;
  return group[index + 2]?.id ?? null;
}

export function pickedAfter(
  state: Pick<TabsState, 'tabs' | 'sets' | 'picked' | 'pickAnchor' | 'activeId'>,
  id: number,
  mode: PickMode,
): { picked: number[]; pickAnchor: number | null } {
  const tab = state.tabs.find((candidate) => candidate.id === id);
  if (!tab) return { picked: state.picked, pickAnchor: state.pickAnchor };
  const order = projectOrder(state, tab.projectId).map((candidate) => candidate.id);
  const inProject = (other: number | null) => other !== null && order.includes(other);
  // What the click adds to: the picked terminals, or the one on screen.
  const before = state.picked.filter(inProject);
  const base =
    before.length > 0 ? before : inProject(state.activeId) ? [state.activeId as number] : [];

  if (mode === 'range') {
    const anchor = inProject(state.pickAnchor) ? state.pickAnchor! : (base[0] ?? id);
    const [from, to] = [order.indexOf(anchor), order.indexOf(id)].sort((a, b) => a - b);
    return { picked: order.slice(from, to! + 1), pickAnchor: anchor };
  }
  const picked = base.includes(id) ? base.filter((other) => other !== id) : [...base, id];
  return { picked: order.filter((other) => picked.includes(other)), pickAnchor: id };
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

/** `tab` out of its set: back with the other terminals of its project. */
function outOfSet(tab: Tab): Tab {
  const copy = { ...tab };
  delete copy.setId;
  return copy;
}

/**
 * `sets` without those of `left` that have no terminal in `tabs`: a set
 * whose terminals all went to another one is not kept empty.
 */
function withoutEmptied(sets: TerminalSet[], tabs: Tab[], left: (string | undefined)[]) {
  return sets.filter(
    (item) => !left.includes(item.id) || tabs.some((tab) => tab.setId === item.id),
  );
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

/** A restored terminal, started: it runs again what it ran, where it was kept. */
function restored(terminal: SavedTerminal, projectId: string, setId?: string): Tab {
  return {
    id: nextId++,
    title: terminal.title,
    ...(typeof terminal.named === 'boolean' ? { named: terminal.named } : {}),
    shellId: terminal.shell_id,
    initialCommand: terminal.command ?? undefined,
    projectId,
    ...(setId ? { setId } : {}),
    ...(terminal.folder ? { folder: terminal.folder } : {}),
    started: true,
  };
}

export const useTabs = create<TabsState>((set) => ({
  projects: [],
  sets: [],
  tabs: [],
  activeProjectId: null,
  activeId: null,
  lastActive: {},
  split: null,
  renaming: null,
  renamingSet: null,
  picked: [],
  pickAnchor: null,

  open: (shell, options) =>
    set((state) => {
      const group = state.activeProjectId;
      const inSet = state.sets.find((candidate) => candidate.id === group);
      const tab: Tab = {
        id: nextId++,
        title: shell.name,
        named: false,
        shellId: shell.id,
        projectId: inSet ? inSet.projectId : group,
        ...(inSet ? { setId: inSet.id } : {}),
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

  openBeside: (groupId, shell, options) => {
    const state = useTabs.getState();
    const inSet = state.sets.find((candidate) => candidate.id === groupId);
    if (groupId !== null && !inSet && !state.projects.some((item) => item.id === groupId)) {
      return null;
    }
    const tab: Tab = {
      id: nextId++,
      title: shell.name,
      named: false,
      shellId: shell.id,
      projectId: inSet ? inSet.projectId : groupId,
      ...(inSet ? { setId: inSet.id } : {}),
      started: true,
      ...options,
    };
    set({ tabs: [...state.tabs, tab] });
    return tab.id;
  },

  close: (id) =>
    set((state) => {
      const closing = state.tabs.find((tab) => tab.id === id);
      if (!closing) return state;
      const group = groupOf(closing);
      const tabs = state.tabs.filter((tab) => tab.id !== id);
      const picked = state.picked.filter((other) => other !== id);
      // Closing one half of a split leaves the other one filling the window.
      const { split } = state;
      const other = split?.left === id ? split.right : split?.right === id ? split.left : null;
      if (state.activeId !== id) return { tabs, picked, split: other === null ? split : null };
      if (other !== null) {
        return {
          tabs,
          picked,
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
        picked,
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
        // A plain click picks nothing, as in a file manager.
        picked: [],
        pickAnchor: id,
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

  moveTab: (id, beforeId) =>
    set((state) => {
      const tabs = moveTabIn(state.tabs, id, beforeId);
      return tabs === state.tabs ? state : { tabs };
    }),

  nudgeTab: (id, step) =>
    set((state) => {
      const before = nudgeTarget(state.tabs, id, step);
      if (before === undefined) return state;
      const tabs = moveTabIn(state.tabs, id, before);
      return tabs === state.tabs ? state : { tabs };
    }),

  rename: (id, title, base) =>
    set((state) => ({
      tabs: state.tabs.map((tab) => {
        if (tab.id !== id) return tab;
        const name = title.trim();
        // An empty name gives the tab back its own, and what it does.
        return name
          ? { ...tab, title: name, named: true }
          : { ...tab, title: base ?? tab.title, named: false };
      }),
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

  setProjectStart: (id, start) =>
    set((state) => ({
      projects: state.projects.map((project) => {
        if (project.id !== id) return project;
        const copy = { ...project };
        if (start === null || start === project.path) delete copy.start;
        else copy.start = start;
        return copy;
      }),
    })),

  setProjectBoard: (id, board) =>
    set((state) => ({
      projects: state.projects.map((project) => {
        if (project.id !== id) return project;
        const copy = { ...project };
        // What the user wants of the agents is about the project, not the board.
        if (board) copy.duckbord = project.duckbord?.track ? { ...board, track: true } : board;
        else delete copy.duckbord;
        return copy;
      }),
    })),

  setBoardTracking: (id, on) =>
    set((state) => ({
      projects: state.projects.map((project) => {
        if (project.id !== id || !project.duckbord) return project;
        const link = { ...project.duckbord };
        if (on) link.track = true;
        else delete link.track;
        return { ...project, duckbord: link };
      }),
    })),

  removeProject: (id) =>
    set((state) => {
      const projects = state.projects.filter((project) => project.id !== id);
      const gone = new Set([id, ...setsOf(state.sets, id).map((item) => item.id)]);
      const sets = state.sets.filter((item) => item.projectId !== id);
      const tabs = state.tabs.filter((tab) => tab.projectId !== id);
      const picked = state.picked.filter((other) => tabs.some((tab) => tab.id === other));
      // Back to the general group, on the terminal it showed last.
      if (gone.has(state.activeProjectId ?? '')) {
        return { projects, sets, picked, ...toGeneral(state, tabs) };
      }
      return { projects, sets, picked, tabs };
    }),

  pick: (id, mode) => set((state) => pickedAfter(state, id, mode)),

  clearPicked: () => set({ picked: [] }),

  addSet: (name) => {
    const state = useTabs.getState();
    const first = state.tabs.find((tab) => tab.id === state.picked[0]);
    const projectId = first?.projectId ?? null;
    const members = state.tabs.filter(
      (tab) => state.picked.includes(tab.id) && tab.projectId === projectId,
    );
    if (members.length < 2) return null;
    const id = crypto.randomUUID();
    const ids = new Set(members.map((tab) => tab.id));
    // The terminal on screen stays on screen if it is one of them.
    const shown = ids.has(state.activeId ?? -1) ? state.activeId! : members[0]!.id;
    const tabs = start(
      state.tabs.map((tab) => (ids.has(tab.id) ? { ...tab, setId: id } : tab)),
      shown,
    );
    set({
      sets: withoutEmptied(
        [...state.sets, { id, name, projectId }],
        tabs,
        members.map((tab) => tab.setId),
      ),
      tabs,
      activeProjectId: id,
      activeId: shown,
      lastActive: { ...state.lastActive, [id]: shown },
      split: null,
      picked: [],
    });
    return id;
  },

  addEmptySet: (projectId, name, shell) => {
    const state = useTabs.getState();
    if (projectId !== null && !state.projects.some((item) => item.id === projectId)) return null;
    const id = crypto.randomUUID();
    const tab: Tab = {
      id: nextId++,
      title: shell.name,
      named: false,
      shellId: shell.id,
      projectId,
      setId: id,
      started: true,
    };
    set({
      sets: [...state.sets, { id, name, projectId }],
      tabs: [...state.tabs, tab],
      activeProjectId: id,
      activeId: tab.id,
      lastActive: { ...state.lastActive, [id]: tab.id },
      split: null,
      picked: [],
      renamingSet: id,
    });
    return id;
  },

  clearRenamingSet: () => set({ renamingSet: null }),

  renameSet: (id, name) =>
    set((state) => ({
      sets: state.sets.map((item) => (item.id === id ? { ...item, name } : item)),
    })),

  removeSet: (id) =>
    set((state) => {
      const gone = state.sets.find((item) => item.id === id);
      if (!gone) return state;
      const sets = state.sets.filter((item) => item.id !== id);
      // Back with the other terminals of the project, still running.
      const tabs = state.tabs.map((tab) => (tab.setId === id ? outOfSet(tab) : tab));
      if (state.activeProjectId !== id) return { sets, tabs };
      // The user goes with them, on the terminal that was on screen.
      const shown = state.activeId;
      return {
        sets,
        tabs,
        activeProjectId: gone.projectId,
        lastActive:
          shown === null
            ? state.lastActive
            : { ...state.lastActive, [keyOf(gone.projectId)]: shown },
        split: null,
      };
    }),

  moveToSet: (tabId, setId) =>
    set((state) => {
      const tab = state.tabs.find((candidate) => candidate.id === tabId);
      const target = state.sets.find((item) => item.id === setId);
      if (!tab || (setId !== null && target?.projectId !== tab.projectId)) return state;
      const moved: Tab = setId === null ? outOfSet(tab) : { ...tab, setId };
      const tabs = state.tabs.map((candidate) => (candidate.id === tabId ? moved : candidate));
      const sets = withoutEmptied(state.sets, tabs, [tab.setId]);
      const group = groupOf(moved);
      // The terminal on screen goes with the user, to the group it went to.
      if (state.activeId === tabId) {
        return {
          tabs,
          sets,
          activeProjectId: group,
          lastActive: { ...state.lastActive, [keyOf(group)]: tabId },
          split: null,
        };
      }
      // A half of the split that leaves the group on screen ends the split.
      const leaves = state.split?.left === tabId || state.split?.right === tabId;
      return { tabs, sets, split: leaves ? null : state.split };
    }),

  restoreRun: (workspace, brought) =>
    set(() => {
      const projects = workspace.projects.map(({ id, name, path, start, duckbord }) => ({
        id,
        name,
        path,
        ...(start ? { start } : {}),
        ...(duckbord ? { duckbord } : {}),
      }));
      const sets = setsIn(workspace);
      return { projects, sets, ...brought({ projects, sets }) };
    }),

  clearRestore: (id) =>
    set((state) => ({
      tabs: state.tabs.map((tab) => {
        if (tab.id !== id || !tab.restore) return tab;
        const copy = { ...tab };
        delete copy.restore;
        return copy;
      }),
    })),

  restore: (workspace) =>
    set((state) => ({
      projects: workspace.projects.map(({ id, name, path, start, duckbord }) => ({
        id,
        name,
        path,
        ...(start ? { start } : {}),
        ...(duckbord ? { duckbord } : {}),
      })),
      sets: setsIn(workspace),
      tabs: [
        // The general group is not saved here: its terminals stay as they are.
        ...state.tabs.filter((tab) => tab.projectId === null),
        ...workspace.projects.flatMap((project) => [
          ...project.terminals.map((terminal) => restored(terminal, project.id)),
          ...(project.sets ?? []).flatMap((item) =>
            item.terminals.map((terminal) => restored(terminal, project.id, item.id)),
          ),
        ]),
      ],
    })),
}));

/**
 * The sets of a saved workspace: those of each project, then those of the
 * general group, whose terminals come back from the session.
 */
function setsIn(workspace: Workspace): TerminalSet[] {
  return [
    ...workspace.projects.flatMap((project) =>
      (project.sets ?? []).map(({ id, name }) => ({ id, name, projectId: project.id })),
    ),
    ...(workspace.general_sets ?? []).map(({ id, name }) => ({ id, name, projectId: null })),
  ];
}

/** A terminal as it is saved: what it is, and the folder kept for it, if any. */
function saved(tab: Tab, folder: string | undefined): SavedTerminal {
  return {
    title: tab.title,
    ...(tab.named !== undefined ? { named: tab.named } : {}),
    shell_id: tab.shellId,
    command: tab.initialCommand ?? null,
    ...(folder ? { folder } : {}),
  };
}

/**
 * What is saved between runs: the projects, with the terminals kept in each
 * and its sets, and the names of the sets of the general group. The
 * terminals of the general group and one-off terminals are left out.
 * `folders` are the folders the user chose to keep on closing, by tab id:
 * they replace those the terminals started in.
 */
export function toWorkspace(
  state: Pick<TabsState, 'projects' | 'sets' | 'tabs'>,
  folders: Record<number, string> = {},
): Workspace {
  const kept = (groupId: string) =>
    tabsOf(state.tabs, groupId)
      .filter((tab) => !tab.transient)
      .map((tab) => saved(tab, folders[tab.id] ?? tab.folder));
  return {
    projects: state.projects.map((project) => ({
      ...project,
      terminals: kept(project.id),
      sets: setsOf(state.sets, project.id).map(({ id, name }) => ({
        id,
        name,
        terminals: kept(id),
      })),
    })),
    ...(setsOf(state.sets, null).length > 0
      ? { general_sets: setsOf(state.sets, null).map(({ id, name }) => ({ id, name })) }
      : {}),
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

/**
 * Names `Conjunto 1`, `Conjunto 2`... the first one not taken in the project
 * (`null`: the general group).
 */
export function nextSetName(sets: TerminalSet[], projectId: string | null): string {
  const taken = new Set(setsOf(sets, projectId).map((item) => item.name));
  let number = 1;
  const word = tr('Conjunto', 'Set');
  while (taken.has(`${word} ${number}`)) number++;
  return `${word} ${number}`;
}
