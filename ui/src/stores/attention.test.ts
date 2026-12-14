import { beforeEach, describe, expect, it } from 'vitest';
import { countWaiting, earliestWork, LOG_SIZE, useAttention, waitingLabel } from './attention';
import type { PermissionRequest } from './permissions';

const request = (id: string): PermissionRequest => ({
  program: 'claude',
  agent: 'Claude Code',
  action: 'comando',
  target: 'npm test',
  question: 'Do you want to proceed?',
  keys: { accept: '1', reject: '4' },
  id,
});

beforeEach(() => useAttention.setState({ waiting: {}, working: {}, autopilot: {}, log: {} }));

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

  it('knows which terminals work, since when, and forgets a closed one', () => {
    const store = useAttention.getState();
    store.setWorking(1, { since: 500, by: 'command' });
    store.setWorking(2, { since: 300, by: 'agent' });

    expect(earliestWork(useAttention.getState().working, [1, 2, 3])).toBe(300);
    expect(earliestWork(useAttention.getState().working, [3])).toBeNull();

    store.setWorking(2, null);
    store.forget(1);
    expect(useAttention.getState().working).toEqual({});
  });

  it('says the number in words', () => {
    expect(waitingLabel(1)).toBe('1 agente espera tu permiso');
    expect(waitingLabel(3)).toBe('3 agentes esperan tu permiso');
  });
});
