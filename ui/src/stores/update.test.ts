import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateInfo, UpdateStatus } from '../ipc';

const updateStatus = vi.fn<() => Promise<UpdateStatus>>();
const lookForUpdates = vi.fn<() => Promise<void>>();
const installUpdateNow = vi.fn<() => Promise<void>>();
const skynnetUpdateStatus = vi.fn<() => Promise<UpdateInfo | null>>();
const installSkynnetUpdate = vi.fn<() => Promise<void>>();
let announce: ((status: UpdateStatus) => void) | null = null;
let announceBrowser: ((info: UpdateInfo | null) => void) | null = null;
vi.mock('../ipc', () => ({
  updateStatus,
  installUpdateNow,
  lookForUpdates,
  onUpdateChanged: async (handler: (status: UpdateStatus) => void) => {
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

const { displayVersion, NO_BROWSER_UPDATE, NOTHING_KNOWN, useUpdate } = await import('./update');

beforeEach(() => {
  updateStatus.mockReset().mockResolvedValue(NOTHING_KNOWN);
  lookForUpdates.mockReset().mockResolvedValue();
  installUpdateNow.mockReset();
  skynnetUpdateStatus.mockReset().mockResolvedValue(null);
  installSkynnetUpdate.mockReset();
  announce = null;
  announceBrowser = null;
  useUpdate.setState({ status: NOTHING_KNOWN, looking: false, browser: NO_BROWSER_UPDATE });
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
  const found: UpdateStatus = {
    ...NOTHING_KNOWN,
    stage: 'downloading',
    new: { version: '0.1.1', notes: null },
    looked_at: 5,
  };

  it('knows what was there before the window', async () => {
    updateStatus.mockResolvedValueOnce({ ...found, stage: 'ready', percent: 100 });

    await useUpdate.getState().load();

    expect(useUpdate.getState().status.stage).toBe('ready');
  });

  it('hears of a new version before it is downloaded, and how that goes', async () => {
    await useUpdate.getState().load();
    expect(useUpdate.getState().status.new).toBeNull();

    announce?.(found);
    expect(useUpdate.getState().status.new?.version).toBe('0.1.1');

    announce?.({ ...found, percent: 40 });
    expect(useUpdate.getState().status.percent).toBe(40);
  });

  it('keeps what it heard while the answer was on its way', async () => {
    updateStatus.mockImplementationOnce(async () => {
      announce?.(found);
      return NOTHING_KNOWN;
    });

    await useUpdate.getState().load();

    expect(useUpdate.getState().status).toEqual(found);
  });

  it('looks when asked, once at a time, and is free again even if it fails', async () => {
    let fail = (_: unknown) => {};
    lookForUpdates.mockReturnValueOnce(new Promise<void>((_, reject) => (fail = reject)));

    const first = useUpdate.getState().look();
    await useUpdate.getState().look();
    expect(lookForUpdates).toHaveBeenCalledTimes(1);
    expect(useUpdate.getState().looking).toBe(true);
    fail('no');
    await first;

    expect(useUpdate.getState().looking).toBe(false);
  });

  it('says why it could not install, and keeps the version', async () => {
    installUpdateNow.mockRejectedValueOnce('no new version is ready');
    useUpdate.setState({ status: found });

    await useUpdate.getState().installNow();

    expect(useUpdate.getState().status.error).toContain('no new version');
    expect(useUpdate.getState().status.new?.version).toBe('0.1.1');
  });
});

describe('updates of BrowserSkynnet', () => {
  const ready = { version: '0.4.1', notes: 'Cambios' };

  it('knows one that was there before, even when the app cannot say its own', async () => {
    updateStatus.mockRejectedValueOnce('no');
    skynnetUpdateStatus.mockResolvedValueOnce(ready);

    await useUpdate.getState().load();

    expect(useUpdate.getState().browser.ready).toEqual(ready);
    expect(useUpdate.getState().status.new).toBeNull();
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
