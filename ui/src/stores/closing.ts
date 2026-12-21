import { create } from 'zustand';
import type { Place } from '../ipc';
import type { Project, Tab, TerminalSet } from './tabs';

/** Where the choice of asking on closing is kept: `no` turns it off. */
const ASK_KEY = 'terminal:ask-folders-on-close';

/** A terminal that is not where it would start next time. */
export interface FolderChoice {
  tabId: number;
  /** Its name, and the project or set it is in, for the list. */
  title: string;
  group: string;
  /** The folder it is in now, in full and short. */
  folder: string;
  label: string;
}

/** What closing the app offers to keep. */
export interface ClosingChoices {
  /** Terminals of projects, each of which can start where it is now. */
  terminals: FolderChoice[];
  /**
   * A terminal of General in another folder than the start folder: its
   * folder can become the start folder (General is not saved).
   */
  general: FolderChoice | null;
}

/**
 * Whether two paths name the same folder, as written by the system: case
 * and the kind of slash do not count on Windows, nor a slash at the end.
 */
export function samePath(a: string, b: string): boolean {
  const plain = (path: string) => path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  return plain(a) === plain(b);
}

/**
 * The terminals that are in another folder than the one they would start in
 * next time: for a terminal of a project, the folder kept for it, else the
 * start folder of the project, else its folder; for General, the start
 * folder of the configuration, else the home folder (`~` in the label).
 * Only started terminals on this machine count; one-off work is never saved.
 * `places` are where each terminal is now, by tab id.
 */
export function closingChoices(
  state: { tabs: Tab[]; projects: Project[]; sets: TerminalSet[]; activeId: number | null },
  places: Record<number, Place | null | undefined>,
  startFolder: string | null,
): ClosingChoices {
  const terminals: FolderChoice[] = [];
  const general: FolderChoice[] = [];
  for (const tab of state.tabs) {
    const place = places[tab.id];
    if (!tab.started || tab.transient || !place?.can_open) continue;
    const choice = {
      tabId: tab.id,
      title: tab.title,
      group: 'General',
      folder: place.path,
      label: place.label,
    };
    if (tab.projectId === null) {
      const away = startFolder ? !samePath(place.path, startFolder) : place.label !== '~';
      if (away) general.push(choice);
      continue;
    }
    const project = state.projects.find((candidate) => candidate.id === tab.projectId);
    if (!project) continue;
    const start = tab.folder ?? project.start ?? project.path;
    if (samePath(place.path, start)) continue;
    const set = state.sets.find((item) => item.id === tab.setId);
    terminals.push({ ...choice, group: set ? `${project.name} · ${set.name}` : project.name });
  }
  // The one on screen, if it is one of them: it is the one the user means.
  const shown = general.find((choice) => choice.tabId === state.activeId);
  return { terminals, general: shown ?? general[0] ?? null };
}

interface ClosingState {
  /** Whether closing the app asks which folders to keep. */
  ask: boolean;
  setAsk: (ask: boolean) => void;
  /** What the dialog on screen offers, or `null` while the app is not closing. */
  choices: ClosingChoices | null;
  setChoices: (choices: ClosingChoices | null) => void;
}

const storage = () => (typeof localStorage === 'undefined' ? null : localStorage);

export const useClosing = create<ClosingState>((set) => ({
  ask: storage()?.getItem(ASK_KEY) !== 'no',
  setAsk: (ask) => {
    storage()?.setItem(ASK_KEY, ask ? 'yes' : 'no');
    set({ ask });
  },
  choices: null,
  setChoices: (choices) => set({ choices }),
}));
