import { describe, expect, it } from 'vitest';
import { HELP_TOPICS } from './helpTopics';
import {
  RELEASES,
  compareVersions,
  countKinds,
  countText,
  kindText,
  unseenReleases,
  type Release,
} from './releaseNotes';
import { ACTIONS } from './shortcuts';

const release = (version: string): Release => ({
  version,
  summary: `La ${version}.`,
  upgrade: [],
  sections: [{ title: 'Todo', changes: [{ kind: 'added', title: 'Algo', text: 'Hace algo.' }] }],
});

describe('the notes of each version', () => {
  it('has the notes of the version of the app, first', () => {
    // A version cannot reach main without telling what it brings.
    expect(RELEASES[0]?.version).toBe(__APP_VERSION__);
  });

  it('goes from the newest version to the oldest, each once', () => {
    for (let i = 1; i < RELEASES.length; i++) {
      expect(compareVersions(RELEASES[i - 1]!.version, RELEASES[i]!.version)).toBeGreaterThan(0);
    }
  });

  it('explains every change in full sentences', () => {
    for (const { summary, upgrade, sections } of RELEASES) {
      expect(summary.length).toBeGreaterThan(40);
      for (const line of upgrade) expect(line).toMatch(/[.»)]$/);
      expect(sections.length).toBeGreaterThan(0);
      for (const section of sections) {
        expect(section.changes.length).toBeGreaterThan(0);
        for (const change of section.changes) {
          expect(change.title.trim()).not.toBe('');
          expect(change.title).not.toMatch(/\.$/);
          expect(change.text.length).toBeGreaterThan(60);
          expect(change.text).toMatch(/[.»)]$/);
        }
      }
    }
  });

  it('names each change once in a version, and each section once', () => {
    for (const { sections } of RELEASES) {
      const titles = sections.flatMap((section) => section.changes.map((change) => change.title));
      expect(new Set(titles).size).toBe(titles.length);
      const names = sections.map((section) => section.title);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('points only at topics of the guide and shortcuts that exist', () => {
    const topics = new Set(HELP_TOPICS.map((topic) => topic.id));
    const shortcuts = new Set(ACTIONS.map((action) => action.id));
    for (const change of RELEASES.flatMap((r) => r.sections.flatMap((s) => s.changes))) {
      if (change.topic) expect(topics).toContain(change.topic);
      for (const id of change.shortcuts ?? []) expect(shortcuts).toContain(id);
    }
  });

  it('writes the settings of a change as lines of config.toml', () => {
    for (const change of RELEASES.flatMap((r) => r.sections.flatMap((s) => s.changes))) {
      for (const line of change.config?.split('\n') ?? []) {
        expect(line).toMatch(/^(\[[a-z_]+\]|[a-z_-]+ = .+)$/);
      }
    }
  });
});

describe('compareVersions', () => {
  it('compares number by number', () => {
    expect(compareVersions('0.3.0', '0.2.0')).toBeGreaterThan(0);
    expect(compareVersions('0.2.0', '0.10.0')).toBeLessThan(0);
    expect(compareVersions('v1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
    expect(compareVersions('1.0.1', '1.0')).toBeGreaterThan(0);
  });
});

describe('unseenReleases', () => {
  const releases = [release('0.5.0'), release('0.4.0'), release('0.3.0')];
  const versions = (list: Release[]) => list.map((r) => r.version);

  it('tells nothing on the first start', () => {
    expect(unseenReleases(null, '0.5.0', true, releases)).toEqual([]);
  });

  it('tells the current version after an update from one without news', () => {
    expect(versions(unseenReleases(null, '0.4.0', false, releases))).toEqual(['0.4.0']);
  });

  it('tells every version since the last one seen, up to the current one', () => {
    expect(versions(unseenReleases('0.3.0', '0.5.0', false, releases))).toEqual(['0.5.0', '0.4.0']);
    expect(versions(unseenReleases('0.3.0', '0.4.0', false, releases))).toEqual(['0.4.0']);
  });

  it('tells nothing once the current version was seen, or after going back', () => {
    expect(unseenReleases('0.5.0', '0.5.0', false, releases)).toEqual([]);
    expect(unseenReleases('0.5.0', '0.4.0', false, releases)).toEqual([]);
  });

  it('tells nothing for a version without notes', () => {
    expect(unseenReleases(null, '0.9.0', false, releases)).toEqual([]);
  });
});

describe('counting the changes', () => {
  it('counts each kind', () => {
    const counted = countKinds({
      ...release('1.0.0'),
      sections: [
        {
          title: 'A',
          changes: [
            { kind: 'added', title: 'a', text: '' },
            { kind: 'fixed', title: 'b', text: '' },
          ],
        },
        { title: 'B', changes: [{ kind: 'added', title: 'c', text: '' }] },
      ],
    });
    expect(counted).toEqual({ added: 2, changed: 0, fixed: 1 });
  });

  it('says the counts in words, in the singular for one, without the empty kinds', () => {
    expect(countText({ added: 31, changed: 9, fixed: 1 })).toBe(
      '31 añadidos · 9 cambios · 1 corrección',
    );
    expect(countText({ added: 1, changed: 0, fixed: 2 })).toBe('1 añadido · 2 correcciones');
    expect(kindText('changed')).toBe('Cambio');
  });
});
