import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ToolStatus } from '../ipc';

const listTools = vi.fn<() => Promise<ToolStatus[]>>();
vi.mock('../ipc', () => ({
  listTools,
  listAgents: async () => [],
}));

const { installableCommands, missingByGroup, missingTools, needsOf, recommendations, useTools } =
  await import('./tools');

const tool = (id: string, installed: boolean, more: Partial<ToolStatus> = {}): ToolStatus => ({
  id,
  name: id,
  provides: id,
  about: `about ${id}`,
  group: 'basic',
  commands: [id],
  installed,
  install_command: `install ${id}`,
  website: `https://example.com/${id}`,
  for_agents: null,
  ...more,
});

const ids = (items: { tool: ToolStatus }[]) => items.map((item) => item.tool.id);

beforeEach(() => {
  listTools.mockReset();
  useTools.setState({ tools: [], hidden: false, needs: {}, skipped: [] });
});

describe('tools store', () => {
  it('lists only the tools that are not installed', () => {
    const tools = [tool('node', true), tool('docker', false)];

    expect(missingTools(tools).map((item) => item.id)).toEqual(['docker']);
  });

  it('reflects a tool installed since the last check', async () => {
    listTools.mockResolvedValueOnce([tool('node', false)]);
    await useTools.getState().refresh();
    expect(missingTools(useTools.getState().tools)).toHaveLength(1);

    listTools.mockResolvedValueOnce([tool('node', true)]);
    await useTools.getState().refresh();
    expect(missingTools(useTools.getState().tools)).toHaveLength(0);
  });

  it('keeps the last result when a check fails', async () => {
    useTools.setState({ tools: [tool('node', false)] });
    listTools.mockRejectedValueOnce(new Error('ipc down'));

    await useTools.getState().refresh();

    expect(useTools.getState().tools).toHaveLength(1);
  });

  it('hides the list when the user asks, even without storage', () => {
    useTools.getState().hide();

    expect(useTools.getState().hidden).toBe(true);
  });

  it('keeps what the folder of each terminal calls for, until it closes', () => {
    const { setNeeds, forgetNeeds } = useTools.getState();
    setNeeds(3, [{ tool: 'rust', because: 'Cargo.toml' }]);
    const first = useTools.getState().needs;
    // The same answer after the next command changes nothing.
    setNeeds(3, [{ tool: 'rust', because: 'Cargo.toml' }]);
    expect(useTools.getState().needs).toBe(first);

    expect(needsOf(useTools.getState().needs, 3)).toEqual([
      { tool: 'rust', because: 'Cargo.toml' },
    ]);
    expect(needsOf(useTools.getState().needs, 4)).toEqual([]);
    expect(needsOf(useTools.getState().needs, null)).toEqual([]);
    forgetNeeds(3);
    expect(useTools.getState().needs).toEqual({});
  });

  it('remembers "not now" without repeats', () => {
    useTools.getState().skip(['rust']);
    useTools.getState().skip(['rust', 'go']);

    expect(useTools.getState().skipped).toEqual(['rust', 'go']);
  });
});

describe('recommendations', () => {
  const tools = [
    tool('git', false, { for_agents: 'Claude Code lo necesita en Windows' }),
    tool('node', false, { for_agents: 'los agentes de IA se instalan con npm' }),
    tool('rust', false),
    tool('python', true),
    tool('go', false),
  ];

  it('offers what the project calls for first, then what the agents need', () => {
    const needs = [
      { tool: 'rust', because: 'Cargo.toml' },
      { tool: 'node', because: 'package.json' },
      { tool: 'python', because: 'pyproject.toml' },
    ];

    expect(recommendations(tools, needs, [], false)).toEqual([
      { tool: tools[2], reasons: ['lo pide Cargo.toml'] },
      {
        tool: tools[1],
        reasons: ['lo pide package.json', 'los agentes de IA se instalan con npm'],
      },
      { tool: tools[0], reasons: ['Claude Code lo necesita en Windows'] },
    ]);
  });

  it('leaves out what the user put off', () => {
    const needs = [{ tool: 'rust', because: 'Cargo.toml' }];

    expect(ids(recommendations(tools, needs, ['rust', 'git'], false))).toEqual(['node']);
  });

  it('keeps only what the project calls for once the list is hidden', () => {
    const needs = [{ tool: 'node', because: 'package.json' }];

    expect(recommendations(tools, needs, [], true)).toEqual([
      { tool: tools[1], reasons: ['lo pide package.json'] },
    ]);
    expect(recommendations(tools, [], [], true)).toEqual([]);
  });
});

describe('missingByGroup', () => {
  it('sorts the missing tools into groups, in order, without empty groups', () => {
    const tools = [
      tool('jq', false, { group: 'utility' }),
      tool('git', false),
      tool('rust', true, { group: 'language' }),
      tool('node', false),
    ];

    expect(
      missingByGroup(tools).map((group) => [group.label, group.tools.map((item) => item.id)]),
    ).toEqual([
      ['Lo básico', ['git', 'node']],
      ['Shell y utilidades', ['jq']],
    ]);
  });
});

describe('installableCommands', () => {
  it('maps each command of a missing tool with an install command to it', () => {
    const tools = [
      tool('rust', false, { name: 'Rust', commands: ['cargo', 'rustc'] }),
      tool('node', true, { commands: ['node', 'npm'] }),
      tool('dotnet', false, { install_command: null }),
    ];

    const commands = installableCommands(tools);
    expect([...commands.keys()]).toEqual(['cargo', 'rustc']);
    expect(commands.get('cargo')).toEqual({ id: 'rust', name: 'Rust' });
  });
});
