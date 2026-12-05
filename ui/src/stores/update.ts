import { create } from 'zustand';
import { installUpdateNow, onUpdateReady, updateStatus, type UpdateInfo } from '../ipc';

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

interface UpdateState {
  /** A new version, downloaded and checked, waiting to be installed. */
  ready: UpdateInfo | null;
  /** Why installing it now did not work, if it did not. */
  error: string | null;
  /** Asks the Rust side what is waiting, and listens for what comes next. */
  load: () => Promise<void>;
  /** Installs the waiting version and starts it again. Every terminal closes. */
  installNow: () => Promise<void>;
}

export const useUpdate = create<UpdateState>((set) => ({
  ready: null,
  error: null,

  load: async () => {
    try {
      await onUpdateReady((ready) => set({ ready, error: null }));
      const ready = await updateStatus();
      if (ready) set({ ready });
    } catch {
      // Updates are a convenience: the terminal works without them.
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
}));
