import { create } from 'zustand';
import { internetOnline, onInternet } from '../ipc';

/**
 * Whether the computer reaches the internet. With none, the ducks of the
 * terminals look for the connection (see `Duck`).
 */
interface NetworkState {
  /** When the internet went, `null` while there is internet. */
  offlineSince: number | null;
  setOnline: (online: boolean, now?: number) => void;
}

export const useNetwork = create<NetworkState>()((set) => ({
  offlineSince: null,
  setOnline: (online, now = Date.now()) =>
    set((state) =>
      online
        ? state.offlineSince === null
          ? state
          : { offlineSince: null }
        : state.offlineSince === null
          ? { offlineSince: now }
          : state,
    ),
}));

/**
 * Whether there is internet, from what Windows says (`system`, `null`
 * where it does not say) and what the web view says (`browser`). The web
 * view only knows whether the computer is on a network: a network without
 * internet is online for it. Windows knows, by the check it runs anyway.
 */
export function isOnline(system: boolean | null, browser: boolean): boolean {
  return browser && system !== false;
}

/**
 * Follows the internet from now on, into `useNetwork`; the function it
 * gives back stops. The app sends nothing of its own to find out: it asks
 * Windows and the web view.
 */
export function watchInternet(): () => void {
  let system: boolean | null = null;
  let stopped = false;
  const update = () => {
    if (!stopped) useNetwork.getState().setOnline(isOnline(system, navigator.onLine));
  };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  const unlisten = onInternet((online) => {
    system = online;
    update();
  });
  void internetOnline()
    .then((online) => {
      system = online;
      update();
    })
    .catch(() => {});
  update();
  return () => {
    stopped = true;
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
    void unlisten.then((stop) => stop()).catch(() => {});
  };
}
