import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';
import { langOf, locale, tr, useLang } from './i18n';
import { AGENT_ORDER, BUILTINS, BUILTINS_EN } from './stores/agentCommands';
import { parseRules, rejectionMessage, shownRule } from './stores/autopilot';
import {
  DANGERS,
  EVERYWHERE,
  LINUX_ONLY,
  PROGRAMS,
  REWRITES,
  TASKS,
  TIPS,
} from './stores/guideData';
import {
  DANGERS_EN,
  EVERYWHERE_EN,
  LINUX_ONLY_EN,
  PROGRAMS_EN,
  REWRITES_EN,
  TASKS_EN,
  TIPS_EN,
} from './stores/guideData.en';
import { hintFor } from './stores/guide';
import { HELP_TOPICS } from './stores/helpTopics';
import { HELP_TOPICS_EN } from './stores/helpTopics.en';
import {
  RELEASES,
  countKinds,
  countText,
  kindText,
  releaseBody,
  releaseMarkdown,
  releases,
} from './stores/releaseNotes';
import { RELEASES_EN } from './stores/releaseNotes.en';
import { ACTIONS, FIXED_KEYS, GROUPS, groupText } from './stores/shortcuts';
import { fillTitle } from './stores/tabNames';

const speak = (lang: 'es' | 'en') => useLang.getState().follow(lang, 'es');

afterEach(() => speak('es'));

/** Letters only Spanish uses: an English text never has them. */
const SPANISH = /[áéíóúñÁÉÍÓÚÑ¿¡]/;

/** Every string inside `value`, however deep. */
function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
}

describe('the language', () => {
  it('is Spanish for any kind of Spanish, and English for the rest', () => {
    expect(langOf('es')).toBe('es');
    expect(langOf('es-MX')).toBe('es');
    expect(langOf('ES_es.UTF-8')).toBe('es');
    expect(langOf('en-GB')).toBe('en');
    expect(langOf('fr')).toBe('en');
    expect(langOf(null)).toBe('en');
  });

  it('follows the choice, or the system without one', () => {
    useLang.getState().follow(null, 'en');
    expect(useLang.getState()).toMatchObject({ lang: 'en', picked: false });
    useLang.getState().follow('es');
    expect(useLang.getState()).toMatchObject({ lang: 'es', system: 'en', picked: true });
  });

  it('says each text, date and number in the language in use', () => {
    expect(tr('Cerrar', 'Close')).toBe('Cerrar');
    expect(locale()).toBe('es');
    speak('en');
    expect(tr('Cerrar', 'Close')).toBe('Close');
    expect(locale()).toBe('en-US');
  });
});

describe('the English data', () => {
  it('has no Spanish letters', () => {
    speak('en');
    const english = [
      HELP_TOPICS_EN,
      RELEASES_EN,
      TASKS_EN,
      EVERYWHERE_EN,
      PROGRAMS_EN,
      LINUX_ONLY_EN,
      REWRITES_EN,
      DANGERS_EN,
      TIPS_EN,
      BUILTINS_EN,
      ACTIONS.map((action) => action.what),
      FIXED_KEYS.map((fixed) => fixed.what),
      GROUPS.map(groupText),
    ];
    for (const text of strings(english)) expect(text).not.toMatch(SPANISH);
  });

  it('the help: the same topics, with the same shortcuts, keys and commands', () => {
    expect(HELP_TOPICS_EN.map((topic) => topic.id)).toEqual(HELP_TOPICS.map((topic) => topic.id));
    HELP_TOPICS.forEach((topic, i) => {
      const en = HELP_TOPICS_EN[i]!;
      expect(en.items).toHaveLength(topic.items.length);
      topic.items.forEach((item, j) => {
        const { shortcuts, keys, command } = en.items[j]!;
        expect({ shortcuts, keys, command }).toEqual({
          shortcuts: item.shortcuts,
          keys: item.keys,
          command: item.command,
        });
      });
    });
  });

  it('the news: the same versions and changes, of the same kinds', () => {
    expect(RELEASES_EN.map((release) => release.version)).toEqual(
      RELEASES.map((release) => release.version),
    );
    RELEASES.forEach((release, i) => {
      const en = RELEASES_EN[i]!;
      expect(en.upgrade).toHaveLength(release.upgrade.length);
      expect(en.sections).toHaveLength(release.sections.length);
      release.sections.forEach((section, j) => {
        const changes = en.sections[j]!.changes;
        expect(changes).toHaveLength(section.changes.length);
        section.changes.forEach((change, k) => {
          const { kind, shortcuts, keys, topic, config } = changes[k]!;
          expect({ kind, shortcuts, keys, topic, config: config !== undefined }).toEqual({
            kind: change.kind,
            shortcuts: change.shortcuts,
            keys: change.keys,
            topic: change.topic,
            config: change.config !== undefined,
          });
        });
      });
    });
  });

  it('the help line: the same commands, and as many rewrites, warnings and tips', () => {
    expect(Object.keys(TASKS_EN).sort()).toEqual(TASKS.map((task) => task.posix).sort());
    expect(Object.keys(EVERYWHERE_EN)).toEqual(Object.keys(EVERYWHERE));
    expect(Object.keys(PROGRAMS_EN)).toEqual(Object.keys(PROGRAMS));
    expect(Object.keys(LINUX_ONLY_EN)).toEqual(Object.keys(LINUX_ONLY));
    expect(REWRITES_EN).toHaveLength(REWRITES.length);
    expect(DANGERS_EN).toHaveLength(DANGERS.length);
    expect(TIPS_EN).toHaveLength(TIPS.length);
  });

  it('the commands of the agents: the same, in the same order', () => {
    for (const agent of AGENT_ORDER) {
      expect(BUILTINS_EN[agent]).toHaveLength(BUILTINS[agent].length);
      BUILTINS[agent].forEach((one, i) => {
        // The examples change their placeholder: /nombre-del-prompt, /prompt-name.
        expect(BUILTINS_EN[agent][i]!.command[0]).toBe(one.command[0]);
      });
    }
  });
});

describe('in English', () => {
  it('the help line explains, warns and corrects', () => {
    speak('en');
    const guide = { shell: 'pwsh', programs: new Set(['git']) };
    expect(hintFor('git status', guide)?.text).toBe('Shows which files changed');
    expect(hintFor('rm -rf build', guide)?.text).toMatch(/^In PowerShell/);
    expect(hintFor('sudo apt update', guide)?.text).toBe(
      'is from Linux: runs a command as administrator. On Windows, open the terminal as administrator.',
    );
  });

  it('the news, with their kinds and counts', () => {
    speak('en');
    expect(releases()).toBe(RELEASES_EN);
    expect(kindText('fixed')).toBe('Fix');
    expect(countText({ added: 2, changed: 1, fixed: 0 })).toBe('2 added · 1 change');
    speak('es');
    expect(releases()).toBe(RELEASES);
    expect(countText({ added: 2, changed: 1, fixed: 0 })).toBe('2 añadidos · 1 cambio');
  });

  it('the autopilot reads rules in both languages and shows them in the one in use', () => {
    const parsed = parseRules('## Allow\n- edit: src/**\n## Rechazar\n- borrar: **\n');
    expect(parsed.errors).toEqual([]);
    expect(parsed.rules.map((rule) => [rule.section, rule.text])).toEqual([
      ['allow', 'editar: src/**'],
      ['deny', 'borrar: **'],
    ]);
    speak('en');
    expect(shownRule('editar: src/**')).toBe('edit: src/**');
    expect(rejectionMessage({ verdict: 'deny', reason: '', rule: parsed.rules[1]! })).toMatch(
      /^The autopilot of Terminal_Duck rejected it by the rule «delete: \*\*»/,
    );
  });

  it('tab names take the gaps in English too', () => {
    const parts = { agent: 'Claude Code', command: 'claude', shell: 'PowerShell', task: 'Fix it' };
    expect(fillTitle('{agent}: {task}', parts)).toBe('Claude Code: Fix it');
    expect(fillTitle('{command} · {shell}', { ...parts, agent: null, task: null })).toBe(
      'claude · PowerShell',
    );
  });
});

describe('the text of a GitHub release', () => {
  const [newest] = RELEASES;

  it('has the notes in each language, with their counts and settings', () => {
    const es = releaseMarkdown(newest!, 'es');
    const en = releaseMarkdown(RELEASES_EN[0]!, 'en');
    expect(es).toMatch(/^## Terminal_Duck \d+\.\d+[A-Z]\n/);
    expect(es).toContain(`**${countText(countKinds(newest!), 'es')}**`);
    expect(en).toContain(`**${countText(countKinds(newest!), 'en')}**`);
    for (const section of RELEASES_EN[0]!.sections) expect(en).toContain(`### ${section.title}`);
    expect(en).toContain('- **Added: ');
    expect(en).toContain('  ```toml');
  });

  it('puts the Spanish first, then the English', () => {
    const body = releaseBody(newest!.version)!;
    const [es, en] = body.split('\n\n---\n\n');
    expect(es).toBe(releaseMarkdown(newest!, 'es'));
    expect(en).toBe(`${releaseMarkdown(RELEASES_EN[0]!, 'en')}\n`);
    expect(releaseBody('9.9.9')).toBeNull();
  });
});

/**
 * Texts with Spanish letters left outside `tr(…)`. A text counts as said
 * in both languages when it sits inside a call of `tr`, under an `es` key
 * (next to its `en`), or in a list or map whose name a call of `tr` uses
 * (`tr(VERBS, VERBS_EN)`). Texts without accents («Cerrar») escape this
 * test: the live check of the window looks for those.
 */
const SOURCES = import.meta.glob(['./**/*.ts', './**/*.tsx', '!./**/*.test.ts', '!./**/*.en.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** Files of data whose English is in their `.en.ts` twin, tested above. */
const TWINNED = new Set(['./stores/guideData.ts', './testSetup.ts']);

/** Codes and words the user types, which stay as they are in both languages. */
const ALLOWED: Record<string, string[]> = {
  // Who answered, as the log keeps it; shown through tr().
  './components/AutopilotPanel.tsx': ['tú'],
  './components/TerminalPane.tsx': ['tú'],
  './stores/attention.ts': ['tú'],
  './stores/permissions.ts': ['tú'],
  // The two languages, each in itself.
  './i18n.ts': ['Español'],
  './components/LanguagePicker.tsx': [
    'Choose your language · Elige el idioma',
    'Elige el idioma · Choose your language',
    'Lo cambias cuando quieras en «Idioma», en la barra lateral.',
  ],
  // What Rust sends: a code, not a text.
  './stores/extensions.ts': ['dirección'],
  // Names of keys the user may type in config.toml, in either language.
  './stores/shortcuts.ts': ['mayús', 'RePág', 'AvPág', 'retroceso', 'repág', 'avpág'],
};

function untranslated(file: string, source: string): string[] {
  const sf = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const paired = new Set<string>();
  const findPaired = (node: ts.Node, insideTr: boolean): void => {
    const isTr =
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'tr';
    if (insideTr && ts.isIdentifier(node)) paired.add(node.text);
    ts.forEachChild(node, (child) => findPaired(child, insideTr || isTr));
  };
  findPaired(sf, false);

  const saidInBoth = (node: ts.Node): boolean => {
    for (let up = node.parent; up; up = up.parent) {
      if (ts.isImportDeclaration(up)) return true;
      if (ts.isCallExpression(up) && ts.isIdentifier(up.expression) && up.expression.text === 'tr')
        return true;
      if (ts.isPropertyAssignment(up) && ts.isIdentifier(up.name) && up.name.text === 'es')
        return true;
      if (ts.isVariableDeclaration(up) && ts.isIdentifier(up.name) && paired.has(up.name.text))
        return true;
    }
    return false;
  };

  const found: string[] = [];
  const visit = (node: ts.Node) => {
    let text: string | null = null;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) text = node.text;
    else if (ts.isTemplateExpression(node))
      text = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join('…');
    else if (ts.isJsxText(node)) text = node.text.trim();
    if (text && SPANISH.test(text) && !saidInBoth(node) && !ALLOWED[file]?.includes(text)) {
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
      found.push(`${file}:${line + 1} ${text}`);
    }
    if (!ts.isTemplateExpression(node)) ts.forEachChild(node, visit);
    else node.templateSpans.forEach((span) => visit(span.expression));
  };
  visit(sf);
  return found;
}

describe('every text of the window', () => {
  // It parses every file of the window: under a second alone, but more than
  // the usual five on the first run after a change, with every file at once.
  it('has its English', { timeout: 30_000 }, () => {
    const files = Object.keys(SOURCES).filter((file) => !TWINNED.has(file));
    expect(files.length).toBeGreaterThan(80);
    expect(files.flatMap((file) => untranslated(file, SOURCES[file]!))).toEqual([]);
  });
});
