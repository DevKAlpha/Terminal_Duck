import { describe, expect, it, vi } from 'vitest';

// The store imports the Tauri bridge, which needs a real window.
vi.mock('../ipc', () => ({}));

const {
  SIDEBAR_WIDTH,
  SPLIT_RATIO,
  barTextSize,
  effectiveFontSize,
  pickDefaultShell,
  plainFamily,
  sidebarTextSize,
  useSettings,
  withinLimits,
} = await import('./settings');

describe('sizes of the parts of the window', () => {
  it('keeps a size within its limits', () => {
    expect(withinLimits(300, SIDEBAR_WIDTH)).toBe(300);
    expect(withinLimits(10, SIDEBAR_WIDTH)).toBe(SIDEBAR_WIDTH.min);
    expect(withinLimits(5000, SIDEBAR_WIDTH)).toBe(SIDEBAR_WIDTH.max);
    expect(withinLimits(Number.NaN, SPLIT_RATIO)).toBe(SPLIT_RATIO.initial);
  });

  it('never lets a half of a split vanish', () => {
    useSettings.getState().setSplitRatio(0.01);
    expect(useSettings.getState().splitRatio).toBe(SPLIT_RATIO.min);

    useSettings.getState().setSplitRatio(0.99);
    expect(useSettings.getState().splitRatio).toBe(SPLIT_RATIO.max);
  });

  it('stores the sidebar width in whole pixels', () => {
    useSettings.getState().setSidebarWidth(250.6);

    expect(useSettings.getState().sidebarWidth).toBe(251);
  });
});

describe('text of the bars around the terminals', () => {
  it('is smaller than the letter of the look, and still readable', () => {
    expect(barTextSize(16)).toBe(13);
    expect(barTextSize(14)).toBe(12);
    expect(barTextSize(8)).toBe(12);
    expect(barTextSize(32)).toBe(14);
  });
});

describe('letter of the sidebar', () => {
  it('is small, from 12 to 14 pixels', () => {
    expect(sidebarTextSize(16)).toBe(14);
    expect(sidebarTextSize(14)).toBe(12);
    expect(sidebarTextSize(8)).toBe(12);
    expect(sidebarTextSize(32)).toBe(14);
  });

  it('leaves out the pixel fonts of the look', () => {
    const unifont =
      'Unifont, JetBrains Mono, Cascadia Code, Consolas, Menlo, DejaVu Sans Mono, monospace';
    expect(plainFamily(unifont)).toBe(
      'IBM Plex Mono, JetBrains Mono, Cascadia Code, Consolas, Menlo, DejaVu Sans Mono, monospace',
    );
    expect(plainFamily("'VT323', monospace")).toBe('IBM Plex Mono, monospace');
    expect(plainFamily('Unifont')).toBe('IBM Plex Mono, monospace');
  });

  it('keeps a look without pixel fonts as it is', () => {
    expect(plainFamily('Fira Code, Consolas, monospace')).toBe('Fira Code, Consolas, monospace');
  });
});

describe('font zoom', () => {
  it('adds the zoom to the configured size', () => {
    expect(effectiveFontSize(14, 2)).toBe(16);
    expect(effectiveFontSize(14, -3)).toBe(11);
  });

  it('keeps the size readable at both ends', () => {
    expect(effectiveFontSize(14, -100)).toBe(6);
    expect(effectiveFontSize(14, 100)).toBe(48);
  });

  it('does not store zoom beyond the limit, so zooming back works at once', () => {
    useSettings.setState({ zoom: 0, config: null });
    for (let i = 0; i < 20; i++) useSettings.getState().zoomBy(-1);
    expect(useSettings.getState().zoom).toBe(-8);

    useSettings.getState().zoomBy(1);
    expect(useSettings.getState().zoom).toBe(-7);

    useSettings.getState().resetZoom();
    expect(useSettings.getState().zoom).toBe(0);
  });
});

const shells = [
  { id: 'pwsh', name: 'PowerShell', program: 'pwsh.exe', args: [] },
  { id: 'cmd', name: 'Command Prompt', program: 'cmd.exe', args: [] },
];

describe('pickDefaultShell', () => {
  it('uses the configured shell when it is installed', () => {
    expect(pickDefaultShell({ default_shell: 'cmd' }, shells)?.id).toBe('cmd');
  });

  it('falls back to the first shell when none is configured', () => {
    expect(pickDefaultShell({ default_shell: null }, shells)?.id).toBe('pwsh');
  });

  it('falls back to the first shell when the configured one is missing', () => {
    expect(pickDefaultShell({ default_shell: 'fish' }, shells)?.id).toBe('pwsh');
  });

  it('returns nothing when no shell was found', () => {
    expect(pickDefaultShell({ default_shell: null }, [])).toBeUndefined();
  });
});
