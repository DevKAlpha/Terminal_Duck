import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLang } from '../i18n';
import { duckbordView, type AgentStatus } from '../ipc';
import {
  agentOfProject,
  connectAtStart,
  duckbordProblem,
  isCardLink,
  isLinkedTo,
  isUnlinked,
  keepLastBoard,
  keepUsed,
  lastBoard,
  setUnlinked,
  taskCommand,
} from './duckbord';

vi.mock('../ipc', () => ({ duckbordView: vi.fn() }));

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

  it('asks in the language of the window', () => {
    useLang.getState().follow('en', 'es');
    try {
      expect(taskCommand('claude', '12')).toBe(
        'claude "Work on card #12 of the board of this project in DuckBord"',
      );
    } finally {
      useLang.getState().follow('es', 'es');
    }
  });

  it('never carries anything a shell could run', () => {
    for (const bad of ['1" & calc', '1; calc', '$(calc)', '`calc`', '%PATH%', '-x', '1\r', ''])
      expect(taskCommand('claude', bad), bad).toBeNull();
  });
});

describe('isCardLink', () => {
  it('takes ids only', () => {
    expect(isCardLink({ board: '3f2a-1', card: '12', web: false })).toBe(true);
    expect(isCardLink({ board: '../x', card: '12', web: true })).toBe(false);
    expect(isCardLink({ board: 'a', card: '12 && calc', web: false })).toBe(false);
  });
});

describe('isLinkedTo', () => {
  it('tells the board of the app from its copy in the browser', () => {
    expect(isLinkedTo({ duckbord: { board: 'a' } }, 'a', false)).toBe(true);
    expect(isLinkedTo({ duckbord: { board: 'a' } }, 'a', true)).toBe(false);
    expect(isLinkedTo({ duckbord: { board: 'a', web: true } }, 'a', true)).toBe(true);
    expect(isLinkedTo({}, 'a', false)).toBe(false);
  });
});

describe('setUnlinked', () => {
  it('remembers the projects whose board the user took away', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    });
    setUnlinked('a', true);
    setUnlinked('b', true);
    setUnlinked('a', false);
    expect([isUnlinked('a'), isUnlinked('b')]).toEqual([false, true]);
    for (const text of ['{', '{"a":1}', 'null']) {
      kept.set('terminal:duckbord-unlinked', text);
      expect(isUnlinked('a'), text).toBe(false);
    }
    vi.unstubAllGlobals();
  });
});

describe('ready from the start', () => {
  const kept = new Map<string, string>();
  const view = vi.mocked(duckbordView);
  beforeEach(() => {
    kept.clear();
    view.mockReset().mockResolvedValue(null);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    });
  });
  afterEach(() => void vi.unstubAllGlobals());

  it('starts DuckBord only for who used its boards here', async () => {
    await connectAtStart();
    expect(view).not.toHaveBeenCalled();
    keepUsed();
    await connectAtStart();
    expect(view).toHaveBeenCalledExactlyOnceWith(null, false, true, null);
  });

  it('does not insist when it is gone, or the user said no', async () => {
    for (const [error, again] of [
      ['DuckBord takes too long to open.', 1],
      ['DuckBord is not installed on this computer.', 0],
      ['The person does not let AI agents use DuckBord.', 0],
    ] as const) {
      keepUsed();
      view.mockRejectedValueOnce(error);
      await connectAtStart();
      view.mockClear();
      await connectAtStart();
      expect(view, error).toHaveBeenCalledTimes(again);
    }
  });

  it('remembers the board looked at last, and only a board', () => {
    expect(lastBoard()).toBeNull();
    keepLastBoard('3f2a-1');
    expect(lastBoard()).toBe('3f2a-1');
    keepLastBoard("x'; alert(1)//");
    expect(lastBoard()).toBeNull();
    keepLastBoard('3f2a-1');
    keepLastBoard(null);
    expect(lastBoard()).toBeNull();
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
