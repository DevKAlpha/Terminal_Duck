import { beforeEach, describe, expect, it } from 'vitest';
import {
  countWaiting,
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
  useAttention.setState({ waiting: {}, ducks: {}, agents: {}, autopilot: {}, log: {} }),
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
  });

  it('says the number in words', () => {
    expect(waitingLabel(1)).toBe('1 agente espera tu respuesta');
    expect(waitingLabel(3)).toBe('3 agentes esperan tu respuesta');
  });
});
