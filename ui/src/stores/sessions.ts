/**
 * The shell session behind each tab. The app names a terminal by its
 * session, the UI by its tab: what asks the app about the terminal in front
 * (the side panel) looks its session up here.
 */
import { create } from 'zustand';

interface SessionsState {
  /** Session id by tab id, for tabs whose shell is running. */
  byTab: Record<number, number>;
  link: (tab: number, session: number) => void;
  unlink: (tab: number) => void;
}

export const useSessions = create<SessionsState>()((set) => ({
  byTab: {},
  link: (tab, session) => set((state) => ({ byTab: { ...state.byTab, [tab]: session } })),
  unlink: (tab) =>
    set((state) => {
      const byTab = { ...state.byTab };
      delete byTab[tab];
      return { byTab };
    }),
}));
