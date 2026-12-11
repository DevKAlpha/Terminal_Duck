import { describe, expect, it } from 'vitest';
import { HELP_TOPICS } from './helpTopics';
import { ACTIONS, FIXED_KEYS } from './shortcuts';

describe('help topics', () => {
  it('gives every topic its own id and something to say', () => {
    const ids = HELP_TOPICS.map((topic) => topic.id);

    expect(new Set(ids).size).toBe(ids.length);
    for (const topic of HELP_TOPICS) {
      expect(topic.title).not.toBe('');
      expect(topic.summary).not.toBe('');
      expect(topic.items.length).toBeGreaterThan(0);
    }
  });

  it('names only real shortcuts, and keys the terminal keeps', () => {
    const actions = new Set<string>(ACTIONS.map((action) => action.id));
    const fixed = new Set(FIXED_KEYS.map((one) => one.keys));
    const items = HELP_TOPICS.flatMap((topic) => topic.items);

    expect(items.flatMap((item) => item.shortcuts ?? []).filter((id) => !actions.has(id))).toEqual(
      [],
    );
    expect(items.flatMap((item) => item.keys ?? []).filter((keys) => !fixed.has(keys))).toEqual([]);
  });

  it('ends with what the terminal does not do', () => {
    expect(HELP_TOPICS.at(-1)?.id).toBe('scope');
  });
});
