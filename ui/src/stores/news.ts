import { create } from 'zustand';
import { firstRun } from '../ipc';
import { RELEASES, unseenReleases, type Release } from './releaseNotes';

/**
 * The last version whose news the user saw. A view preference, kept by the
 * window like the size of the sidebar: it survives updates, and losing it
 * only shows the news of the current version once more.
 */
const SEEN_KEY = 'terminal:news-seen';

function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    // Storage can be blocked, or missing outside a browser.
    return null;
  }
}

function saveSeen(version: string) {
  try {
    localStorage.setItem(SEEN_KEY, version);
  } catch {
    // Seen for this run only.
  }
}

interface NewsState {
  /** The versions on screen, newest first; `null` while the window is closed. */
  shown: Release[] | null;
  /** On start: shows what is new since the last version the user saw, once. */
  load: () => Promise<void>;
  /** Shows the news of every version, from the guide. */
  openAll: () => void;
  /** Closes the window; the news of this version counts as seen. */
  close: () => void;
}

export const useNews = create<NewsState>((set) => ({
  shown: null,
  load: async () => {
    const current = __APP_VERSION__;
    const seen = readSeen();
    if (seen === current) return;
    // Without an answer, the app counts as updated: telling twice beats never.
    const first = await firstRun().catch(() => false);
    const releases = unseenReleases(seen, current, first);
    if (releases.length === 0) {
      saveSeen(current);
      return;
    }
    set({ shown: releases });
  },
  openAll: () => set({ shown: RELEASES }),
  close: () => {
    saveSeen(__APP_VERSION__);
    set({ shown: null });
  },
}));
