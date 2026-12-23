import { create } from 'zustand';

/** A folder as the bar under a terminal shows it (see `Place`). */
export interface Folder {
  /** Written in full. */
  path: string;
  /** Made short for display: the home folder is `~`. */
  label: string;
}

interface PlacesState {
  /**
   * Where each terminal works, by tab id: its shell's folder, or the one
   * its AI agent works in when the agent says so.
   */
  byTab: Record<number, Folder>;
  /** Says where a terminal works now; `null` when it is not known. */
  set: (tabId: number, folder: Folder | null) => void;
}

export const usePlaces = create<PlacesState>((set) => ({
  byTab: {},
  set: (tabId, folder) =>
    set((state) => {
      const known = state.byTab[tabId];
      if (folder === null) {
        if (!known) return state;
        const byTab = { ...state.byTab };
        delete byTab[tabId];
        return { byTab };
      }
      if (known?.path === folder.path && known.label === folder.label) return state;
      return { byTab: { ...state.byTab, [tabId]: { path: folder.path, label: folder.label } } };
    }),
}));

/** A path of Windows (`C:\…`): its case does not tell folders apart. */
const WINDOWS = /^[a-z]:[\\/]/i;

/** `path` without the separators at its end, but a root keeps its own. */
function trimmed(path: string): string {
  const cut = path.replace(/[\\/]+$/, '');
  return cut === '' || /^[a-z]:$/i.test(cut) ? path : cut;
}

/**
 * The folder a tab shows after its name: inside its project, written from
 * the project (`ui/src`), and the project's own folder by its name; outside
 * projects, as the bar shows it (`~/Descargas`). `null` when the folder is
 * not known.
 */
export function tabFolder(folder: Folder | null, projectPath: string | null): string | null {
  if (!folder) return null;
  if (projectPath) {
    const root = trimmed(projectPath);
    const here = trimmed(folder.path);
    const windows = WINDOWS.test(root);
    const same = (a: string, b: string) =>
      windows ? a.toLowerCase() === b.toLowerCase() : a === b;
    const name = root.split(/[\\/]/).filter(Boolean).pop() ?? root;
    if (same(here, root)) return name;
    const start = here.slice(0, root.length);
    const rest = here.slice(root.length);
    // `C:\app2` starts like `C:\app` and is not inside it.
    if (same(start, root) && /^[\\/]/.test(rest)) {
      return rest.replace(/^[\\/]+/, '').replace(/\\/g, '/');
    }
  }
  return folder.label.startsWith('~') ? folder.label.replace(/\\/g, '/') : folder.label;
}
