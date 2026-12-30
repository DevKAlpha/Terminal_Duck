import { describe, expect, it } from 'vitest';
import { highlight, languageOf, MAX_HIGHLIGHT_CHARS, type TokenKind } from './codeSyntax';

/** The tokens of each line that are not blank, as [kind, text]. */
function seen(text: string, path: string): [TokenKind, string][][] {
  return highlight(text, languageOf(path)).map((line) =>
    line.filter((token) => token.text.trim()).map((token) => [token.kind, token.text.trim()]),
  );
}

const kindOf = (lines: [TokenKind, string][][], text: string) =>
  lines.flat().find(([, piece]) => piece === text)?.[0];

describe('the language of a file', () => {
  it('goes by the extension or the name', () => {
    expect(languageOf('ui/src/App.tsx').name).toBe('TypeScript');
    expect(languageOf('C:\\repo\\src\\main.rs').name).toBe('Rust');
    expect(languageOf('Cargo.TOML').name).toBe('TOML');
    expect(languageOf('docs/README.md').kind).toBe('markdown');
    expect(languageOf('Dockerfile').name).toBe('Dockerfile');
  });

  it('is plain text when it is not known', () => {
    expect(languageOf('notes.txt').kind).toBe('plain');
    expect(languageOf('LICENSE').kind).toBe('plain');
  });
});

describe('the colours of code', () => {
  it('gives every line back as it was', () => {
    const samples: [string, string][] = [
      ['a.ts', 'const x = `a ${b}`; // done\nfoo(1.5e3, "q\\"uote")'],
      ['a.py', 'def f(x):\n    """doc\n    more"""\n    return x  # yes'],
      ['a.html', '<div class="a" id=\'b\'>text <!-- c\n-->\n</div>'],
      ['a.md', '# Title\n- item with `code` and [link](http://x)\n```\nraw\n```'],
      ['a.toml', '[package]\nname = "x" # name\n'],
      ['b.unknown', 'just text\r\nwith CRLF'],
    ];
    for (const [path, text] of samples) {
      const lines = highlight(text, languageOf(path)).map((line) =>
        line.map((token) => token.text).join(''),
      );
      expect(lines).toEqual(text.split('\n').map((line) => line.replace(/\r$/, '')));
    }
  });

  it('tells keywords, strings, numbers, comments, functions and types apart', () => {
    const lines = seen('export const total: Total = sum(2, "two") // the sum', 'a.ts');
    expect(lines[0]).toEqual([
      ['keyword', 'export'],
      ['keyword', 'const'],
      ['plain', 'total'],
      ['punct', ':'],
      ['type', 'Total'],
      ['punct', '='],
      ['function', 'sum'],
      ['punct', '('],
      ['number', '2'],
      ['punct', ','],
      ['string', '"two"'],
      ['punct', ')'],
      ['comment', '// the sum'],
    ]);
  });

  it('carries a block comment and a template string to the next lines', () => {
    const lines = seen('/* one\ntwo */ let a = `x\ny` + 1', 'a.js');
    expect(lines[0]).toEqual([['comment', '/* one']]);
    expect(lines[1]?.[0]).toEqual(['comment', 'two */']);
    expect(kindOf(lines, 'let')).toBe('keyword');
    expect(lines[2]).toEqual([
      ['string', 'y`'],
      ['punct', '+'],
      ['number', '1'],
    ]);
  });

  it('carries the triple quotes of Python', () => {
    const lines = seen('x = """start\nmiddle\nend""" # note', 'a.py');
    expect(lines[1]).toEqual([['string', 'middle']]);
    expect(lines[2]).toEqual([
      ['string', 'end"""'],
      ['comment', '# note'],
    ]);
  });

  it('does not take an apostrophe inside a word for a string', () => {
    const lines = seen("echo it's fine\necho 'quoted'", 'a.sh');
    expect(lines[0]?.some(([kind]) => kind === 'string')).toBe(false);
    expect(kindOf(lines, "'quoted'")).toBe('string');
    expect(kindOf(seen("name = f'{x}'", 'a.py'), "f'{x}'")).toBeUndefined();
    expect(kindOf(seen("name = f'{x}'", 'a.py'), "'{x}'")).toBe('string');
  });

  it('starts a comment of a shell only after a space', () => {
    expect(seen('echo a#b # real', 'a.sh')[0]?.at(-1)).toEqual(['comment', '# real']);
    expect(kindOf(seen('echo a#b # real', 'a.sh'), '#')).toBe('punct');
  });

  it('marks the keys of JSON, TOML and YAML', () => {
    const json = seen('{ "name": "duck", "age": 3, "ok": true }', 'a.json');
    expect(kindOf(json, '"name"')).toBe('attr');
    expect(kindOf(json, '"duck"')).toBe('string');
    expect(kindOf(json, '3')).toBe('number');
    expect(kindOf(json, 'true')).toBe('keyword');
    const toml = seen('[dependencies]\nserde = "1"', 'Cargo.toml');
    expect(toml[0]).toEqual([['heading', '[dependencies]']]);
    expect(kindOf(toml, 'serde')).toBe('attr');
    const yaml = seen('  - run: npm test\nurl: http://a.b', 'ci.yml');
    expect(kindOf(yaml, 'run')).toBe('attr');
    expect(kindOf(yaml, 'url')).toBe('attr');
  });

  it('keeps a Rust character that is a double quote short', () => {
    const lines = seen("let q = '\"';\nlet n = 1;", 'a.rs');
    expect(kindOf(lines, 'let')).toBe('keyword');
    expect(lines[1]?.[0]).toEqual(['keyword', 'let']);
  });

  it('marks tags, attributes and comments of markup', () => {
    const lines = seen('<a href="/x" hidden>go</a> <!-- note -->', 'a.html');
    expect(kindOf(lines, 'a')).toBe('tag');
    expect(kindOf(lines, 'href')).toBe('attr');
    expect(kindOf(lines, '"/x"')).toBe('string');
    expect(kindOf(lines, 'hidden')).toBe('attr');
    expect(kindOf(lines, 'go')).toBe('plain');
    expect(kindOf(lines, '<!-- note -->')).toBe('comment');
  });

  it('marks headings, fenced code and code spans of Markdown', () => {
    const lines = seen('## Use\nRun `npm test`.\n```sh\nnpm i\n```\nafter', 'a.md');
    expect(lines[0]).toEqual([['heading', '## Use']]);
    expect(kindOf(lines, '`npm test`')).toBe('string');
    expect(lines[2]).toEqual([['comment', '```sh']]);
    expect(lines[3]).toEqual([['string', 'npm i']]);
    expect(lines[4]).toEqual([['comment', '```']]);
    expect(lines[5]).toEqual([['plain', 'after']]);
  });

  it('shows a huge file without colours', () => {
    const text = `const a = 1;\n${'x'.repeat(MAX_HIGHLIGHT_CHARS)}`;
    expect(highlight(text, languageOf('big.ts'))[0]).toEqual([
      { kind: 'plain', text: 'const a = 1;' },
    ]);
  });
});
