import { describe, expect, it } from 'vitest';
import type { Installed, InstalledReport } from '../ipc';
import { AGENT_ORDER, BUILTINS, commandsByAgent, promptsHint, toolsOf } from './agentCommands';

function item(overrides: Partial<Installed> = {}): Installed {
  return {
    id: 'i1',
    kind: 'skill',
    name: 'caveman',
    agent: 'claude',
    scope: 'user',
    via: null,
    detail: null,
    source: null,
    version: null,
    enabled: null,
    file: '~/.claude/skills/caveman/SKILL.md',
    warnings: [],
    can_probe: false,
    invoke: '/caveman',
    ...overrides,
  };
}

function report(plugins: Installed[], mcp: Installed[] = []): InstalledReport {
  return { project: null, mcp, plugins, app: [], libraries: [], unreadable: [] };
}

describe('agent commands', () => {
  it('has the own commands of every agent', () => {
    for (const agent of AGENT_ORDER) {
      expect(BUILTINS[agent].length).toBeGreaterThan(0);
      for (const one of BUILTINS[agent]) {
        expect(one.command).not.toBe('');
        expect(one.text).toMatch(/\.$/);
      }
    }
  });

  it('puts each skill, command and server under its agent', () => {
    const found = report(
      [
        item({ id: 'a', name: 'zeta', invoke: '/zeta' }),
        item({ id: 'b', kind: 'command', name: 'deploy', invoke: '/deploy' }),
        item({ id: 'c', name: 'bg', invoke: null }),
        item({ id: 'd', agent: 'codex', name: 'pdf', invoke: '$pdf' }),
        item({ id: 'e', kind: 'plugin', name: 'fmt', invoke: null }),
        item({ id: 'f', kind: 'hook', name: 'Stop', invoke: null }),
      ],
      [item({ id: 'g', kind: 'mcp', name: 'github', invoke: null, can_probe: true })],
    );
    const groups = commandsByAgent(found);

    // Every agent shows its own commands, with or without the user's.
    expect(groups.map((group) => group.agent)).toEqual(AGENT_ORDER);
    const claude = groups[0]!;
    expect(claude.name).toBe('Claude Code');
    expect(claude.callable.map((one) => one.invoke)).toEqual(['/deploy', '/zeta']);
    expect(claude.bySelf.map((one) => one.name)).toEqual(['bg']);
    expect(claude.servers.map((one) => one.name)).toEqual(['github']);
    expect(groups[1]!.callable.map((one) => one.invoke)).toEqual(['$pdf']);
    expect(groups[2]!.callable).toEqual([]);
  });

  it('finds by the command, the name, what it does or its plugin', () => {
    const found = report([
      item({ id: 'a', name: 'review', invoke: '/tools:review', via: 'tools' }),
      item({ id: 'b', name: 'pdf', invoke: '/pdf', detail: 'Crea un índice' }),
    ]);

    const byPlugin = commandsByAgent(found, 'TOOLS');
    expect(byPlugin.map((group) => group.agent)).toEqual(['claude']);
    expect(byPlugin[0]!.callable.map((one) => one.name)).toEqual(['review']);
    expect(byPlugin[0]!.builtins).toEqual([]);

    // Accents and case do not matter; every word must be there.
    expect(commandsByAgent(found, 'indice')[0]!.callable.map((one) => one.name)).toEqual(['pdf']);
    expect(commandsByAgent(found, 'pdf indice')[0]!.callable).toHaveLength(1);
    expect(commandsByAgent(found, 'pdf review')).toEqual([]);

    // The agents' own commands are found too.
    const mcp = commandsByAgent(null, 'reload');
    expect(mcp.map((group) => group.agent)).toEqual(['gemini', 'copilot']);
  });

  it('says how the prompts of a server are called, and its tools once tried', () => {
    expect(promptsHint(item({ kind: 'mcp', name: 'github' }))).toBe('/github:');
    expect(promptsHint(item({ kind: 'mcp', name: 'mi servidor' }))).toBeNull();
    expect(promptsHint(item({ kind: 'mcp', name: 'github', agent: 'codex' }))).toBeNull();

    expect(toolsOf(undefined)).toBeNull();
    expect(toolsOf('running')).toBeNull();
    const answered = { ok: true, code: 'answers', server: null, tools: ['a', 'b'], detail: null };
    expect(toolsOf({ ...answered, code: 'answers' })).toEqual(['a', 'b']);
    expect(toolsOf({ ...answered, ok: false, code: 'exited', tools: [] })).toBeNull();
  });
});
