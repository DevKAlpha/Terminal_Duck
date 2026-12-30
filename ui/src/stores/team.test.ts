import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useLang } from '../i18n';
import type { Tab } from './tabs';
import {
  answerAsk,
  canDeliver,
  flightEnds,
  messageText,
  pairKey,
  partnersOf,
  pump,
  QUEUE_MAX,
  QUIET_MS,
  readPane,
  registerTeamPane,
  rosterOf,
  stateOf,
  TOGETHER_MS,
  useTeam,
  type TeamAsk,
  type TeamWorld,
} from './team';

const tab = (id: number, extra: Partial<Tab> = {}): Tab => ({
  id,
  title: `T${id}`,
  shellId: 'pwsh',
  projectId: 'p',
  started: true,
  ...extra,
});

const sources = {
  tabs: [tab(1, { setId: 's' }), tab(2, { setId: 's' }), tab(3)],
  projects: [{ id: 'p', name: 'Web', path: 'C:/web' }],
  sets: [{ id: 's', name: 'Backend', projectId: 'p' }],
  names: { 1: 'API', 2: 'Tests' },
  agents: { 1: 'claude', 2: 'codex' },
  ducks: { 2: { kind: 'working' as const, since: 0, by: 'agent' as const } },
  folders: { 1: 'C:/web/api' },
};

/** A world of three terminals: 1 and 2 with agents, 3 a plain shell. */
function world(opened: number | string = 9): TeamWorld & { opens: unknown[] } {
  const opens: unknown[] = [];
  return {
    opens,
    tabOfSession: (session) => (session >= 100 ? session - 100 : null),
    roster: (caller) => rosterOf(sources, caller),
    open: (caller, agent, name) => {
      opens.push([caller, agent, name]);
      return opened;
    },
    now: () => 1000,
  };
}

const ask = (kind: TeamAsk['kind'], args: Record<string, unknown> = {}, from = 101): TeamAsk => ({
  ask: 1,
  kind,
  from,
  args,
});

/** A pane that takes messages while `open`, and keeps them. */
function fakePane(id: number, open = true) {
  const pane: { open: boolean; got: string[]; stop: () => void } = {
    open,
    got: [],
    stop: () => {},
  };
  pane.stop = registerTeamPane(id, {
    read: (lines) => ['uno', 'dos  ', '', ''].slice(0, lines),
    deliver: (text): boolean => {
      if (pane.open) pane.got.push(text);
      return pane.open;
    },
  });
  return pane;
}

beforeEach(() => useTeam.setState({ queues: {}, pairs: {}, paused: [], flights: [] }));

describe('the list of terminals', () => {
  it('shows each terminal with its project, set, folder, agent and state', () => {
    expect(rosterOf(sources, 1)).toEqual([
      {
        id: 1,
        name: 'API',
        project: 'Web',
        set: 'Backend',
        folder: 'C:/web/api',
        agent: 'claude',
        state: 'free',
        you: true,
      },
      { id: 2, name: 'Tests', project: 'Web', set: 'Backend', agent: 'codex', state: 'working' },
      { id: 3, name: 'T3', project: 'Web', state: 'shell' },
    ]);
  });

  it('tells what an agent is at by its duck', () => {
    expect(stateOf(null, { kind: 'working', since: 0, by: 'command' })).toBe('shell');
    expect(stateOf('gemini', { kind: 'asking', since: 0 })).toBe('asking');
    expect(stateOf('gemini', { kind: 'done', since: 0 })).toBe('free');
    expect(stateOf('gemini', undefined)).toBe('free');
    // With no internet, an agent at work still works for the others.
    expect(stateOf('claude', { kind: 'offline', since: 0, busy: true })).toBe('working');
    expect(stateOf('claude', { kind: 'offline', since: 0, busy: false })).toBe('free');
  });
});

describe('a message', () => {
  it('says who sends it and how to answer, in the language of the window', () => {
    const from = { id: 3, name: 'API · Claude Code', set: 'Backend' };
    expect(messageText(from, ' ¿Pasan los tests? ')).toBe(
      'Mensaje de la terminal 3 («API · Claude Code», conjunto «Backend»), por Terminal_Duck: ¿Pasan los tests?\n(Para responder, usa terminal_send con to: 3.)',
    );
    useLang.getState().follow('en', 'es');
    try {
      expect(messageText({ ...from, set: null }, 'Run them', true)).toBe(
        'Task from terminal 3 («API · Claude Code»), by Terminal_Duck: Run them\n(When you finish, or if you need something, use terminal_send with to: 3.)',
      );
    } finally {
      useLang.getState().follow('es', 'es');
    }
  });

  it('goes in only when the agent is free and nobody is typing', () => {
    const free = { agent: 'claude', state: 'resting' as const, typedAgo: QUIET_MS, boxEmpty: true };
    expect(canDeliver(free)).toBe(true);
    expect(canDeliver({ ...free, boxEmpty: null })).toBe(true);
    expect(canDeliver({ ...free, boxEmpty: false })).toBe(false);
    expect(canDeliver({ ...free, typedAgo: QUIET_MS - 1 })).toBe(false);
    expect(canDeliver({ ...free, state: 'working' })).toBe(false);
    expect(canDeliver({ ...free, state: 'asking' })).toBe(false);
    expect(canDeliver({ ...free, agent: null })).toBe(false);
    expect(canDeliver({ ...free, agent: 'vim' })).toBe(false);
  });
});

describe('what an agent asks', () => {
  const panes: { stop: () => void }[] = [];
  afterEach(() => panes.splice(0).forEach((pane) => pane.stop()));

  it('is refused to a process outside the terminals', () => {
    expect(answerAsk(ask('list', {}, 7), world())).toMatchObject({ ok: false });
  });

  it('lists the terminals, its own marked', () => {
    const reply = answerAsk(ask('list', {}, 102), world());
    expect(reply.ok && (reply.value as { id: number; you?: true }[]).find((e) => e.you)?.id).toBe(
      2,
    );
  });

  it('reads another terminal, without the empty lines at the end', () => {
    panes.push(fakePane(3));
    expect(answerAsk(ask('read', { id: 3, lines: 60 }), world())).toEqual({
      ok: true,
      value: ['uno', 'dos'],
    });
    expect(answerAsk(ask('read', { id: 8 }), world())).toMatchObject({ ok: false });
    expect(readPane(8, 5)).toBeNull();
  });

  it('delivers a message at once to a free agent, and a duck flies', () => {
    const pane = fakePane(2);
    panes.push(pane);
    const reply = answerAsk(ask('send', { to: 2, text: 'hola' }), world());
    expect(reply).toEqual({ ok: true, value: 'Delivered to terminal 2.' });
    expect(pane.got).toEqual([
      'Mensaje de la terminal 1 («API», conjunto «Backend»), por Terminal_Duck: hola\n(Para responder, usa terminal_send con to: 1.)',
    ]);
    expect(useTeam.getState().flights).toMatchObject([{ from: 1, to: 2 }]);
    expect(useTeam.getState().pairs).toEqual({ [pairKey(1, 2)]: 1000 });
  });

  it('keeps a message until its agent is free', () => {
    const pane = fakePane(2, false);
    panes.push(pane);
    const reply = answerAsk(ask('send', { to: 2, text: 'hola' }), world());
    expect(reply.ok && String(reply.value)).toMatch(/^Queued for terminal 2 \(working\)/);
    expect(pump(2000)).toBe(0);
    pane.open = true;
    expect(pump(2000)).toBe(1);
    expect(pane.got).toHaveLength(1);
    expect(useTeam.getState().queues).toEqual({});
  });

  it('never sends to a shell, to itself, nor between terminals the user stopped', () => {
    expect(answerAsk(ask('send', { to: 3, text: 'x' }), world())).toMatchObject({ ok: false });
    expect(answerAsk(ask('send', { to: 1, text: 'x' }), world())).toMatchObject({ ok: false });
    expect(answerAsk(ask('send', { to: 5, text: 'x' }), world())).toMatchObject({ ok: false });
    useTeam.getState().togglePause(2, 1);
    expect(answerAsk(ask('send', { to: 2, text: 'x' }), world())).toMatchObject({ ok: false });
    useTeam.getState().togglePause(1, 2);
    expect(useTeam.getState().paused).toEqual([]);
  });

  it('keeps at most a few messages waiting for one terminal', () => {
    for (let i = 0; i < QUEUE_MAX; i++) {
      expect(answerAsk(ask('send', { to: 2, text: `${i}` }), world()).ok).toBe(true);
    }
    expect(answerAsk(ask('send', { to: 2, text: 'más' }), world())).toMatchObject({ ok: false });
    // The user stops them: what waited between them goes too.
    useTeam.getState().togglePause(1, 2);
    expect(useTeam.getState().queues).toEqual({});
  });

  it('opens a terminal with the agent asked for, or its own, and gives it the task', () => {
    const here = world(9);
    expect(answerAsk(ask('open', { task: 'Escribe los tests', agent: 'codex' }), here)).toEqual({
      ok: true,
      value: 9,
    });
    expect(answerAsk(ask('open', { task: 'Otra', name: 'Docs' }), here).ok).toBe(true);
    expect(here.opens).toEqual([
      [1, 'codex', null],
      [1, 'claude', 'Docs'],
    ]);
    const queued = useTeam.getState().queues[9]!;
    expect(queued.map((message) => message.text.split(':')[0])).toEqual([
      'Tarea de la terminal 1 («API», conjunto «Backend»), por Terminal_Duck',
      'Tarea de la terminal 1 («API», conjunto «Backend»), por Terminal_Duck',
    ]);
    expect(answerAsk(ask('open', { task: 'x' }), world('No está instalado.'))).toEqual({
      ok: false,
      value: 'No está instalado.',
    });
  });
});

describe('terminals that work together', () => {
  it('while one of them works, for a while after their last message', () => {
    const pairs = { [pairKey(1, 2)]: 0, [pairKey(1, 3)]: 500 };
    const busy = (id: number) => id === 2;
    expect(partnersOf(pairs, [], 1, 1000, busy)).toEqual([2]);
    expect(partnersOf(pairs, [], 1, 1000, () => true)).toEqual([3, 2]);
    expect(partnersOf(pairs, [], 1, TOGETHER_MS + 1, () => true)).toEqual([3]);
    // A pair the user stopped shows, to be let go again.
    expect(partnersOf({}, [pairKey(4, 1)], 1, 0, () => false)).toEqual([4]);
  });

  it('forget a terminal that closed', () => {
    useTeam.setState({
      queues: { 2: [{ from: 1, text: 'a', at: 0 }], 4: [{ from: 3, text: 'b', at: 0 }] },
      pairs: { [pairKey(1, 2)]: 0, [pairKey(3, 4)]: 0 },
      paused: [pairKey(1, 5)],
    });
    useTeam.getState().forget(1);
    expect(useTeam.getState().queues).toEqual({ 4: [{ from: 3, text: 'b', at: 0 }] });
    expect(useTeam.getState().pairs).toEqual({ [pairKey(3, 4)]: 0 });
    expect(useTeam.getState().paused).toEqual([]);
  });
});

describe('the flight of the duck', () => {
  const box = (left: number, top: number) => ({ left, top, width: 10, height: 4 });

  it('goes between the tabs, else between the cards of the sidebar, else nowhere', () => {
    expect(flightEnds([box(0, 0), box(100, 0)], [box(0, 50), box(0, 90)])).toEqual({
      from: [5, 2],
      to: [105, 2],
    });
    expect(flightEnds([box(0, 0), null], [box(0, 50), box(0, 90)])).toEqual({
      from: [5, 52],
      to: [5, 92],
    });
    expect(flightEnds([null, box(0, 0)], [box(0, 50), null])).toBeNull();
  });
});
