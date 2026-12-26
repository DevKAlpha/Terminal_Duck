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

  it('has a topic of commands, with something to type in each of its own', () => {
    const topic = HELP_TOPICS.find((one) => one.id === 'commands');

    expect(topic).toBeDefined();
    for (const item of HELP_TOPICS.flatMap((one) => one.items)) {
      if (item.command !== undefined) expect(item.command.trim()).not.toBe('');
    }
    expect(topic!.items.some((item) => item.command)).toBe(true);
  });

  it('has a topic for the log, right before the limits, that says what is never written', () => {
    const ids = HELP_TOPICS.map((one) => one.id);
    expect(ids.indexOf('log')).toBe(ids.length - 2);
    const log = HELP_TOPICS.find((one) => one.id === 'log')!;
    expect(log.items.some((item) => item.text.includes('Nunca anota'))).toBe(true);
    expect(log.items.some((item) => item.text.includes('lo envías tú'))).toBe(true);
  });

  it('ends with what the terminal does not do', () => {
    expect(HELP_TOPICS.at(-1)?.id).toBe('scope');
  });
});
