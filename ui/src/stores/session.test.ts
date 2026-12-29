import { describe, expect, it } from 'vitest';
import type { Session, SessionTab } from '../ipc';
import {
  conversationOf,
  fromSession,
  restoredText,
  resumeCommand,
  screenLines,
  toSessionIn,
  withConversation,
  type Snapshot,
} from './session';
import type { Tab } from './tabs';

const ID = '0f3c2a1e-9b8d-4c7e-a6f5-1d2e3c4b5a69';
const OTHER = '11111111-2222-4333-8444-555555555555';

describe('conversationOf', () => {
  it('reads the conversation a command of Claude Code names', () => {
    expect(conversationOf(`claude --session-id ${ID}`)).toBe(ID);
    expect(conversationOf(`claude --resume ${ID.toUpperCase()}`)).toBe(ID);
    expect(conversationOf(`claude.exe -r ${ID} --model opus`)).toBe(ID);
    expect(conversationOf(`claude --resume=${ID}`)).toBe(ID);
    expect(conversationOf(`claude --session-id "${ID}"`)).toBe(ID);
    expect(conversationOf(`cd C:\\proyecto; claude --resume ${ID}`)).toBe(ID);
  });

  it('knows none when the command does not name one', () => {
    expect(conversationOf('claude')).toBeNull();
    expect(conversationOf('claude --resume')).toBeNull();
    expect(conversationOf('claude --resume mi-sesion')).toBeNull();
    expect(conversationOf(`claude --resume ${ID} --fork-session`)).toBeNull();
    expect(conversationOf(`codex resume ${ID}`)).toBeNull();
  });
});

describe('withConversation', () => {
  it('gives a new conversation of Claude Code its id', () => {
    expect(withConversation('claude', ID)).toBe(`claude --session-id ${ID}`);
    expect(withConversation('claude --model opus ', ID)).toBe(
      `claude --model opus --session-id ${ID}`,
    );
  });

  it('leaves alone what picks its own, answers once or is something else', () => {
    for (const command of [
      'claude --continue',
      'claude -c',
      'claude --resume',
      `claude --session-id ${OTHER}`,
      'claude -p "hola"',
      'claude mcp list',
      'codex',
      'npm run dev',
    ]) {
      expect(withConversation(command, ID)).toBe(command);
    }
    expect(withConversation('claude', 'not-an-id')).toBe('claude');
  });
});

describe('resumeCommand', () => {
  it('takes Claude Code back to its own conversation', () => {
    expect(resumeCommand({ program: 'claude', conversation: ID }, false)?.command).toBe(
      `claude --resume ${ID}`,
    );
  });

  it('takes an agent back to the last conversation of its folder when it was alone there', () => {
    expect(resumeCommand({ program: 'claude', conversation: null }, true)?.command).toBe(
      'claude --continue',
    );
    expect(resumeCommand({ program: 'codex', conversation: null }, true)?.command).toBe(
      'codex resume --last',
    );
    expect(resumeCommand({ program: 'gemini', conversation: null }, true)?.command).toBe(
      'gemini --resume latest',
    );
    expect(resumeCommand({ program: 'opencode', conversation: null }, true)?.command).toBe(
      'opencode --continue',
    );
  });

  it('opens the list of the agent instead of guessing when others shared the folder', () => {
    const claude = resumeCommand({ program: 'claude', conversation: null }, false)!;
    expect(claude.command).toBe('claude --resume');
    expect(claude.note).toContain('elige su conversación');
    expect(resumeCommand({ program: 'codex', conversation: null }, false)?.command).toBe(
      'codex resume',
    );
    expect(resumeCommand({ program: 'gemini', conversation: null }, false)?.note).toContain(
      '/resume',
    );
  });

  it('opens the list of GitHub Copilot CLI, which takes back the last one only when it answers once', () => {
    const copilot = resumeCommand({ program: 'copilot', conversation: null }, true)!;
    expect(copilot.command).toBe('copilot --resume');
    expect(copilot.note).toContain('Elige');
  });

  it('knows nothing of other programs', () => {
    expect(resumeCommand({ program: 'vim', conversation: null }, true)).toBeNull();
  });
});

describe('screenLines', () => {
  it('joins wrapped rows and drops the empty ones at the end', () => {
    expect(
      screenLines([
        { text: 'PS C:\\work> echo una línea muy', wrapped: false },
        { text: ' larga', wrapped: true },
        { text: 'una línea muy larga', wrapped: false },
        { text: 'PS C:\\work>', wrapped: false },
        { text: '', wrapped: false },
        { text: '   ', wrapped: false },
      ]),
    ).toBe('PS C:\\work> echo una línea muy larga\nuna línea muy larga\nPS C:\\work>');
  });

  it('is nothing for an empty screen, and keeps the last 5000 lines', () => {
    expect(screenLines([{ text: '', wrapped: false }])).toBeNull();
    const rows = Array.from({ length: 5003 }, (_, n) => ({ text: String(n), wrapped: false }));
    const kept = screenLines(rows)!.split('\n');
    expect(kept).toHaveLength(5000);
    expect(kept[0]).toBe('3');
  });
});

const saved = (over: Partial<SessionTab>): SessionTab => ({
  title: 'PowerShell',
  shell_id: 'pwsh',
  project_id: null,
  set_id: null,
  command: null,
  transient: false,
  kept: null,
  folder: null,
  running: null,
  agent: null,
  screen: null,
  ...over,
});

const session = (over: Partial<Session>): Session => ({
  saved_at: new Date(2026, 11, 23, 14, 30).getTime(),
  tabs: [],
  group: null,
  active: null,
  split: null,
  last_active: {},
  ...over,
});

describe('fromSession', () => {
  const projects = [{ id: 'p1', name: 'App', path: 'C:\\app' }];
  const sets = [{ id: 's1', name: 'Conjunto 1', projectId: 'p1' }];
  const counter = () => {
    let next = 100;
    return () => next++;
  };

  it('brings the tabs back in their order, groups, split and the one on screen', () => {
    const brought = fromSession(
      session({
        tabs: [
          saved({ title: 'general' }),
          saved({ title: 'server', project_id: 'p1', set_id: 's1', folder: 'C:\\app\\api' }),
          saved({ title: 'agent', project_id: 'p1', set_id: 's1' }),
          saved({ title: 'other', project_id: 'p1' }),
        ],
        group: 's1',
        active: 2,
        split: [1, 2],
        last_active: { '': 0, s1: 2 },
      }),
      projects,
      sets,
      ['pwsh'],
      'pwsh',
      counter(),
    );
    expect(brought.tabs.map((tab) => tab.title)).toEqual(['general', 'server', 'agent', 'other']);
    expect(brought.tabs.map((tab) => tab.id)).toEqual([100, 101, 102, 103]);
    expect(brought.tabs[1]).toMatchObject({ projectId: 'p1', setId: 's1' });
    expect(brought.activeProjectId).toBe('s1');
    expect(brought.activeId).toBe(102);
    expect(brought.split).toEqual({ left: 101, right: 102 });
    expect(brought.lastActive).toEqual({ '': 100, s1: 102 });
    // Only what is on screen starts; the rest when the user goes there.
    expect(brought.tabs.map((tab) => tab.started)).toEqual([false, true, true, false]);
    expect(brought.tabs[1]!.restore?.folder).toBe('C:\\app\\api');
  });

  it('puts the tabs of a project that is gone with the general ones, and changes a shell that is gone', () => {
    const brought = fromSession(
      session({
        tabs: [saved({ title: 'old', project_id: 'gone', set_id: 's1', shell_id: 'fish' })],
        group: 'gone',
        active: 0,
      }),
      projects,
      sets,
      ['pwsh'],
      'pwsh',
      counter(),
    );
    expect(brought.tabs[0]).toMatchObject({ projectId: null, shellId: 'pwsh', started: true });
    expect(brought.tabs[0]!.setId).toBeUndefined();
    expect(brought.activeProjectId).toBeNull();
    expect(brought.activeId).toBe(100);
  });

  it('offers what ran again, and takes agents back to their conversations', () => {
    const brought = fromSession(
      session({
        tabs: [
          saved({ running: 'npm run dev', screen: 'ready' }),
          saved({ folder: 'C:\\app', agent: { program: 'claude', conversation: ID }, screen: 'x' }),
          saved({ folder: 'C:\\app', agent: { program: 'claude', conversation: null } }),
          saved({ folder: 'C:\\app', agent: { program: 'codex', conversation: null } }),
          saved({ folder: 'C:\\app', agent: { program: 'codex', conversation: null } }),
        ],
      }),
      projects,
      sets,
      ['pwsh'],
      'pwsh',
      counter(),
    );
    const [dev, named, alone, codex1, codex2] = brought.tabs.map((tab) => tab.restore!);
    expect(dev).toMatchObject({ running: 'npm run dev', screen: 'ready', resume: null });
    // An agent shows its own conversation: no old screen under it.
    expect(named).toMatchObject({ screen: null, running: null });
    expect(named!.resume?.command).toBe(`claude --resume ${ID}`);
    // The one with a named conversation does not make the other one doubtful.
    expect(alone!.resume?.command).toBe('claude --continue');
    expect(codex1!.resume?.command).toBe('codex resume');
    expect(codex2!.resume?.command).toBe('codex resume');
  });
});

describe('toSessionIn', () => {
  const tab = (over: Partial<Tab>): Tab => ({
    id: 1,
    title: 'PowerShell',
    shellId: 'pwsh',
    projectId: null,
    started: true,
    ...over,
  });

  it('saves started tabs as they are now, and the others as the last run left them', () => {
    const snapshot: Snapshot = {
      pty: 7,
      running: 'npm test',
      agent: null,
      screen: 'PS C:\\app> npm test',
    };
    const result = toSessionIn(
      {
        tabs: [
          tab({ id: 1, projectId: 'p1', folder: 'C:\\kept', initialCommand: 'claude' }),
          tab({
            id: 2,
            started: false,
            restore: {
              folder: 'C:\\app',
              running: null,
              agent: { program: 'claude', conversation: ID },
              screen: null,
              resume: null,
              savedAt: 0,
            },
          }),
          tab({ id: 3, started: false, transient: true }),
        ],
        activeProjectId: null,
        activeId: 2,
        split: { left: 1, right: 2 },
        lastActive: { '': 2, gone: 99 },
      },
      (id) => (id === 1 ? snapshot : null),
    );
    expect(result.tabs[0]).toMatchObject({
      pty: 7,
      folder: null,
      running: 'npm test',
      screen: 'PS C:\\app> npm test',
      kept: 'C:\\kept',
      command: 'claude',
      project_id: 'p1',
    });
    expect(result.tabs[1]).toMatchObject({
      pty: null,
      folder: 'C:\\app',
      agent: { program: 'claude', conversation: ID },
    });
    expect(result.tabs[2]).toMatchObject({ transient: true, folder: null, running: null });
    expect(result.active).toBe(1);
    expect(result.split).toEqual([0, 1]);
    expect(result.last_active).toEqual({ '': 1 });
  });
});

describe('restoredText', () => {
  const base = {
    folder: null,
    running: null,
    agent: null,
    screen: null,
    resume: null,
    savedAt: new Date(2026, 11, 23, 14, 5).getTime(),
  };

  it('paints the old screen dimmed and says where the last run ends', () => {
    const text = restoredText({ ...base, screen: 'PS C:\\app> dir\nlisto' });
    expect(text).toBe(
      '\x1b[2mPS C:\\app> dir\x1b[22m\r\n' +
        '\x1b[2mlisto\x1b[22m\r\n' +
        '\x1b[2m── Hasta aquí, la sesión anterior (23/12 14:05) ──\x1b[22m\r\n',
    );
  });

  it('says what was running, a connection, or the agent coming back', () => {
    expect(restoredText({ ...base, running: 'npm run dev' })).toContain(
      'Estaba ejecutando: npm run dev. Pulsa Enter para ejecutarlo otra vez.',
    );
    expect(restoredText({ ...base, running: 'ssh -p 2222 ana@servidor' })).toContain(
      'Estaba conectada a ana@servidor: pulsa Enter para reconectar.',
    );
    expect(
      restoredText({
        ...base,
        resume: { command: 'claude --continue', note: 'Retomando la conversación.' },
      }),
    ).toContain('Retomando la conversación.');
  });

  it('keeps the saved text as text: no control sequences get through', () => {
    const text = restoredText({ ...base, screen: 'a\x1b]52;c;cHduZWQ=\x07b\x9b2J' });
    expect(text.startsWith('\x1b[2ma]52;c;cHduZWQ=b2J\x1b[22m')).toBe(true);
  });
});
