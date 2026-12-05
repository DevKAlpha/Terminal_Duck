import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateInfo } from '../ipc';

const updateStatus = vi.fn<() => Promise<UpdateInfo | null>>();
const installUpdateNow = vi.fn<() => Promise<void>>();
let announce: ((info: UpdateInfo) => void) | null = null;
vi.mock('../ipc', () => ({
  updateStatus,
  installUpdateNow,
  onUpdateReady: async (handler: (info: UpdateInfo) => void) => {
    announce = handler;
    return () => {};
  },
}));

const { displayVersion, useUpdate } = await import('./update');

beforeEach(() => {
  updateStatus.mockReset();
  installUpdateNow.mockReset();
  announce = null;
  useUpdate.setState({ ready: null, error: null });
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
