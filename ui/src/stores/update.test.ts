import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateInfo } from '../ipc';

const updateStatus = vi.fn<() => Promise<UpdateInfo | null>>();
const installUpdateNow = vi.fn<() => Promise<void>>();
const skynnetUpdateStatus = vi.fn<() => Promise<UpdateInfo | null>>();
const installSkynnetUpdate = vi.fn<() => Promise<void>>();
let announce: ((info: UpdateInfo) => void) | null = null;
let announceBrowser: ((info: UpdateInfo | null) => void) | null = null;
vi.mock('../ipc', () => ({
  updateStatus,
  installUpdateNow,
  onUpdateReady: async (handler: (info: UpdateInfo) => void) => {
    announce = handler;
    return () => {};
  },
  skynnetUpdateStatus,
  installSkynnetUpdate,
  onSkynnetUpdate: async (handler: (info: UpdateInfo | null) => void) => {
    announceBrowser = handler;
    return () => {};
  },
}));

const { displayVersion, NO_BROWSER_UPDATE, useUpdate } = await import('./update');

beforeEach(() => {
  updateStatus.mockReset();
  installUpdateNow.mockReset();
  skynnetUpdateStatus.mockReset().mockResolvedValue(null);
  installSkynnetUpdate.mockReset();
  announce = null;
  announceBrowser = null;
  useUpdate.setState({ ready: null, error: null, browser: NO_BROWSER_UPDATE });
});

describe('displayVersion', () => {
  it('says the third number as a letter', () => {
    expect(displayVersion('0.1.0')).toBe('0.1A');
    expect(displayVersion('0.1.1')).toBe('0.1B');
    expect(displayVersion('v0.2.25')).toBe('0.2Z');
  });

  it('keeps the numbers past Z and anything it does not know', () => {
    expect(displayVersion('0.1.26')).toBe('0.1.26');
    expect(displayVersion('0.1.0-beta')).toBe('0.1.0-beta');
  });
});

describe('update store', () => {
  it('knows a version that was ready before the window asked', async () => {
    updateStatus.mockResolvedValueOnce({ version: '0.1.2', notes: null });

    await useUpdate.getState().load();

    expect(useUpdate.getState().ready?.version).toBe('0.1.2');
  });

  it('hears about a version that gets ready later', async () => {
    updateStatus.mockResolvedValueOnce(null);
    await useUpdate.getState().load();
    expect(useUpdate.getState().ready).toBeNull();

    announce?.({ version: '0.1.3', notes: 'Cambios' });

    expect(useUpdate.getState().ready).toEqual({ version: '0.1.3', notes: 'Cambios' });
  });

  it('keeps the reason when installing now fails', async () => {
    installUpdateNow.mockRejectedValueOnce('no new version is ready');

    await useUpdate.getState().installNow();

    expect(useUpdate.getState().error).toContain('no new version');
  });
});

describe('updates of BrowserSkynnet', () => {
  const ready = { version: '0.4.1', notes: 'Cambios' };

  it('knows one that was there before, even when the app cannot say its own', async () => {
    updateStatus.mockRejectedValueOnce('no');
    skynnetUpdateStatus.mockResolvedValueOnce(ready);

    await useUpdate.getState().load();

    expect(useUpdate.getState().browser.ready).toEqual(ready);
    expect(useUpdate.getState().ready).toBeNull();
  });

  it('hears about one that comes later, and when it no longer applies', async () => {
    await useUpdate.getState().load();

    announceBrowser?.(ready);
    expect(useUpdate.getState().browser.ready).toEqual(ready);

    announceBrowser?.(null);
    expect(useUpdate.getState().browser.ready).toBeNull();
  });

  it('installs it once, and says so until the user has seen it', async () => {
    let end = () => {};
    installSkynnetUpdate.mockReturnValueOnce(new Promise<void>((resolve) => (end = resolve)));
    useUpdate.setState({ browser: { ...NO_BROWSER_UPDATE, ready } });

    const first = useUpdate.getState().installBrowser();
    await useUpdate.getState().installBrowser();
    expect(useUpdate.getState().browser.busy).toBe(true);
    end();
    await first;

    expect(installSkynnetUpdate).toHaveBeenCalledTimes(1);
    expect(useUpdate.getState().browser).toEqual({ ...NO_BROWSER_UPDATE, done: '0.4.1' });
    useUpdate.getState().browserSeen();
    expect(useUpdate.getState().browser).toEqual(NO_BROWSER_UPDATE);
  });

  it('keeps the version and the reason when it fails, to try again', async () => {
    installSkynnetUpdate.mockRejectedValueOnce('sin conexión');
    useUpdate.setState({ browser: { ...NO_BROWSER_UPDATE, ready } });

    await useUpdate.getState().installBrowser();

    expect(useUpdate.getState().browser).toEqual({
      ready,
      busy: false,
      done: null,
      error: 'sin conexión',
    });
  });
});
