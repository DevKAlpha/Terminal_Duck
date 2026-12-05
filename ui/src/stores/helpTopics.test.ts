import { describe, expect, it } from 'vitest';
import { HELP_TOPICS } from './helpTopics';
import { SHORTCUT_GROUPS } from './shortcuts';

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

  it('names only keys that are real shortcuts', () => {
    const shortcuts = new Set(
      SHORTCUT_GROUPS.flatMap((group) => group.shortcuts.map((shortcut) => shortcut.keys)),
    );
    const named = HELP_TOPICS.flatMap((topic) => topic.items.flatMap((item) => item.keys ?? []));

    expect(named.filter((keys) => !shortcuts.has(keys))).toEqual([]);
  });

  it('ends with what the terminal does not do', () => {
    expect(HELP_TOPICS.at(-1)?.id).toBe('scope');
  });
});
