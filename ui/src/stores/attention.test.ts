import { beforeEach, describe, expect, it } from 'vitest';
import {
  agentFinished,
  busyDuck,
  countWaiting,
  DONE_AFTER_MS,
  doneLabel,
  failedLabel,
  groupDuck,
  LOG_SIZE,
  sameDuck,
  useAttention,
  waitingLabel,
  type Duck,
} from './attention';
import { permissionAsk, type AgentAsk } from './asks';

const request = (id: string): AgentAsk =>
  permissionAsk({
    program: 'claude',
    agent: 'Claude Code',
    action: 'comando',
    target: 'npm test',
    question: 'Do you want to proceed?',
    keys: { accept: '1', reject: '4' },
    id,
  });

beforeEach(() =>
  useAttention.setState({
    waiting: {},
    done: {},
    failed: {},
    ducks: {},
    agents: {},
    autopilot: {},
    log: {},
  }),
);

describe('attention store', () => {
  it('counts the terminals that wait, and forgets the answered ones', () => {
    const store = useAttention.getState();
    store.setWaiting(1, request('a'));
    store.setWaiting(2, request('b'));
    expect(countWaiting(useAttention.getState().waiting, [1, 2, 3])).toBe(2);

    store.setWaiting(1, null);

    expect(countWaiting(useAttention.getState().waiting, [1, 2, 3])).toBe(1);
  });

  it('stops counting a request the user saw, and counts the next one', () => {
    const store = useAttention.getState();
    store.setWaiting(1, request('a'));
    const before = useAttention.getState().waiting;

    store.markSeen(1);
    store.markSeen(2);

    expect(useAttention.getState().waiting).toEqual({});
    store.setWaiting(1, request('b'));
    expect(Object.keys(useAttention.getState().waiting)).toEqual(['1']);
    // Nothing changes for a terminal that was not counted.
    useAttention.setState({ waiting: before });
    const unchanged = useAttention.getState().waiting;
    store.markSeen(3);
    expect(useAttention.getState().waiting).toBe(unchanged);
  });

  it('turns the autopilot of one terminal on and off', () => {
    useAttention.getState().toggleAutopilot(4);
    expect(useAttention.getState().autopilot[4]).toBe(true);

    useAttention.getState().toggleAutopilot(4);
    expect(useAttention.getState().autopilot[4]).toBeUndefined();
  });

  it('keeps the last decisions only, and nothing of a closed terminal', () => {
    for (let i = 0; i < LOG_SIZE + 5; i++) {
      useAttention
        .getState()
        .record(5, { at: i, request: `r${i}`, verdict: 'allow', by: 'piloto', reason: '' });
    }
    expect(useAttention.getState().log[5]).toHaveLength(LOG_SIZE);
    expect(useAttention.getState().log[5]!.at(-1)!.request).toBe(`r${LOG_SIZE + 4}`);

    useAttention.getState().setAutopilot(5, true);
    useAttention.getState().setWaiting(5, request('c'));
    useAttention.getState().forget(5);

    const { waiting, autopilot, log } = useAttention.getState();
    expect([waiting[5], autopilot[5], log[5]]).toEqual([undefined, undefined, undefined]);
  });

  it('knows what the duck of each terminal shows, and forgets a closed one', () => {
    const store = useAttention.getState();
    store.setDuck(1, { kind: 'working', since: 500, by: 'command' });
    store.setDuck(2, { kind: 'asleep', since: 300 });
    expect(useAttention.getState().ducks[2]).toEqual({ kind: 'asleep', since: 300 });

    store.setDuck(2, null);
    store.forget(1);
    expect(useAttention.getState().ducks).toEqual({});
  });

  it('knows which agent is open in each terminal, and forgets a closed one', () => {
    const store = useAttention.getState();
    store.setAgent(1, 'claude');
    store.setAgent(2, 'codex');
    const before = useAttention.getState();
    store.setAgent(1, 'claude');
    // The same agent again changes nothing: nobody draws again.
    expect(useAttention.getState()).toBe(before);

    store.setAgent(2, null);
    expect(useAttention.getState().agents).toEqual({ 1: 'claude' });
    store.forget(1);
    expect(useAttention.getState().agents).toEqual({});
  });

  it('a folded group shows the question first, then the work, then sleep', () => {
    const ducks: Record<number, Duck> = {
      1: { kind: 'asleep', since: 100 },
      2: { kind: 'asleep', since: 900 },
      3: { kind: 'working', since: 500, by: 'command' },
      4: { kind: 'working', since: 300, by: 'agent' },
      5: { kind: 'asking', since: 700 },
    };
    expect(groupDuck(ducks, [1, 2, 3, 4, 5])).toBe(ducks[5]);
    // The work from when the first began.
    expect(groupDuck(ducks, [1, 3, 4])).toBe(ducks[4]);
    // Asleep from the last thing that happened in any of them.
    expect(groupDuck(ducks, [1, 2, 6])).toBe(ducks[2]);
    expect(groupDuck(ducks, [6])).toBeNull();
  });

  it('a folded group celebrates an agent that finished before it sleeps, but after work', () => {
    const ducks: Record<number, Duck> = {
      1: { kind: 'asleep', since: 50 },
      2: { kind: 'done', since: 300 },
      3: { kind: 'done', since: 200 },
    };
    expect(groupDuck(ducks, [1, 2, 3])).toEqual({ kind: 'done', since: 200 });
    expect(
      groupDuck({ ...ducks, 4: { kind: 'working', since: 900, by: 'agent' } }, [1, 2, 3, 4]),
    ).toEqual({
      kind: 'working',
      since: 900,
      by: 'agent',
    });
  });

  it('tells when a duck would be drawn the same', () => {
    expect(sameDuck(null, undefined)).toBe(true);
    expect(sameDuck({ kind: 'asleep', since: 1 }, { kind: 'asleep', since: 1 })).toBe(true);
    expect(sameDuck({ kind: 'asleep', since: 1 }, { kind: 'asleep', since: 2 })).toBe(false);
    expect(sameDuck({ kind: 'asleep', since: 1 }, { kind: 'asking', since: 1 })).toBe(false);
    expect(
      sameDuck(
        { kind: 'working', since: 1, by: 'agent' },
        { kind: 'working', since: 1, by: 'command' },
      ),
    ).toBe(false);
    expect(sameDuck({ kind: 'asleep', since: 1 }, null)).toBe(false);
    expect(
      sameDuck(
        { kind: 'offline', since: 1, busy: true },
        { kind: 'offline', since: 1, busy: false },
      ),
    ).toBe(false);
  });

  it('a folded group shows no internet after a question, and boredom before sleep', () => {
    const ducks: Record<number, Duck> = {
      1: { kind: 'asleep', since: 50 },
      2: { kind: 'bored', since: 30 },
      3: { kind: 'bored', since: 40 },
      4: { kind: 'working', since: 10, by: 'command' },
      5: { kind: 'offline', since: 60, busy: false },
      6: { kind: 'asking', since: 70 },
    };
    expect(groupDuck(ducks, [1, 2, 3])).toBe(ducks[3]);
    expect(groupDuck(ducks, [1, 2, 3, 4])).toBe(ducks[4]);
    expect(groupDuck(ducks, [1, 4, 5])).toBe(ducks[5]);
    expect(groupDuck(ducks, [5, 6])).toBe(ducks[6]);
  });

  it('a terminal is at work while its command or agent works, also with no internet', () => {
    expect(busyDuck({ kind: 'working', since: 1, by: 'agent' })).toBe(true);
    expect(busyDuck({ kind: 'offline', since: 1, busy: true })).toBe(true);
    expect(busyDuck({ kind: 'offline', since: 1, busy: false })).toBe(false);
    expect(busyDuck({ kind: 'bored', since: 1 })).toBe(false);
    expect(busyDuck(undefined)).toBe(false);
  });

  it('says the number in words', () => {
    expect(waitingLabel(1)).toBe('1 agente espera tu respuesta');
    expect(waitingLabel(3)).toBe('3 agentes esperan tu respuesta');
  });

  it('keeps the agents that finished until the user sees them, a request or new work', () => {
    const store = useAttention.getState();
    store.setDone(1, 100);
    store.setDone(2, 200);
    store.setDone(3, 300);
    expect(useAttention.getState().done).toEqual({ 1: 100, 2: 200, 3: 300 });

    // The user looks at it.
    store.markSeen(1);
    // It asks: a number, not a «:D».
    store.setWaiting(2, request('a'));
    // It works again.
    store.setDone(3, null);

    expect(useAttention.getState().done).toEqual({});
    expect(Object.keys(useAttention.getState().waiting)).toEqual(['2']);
    store.setDone(4, 400);
    store.forget(4);
    expect(useAttention.getState().done).toEqual({});
  });

  it('says what the smile means', () => {
    expect(doneLabel(1)).toBe('Un agente terminó: te toca escribir');
    expect(doneLabel(2)).toBe('2 agentes terminaron');
  });

  it('keeps work that failed until the user sees it, a request or new work', () => {
    const store = useAttention.getState();
    store.setFailed(1, 100);
    store.setFailed(2, 200);
    store.setFailed(3, 300);
    store.setFailed(4, 400);
    expect(useAttention.getState().failed).toEqual({ 1: 100, 2: 200, 3: 300, 4: 400 });

    store.markSeen(1);
    store.setWaiting(2, request('a'));
    store.setFailed(3, null);
    store.forget(4);

    expect(useAttention.getState().failed).toEqual({});
  });

  it('work ends one way: finished or failed, whichever came last', () => {
    const store = useAttention.getState();
    store.setDone(1, 100);
    store.setFailed(1, 200);
    expect(useAttention.getState().done).toEqual({});
    expect(useAttention.getState().failed).toEqual({ 1: 200 });

    store.setDone(1, 300);
    expect(useAttention.getState().failed).toEqual({});
    expect(useAttention.getState().done).toEqual({ 1: 300 });
  });

  it('a folded group shows work that failed after work, before an agent that finished', () => {
    const ducks: Record<number, Duck> = {
      1: { kind: 'done', since: 100 },
      2: { kind: 'failed', since: 300 },
      3: { kind: 'asleep', since: 50 },
    };
    expect(groupDuck(ducks, [1, 2, 3])).toEqual({ kind: 'failed', since: 300 });
    expect(
      groupDuck({ ...ducks, 4: { kind: 'working', since: 900, by: 'command' } }, [1, 2, 3, 4]),
    ).toEqual({ kind: 'working', since: 900, by: 'command' });
  });

  it('says what the sad face means', () => {
    expect(failedLabel(1)).toBe('Acabó en un error: míralo');
    expect(failedLabel(2)).toBe('2 terminales acabaron en un error');
  });
});

describe('agentFinished', () => {
  const working = { state: 'working' as const, since: 1_000 };

  it('is an agent that worked for a while and now rests', () => {
    expect(agentFinished(working, 'resting', 1_000 + DONE_AFTER_MS)).toBe(true);
  });

  it('is not a blink of work, an agent that asks, closes or rests already', () => {
    expect(agentFinished(working, 'resting', 1_000 + DONE_AFTER_MS - 1)).toBe(false);
    expect(agentFinished(working, 'asking', 60_000)).toBe(false);
    expect(agentFinished(working, null, 60_000)).toBe(false);
    expect(agentFinished({ state: 'asking', since: 0 }, 'resting', 60_000)).toBe(false);
    expect(agentFinished(null, 'resting', 60_000)).toBe(false);
  });
});
