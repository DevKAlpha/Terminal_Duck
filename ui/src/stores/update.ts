import { create } from 'zustand';
import {
  installSkynnetUpdate,
  installUpdateNow,
  onSkynnetUpdate,
  onUpdateReady,
  skynnetUpdateStatus,
  updateStatus,
  type UpdateInfo,
} from '../ipc';

/**
 * Versions as people say them. Installers and the updater need three
 * numbers, so the letter of a version is its third number: 0.1A is 0.1.0,
 * 0.1B is 0.1.1, 0.1C is 0.1.2. Past Z, or for anything else, the numbers
 * stay as they are.
 */
export function displayVersion(version: string): string {
  const parts = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!parts) return version;
  const patch = Number(parts[3]);
  if (patch > 25) return `${parts[1]}.${parts[2]}.${patch}`;
  return `${parts[1]}.${parts[2]}${String.fromCharCode(65 + patch)}`;
}

export interface BrowserUpdate {
  /** A new version that can be installed. */
  ready: UpdateInfo | null;
  /** It is being downloaded and installed. */
  busy: boolean;
  /** The version just installed, until the user closes the panel. */
  done: string | null;
  error: string | null;
}

export const NO_BROWSER_UPDATE: BrowserUpdate = {
  ready: null,
  busy: false,
  done: null,
  error: null,
};

interface UpdateState {
  /** A new version, downloaded and checked, waiting to be installed. */
  ready: UpdateInfo | null;
  /** Why installing it now did not work, if it did not. */
  error: string | null;
  /** The browser agents use in the background, a program of its own. */
  browser: BrowserUpdate;
  /** Asks the Rust side what is waiting, and listens for what comes next. */
  load: () => Promise<void>;
  /** Installs the waiting version and starts it again. Every terminal closes. */
  installNow: () => Promise<void>;
  /** Installs the new version of the browser. Nothing closes. */
  installBrowser: () => Promise<void>;
  /** The user read that the browser was updated. */
  browserSeen: () => void;
}

export const useUpdate = create<UpdateState>((set, get) => ({
  ready: null,
  error: null,
  browser: NO_BROWSER_UPDATE,

  load: async () => {
    try {
      await onUpdateReady((ready) => set({ ready, error: null }));
      const ready = await updateStatus();
      if (ready) set({ ready });
    } catch {
      // Updates are a convenience: the terminal works without them.
    }
    const tell = (ready: UpdateInfo | null) =>
      set(({ browser }) => ({ browser: { ...browser, ready, error: null } }));
    try {
      await onSkynnetUpdate(tell);
      const ready = await skynnetUpdateStatus();
      if (ready) tell(ready);
    } catch {
      // As above.
    }
  },

  installNow: async () => {
    try {
      // On success the app closes, or starts again as the new version.
      await installUpdateNow();
    } catch (error) {
      set({ error: String(error) });
    }
  },

  installBrowser: async () => {
    const { ready, busy } = get().browser;
    if (!ready || busy) return;
    set({ browser: { ready, busy: true, done: null, error: null } });
    try {
      await installSkynnetUpdate();
      set({ browser: { ...NO_BROWSER_UPDATE, done: ready.version } });
    } catch (error) {
      set({ browser: { ready, busy: false, done: null, error: String(error) } });
    }
  },

  browserSeen: () => set(({ browser }) => ({ browser: { ...browser, done: null } })),
}));
