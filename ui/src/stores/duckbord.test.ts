import { describe, expect, it } from 'vitest';
import type { AgentStatus } from '../ipc';
import { agentOfProject, duckbordProblem, isCardLink, taskCommand } from './duckbord';

const agent = (command: string, installed = true) =>
  ({ id: command, name: command, command, installed }) as AgentStatus;

describe('taskCommand', () => {
  it('starts each agent on the card, by its number or its id', () => {
    expect(taskCommand('claude', '12')).toBe(
      'claude "Trabaja en la tarjeta #12 del tablero de este proyecto en DuckBord"',
    );
    expect(taskCommand('gemini', '12')).toMatch(/^gemini -i "/);
    expect(taskCommand('codex', '3f2a-9b')).toContain('tarjeta 3f2a-9b del');
    expect(taskCommand('vim', '12')).toBeNull();
  });

  it('never carries anything a shell could run', () => {
    for (const bad of ['1" & calc', '1; calc', '$(calc)', '`calc`', '%PATH%', '-x', '1\r', ''])
      expect(taskCommand('claude', bad), bad).toBeNull();
  });
});

describe('isCardLink', () => {
  it('takes ids only', () => {
    expect(isCardLink({ board: '3f2a-1', card: '12' })).toBe(true);
    expect(isCardLink({ board: '../x', card: '12' })).toBe(false);
    expect(isCardLink({ board: 'a', card: '12 && calc' })).toBe(false);
  });
});

describe('agentOfProject', () => {
  const agents = [agent('claude'), agent('codex'), agent('gemini', false)];
  const tab = (projectId: string, initialCommand?: string) => ({ projectId, initialCommand });

  it('is the last one its terminals run, else the first installed', () => {
    const tabs = [tab('a', 'claude'), tab('a', 'codex --full-auto'), tab('a'), tab('b', 'claude')];
    expect(agentOfProject(tabs, agents, 'a')?.id).toBe('codex');
    expect(agentOfProject(tabs, agents, 'c')?.id).toBe('claude');
    expect(agentOfProject([tab('a', 'gemini')], agents, 'a')?.id).toBe('claude');
    expect(agentOfProject([], [agent('gemini', false)], 'a')).toBeNull();
  });
});

describe('duckbordProblem', () => {
  it('says it to the user, and keeps what it does not know', () => {
    expect(duckbordProblem('DuckBord is not installed on this computer.')).toContain(
      'no está instalado',
    );
    expect(duckbordProblem('No board called "x". Here: Web.')).toContain('ya no está');
    expect(duckbordProblem('Something new')).toContain('Something new');
  });
});
