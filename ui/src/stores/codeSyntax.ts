/**
 * Colours for the code of the side panel, as a code editor gives them: the
 * words of the language, strings, comments, numbers, the names of functions
 * and types. A small tokenizer, line by line, that carries from one line to
 * the next what spans several (a block comment, a template string, a fenced
 * block of Markdown). It does not parse: a rare construct takes the colour of
 * its neighbours, never breaks the text, and every line of tokens joins back
 * into the line it came from.
 */

export type TokenKind =
  | 'plain'
  | 'comment'
  | 'string'
  | 'number'
  | 'keyword'
  | 'type'
  | 'function'
  | 'tag'
  | 'attr'
  | 'heading'
  | 'punct';

export interface Token {
  kind: TokenKind;
  text: string;
}

/** A language the panel knows, by the extension or the name of the file. */
export interface Language {
  /** Shown over the code; `null`: plain text, named by the panel. */
  name: string | null;
  kind: 'code' | 'markup' | 'markdown' | 'plain';
  /** Starts of a comment to the end of the line. */
  line: string[];
  /** A line comment needs a space or the start of the line before it (`#` in a shell). */
  lineAfterSpace: boolean;
  /** Block comments: opening and closing marks. */
  block: [string, string][];
  /** Quotes of strings, the longest first. */
  quotes: string[];
  /** Quotes whose strings may go on in the next lines. */
  multiline: string[];
  keywords: ReadonlySet<string>;
  /** Keywords in any case (SQL, PowerShell). */
  anyCase: boolean;
  /** Capitalised names are types. */
  types: boolean;
  /** Names with dashes (CSS, shells). */
  dashes: boolean;
  /** A string or name followed by `:` is a key (JSON, CSS properties). */
  keys: boolean;
  /** Keys at the start of a line before `=` or `:`, and `[sections]` (TOML, YAML, INI). */
  config: boolean;
}

/** Beyond this, the file is shown without colours: it would cost more than it helps. */
export const MAX_HIGHLIGHT_CHARS = 400_000;

const words = (text: string) => new Set(text.split(/\s+/).filter(Boolean));

const JS = words(`
  abstract as async await break case catch class const continue debugger declare default
  delete do else enum export extends false finally for from function get if implements
  import in infer instanceof interface is keyof let namespace new null of private protected
  public readonly return satisfies set static super switch this throw true try type typeof
  undefined var void while with yield`);
const RUST = words(`
  as async await break const continue crate dyn else enum extern false fn for if impl in let
  loop macro_rules match mod move mut pub ref return self Self static struct super trait true
  type union unsafe use where while`);
const PYTHON = words(`
  and as assert async await break case class continue def del elif else except False finally
  for from global if import in is lambda match None nonlocal not or pass raise return self True
  try while with yield`);
const GO = words(`
  break case chan const continue default defer else fallthrough false for func go goto if
  import interface map nil package range return select struct switch true type var`);
const C_LIKE = words(`
  abstract auto bool boolean break byte case catch char class const continue default delete do
  double echo else enum extends extern false final finally float for fun func function goto if
  implements import in inline int interface internal let long namespace new nil null nullptr
  object override package private protected public return self short signed sizeof static
  struct super switch template this throw throws true try typedef typename union unsigned using
  val var virtual void volatile when where while`);
const SHELL = words(`
  begin break case catch continue do done elif else elseif end esac exit export fi filter
  finally for foreach function if in local param process return select source switch then
  throw trap try until while`);
const SQL = words(`
  add all alter and as asc begin between by case check commit create default delete desc
  distinct drop else end exists foreign from full group having in index inner insert into is
  join key left like limit not null offset on or order outer primary references right rollback
  select set table then transaction union unique update values view when where with`);
const CONSTANTS = words('true false null yes no on off');
const CSS_WORDS = words('important inherit initial unset none auto');

const BASE: Language = {
  name: null,
  kind: 'code',
  line: [],
  lineAfterSpace: false,
  block: [],
  quotes: [],
  multiline: [],
  keywords: new Set(),
  anyCase: false,
  types: false,
  dashes: false,
  keys: false,
  config: false,
};

const lang = (name: string, spec: Partial<Language>): Language => ({ ...BASE, ...spec, name });

const C_COMMENTS = { line: ['//'], block: [['/*', '*/']] as [string, string][] };
const TYPESCRIPT = lang('TypeScript', {
  ...C_COMMENTS,
  quotes: ['`', '"', "'"],
  multiline: ['`'],
  keywords: JS,
  types: true,
});
const JAVASCRIPT = { ...TYPESCRIPT, name: 'JavaScript' };
const CONFIG = {
  line: ['#'],
  lineAfterSpace: true,
  quotes: ['"""', "'''", '"', "'"],
  multiline: ['"""', "'''"],
  keywords: CONSTANTS,
  config: true,
};
const SHELL_SPEC = {
  line: ['#'],
  lineAfterSpace: true,
  quotes: ['"', "'"],
  keywords: SHELL,
  dashes: true,
};
const MARKUP = lang('HTML', { kind: 'markup', block: [['<!--', '-->']] });

const BY_EXTENSION: Record<string, Language> = {
  ts: TYPESCRIPT,
  tsx: TYPESCRIPT,
  mts: TYPESCRIPT,
  cts: TYPESCRIPT,
  js: JAVASCRIPT,
  jsx: JAVASCRIPT,
  mjs: JAVASCRIPT,
  cjs: JAVASCRIPT,
  rs: lang('Rust', {
    ...C_COMMENTS,
    quotes: ['"'],
    multiline: ['"'],
    keywords: RUST,
    types: true,
  }),
  go: lang('Go', {
    ...C_COMMENTS,
    quotes: ['`', '"', "'"],
    multiline: ['`'],
    keywords: GO,
    types: true,
  }),
  py: lang('Python', {
    line: ['#'],
    quotes: ['"""', "'''", '"', "'"],
    multiline: ['"""', "'''"],
    keywords: PYTHON,
    types: true,
  }),
  java: lang('Java', { ...C_COMMENTS, quotes: ['"', "'"], keywords: C_LIKE, types: true }),
  kt: lang('Kotlin', { ...C_COMMENTS, quotes: ['"', "'"], keywords: C_LIKE, types: true }),
  swift: lang('Swift', { ...C_COMMENTS, quotes: ['"'], keywords: C_LIKE, types: true }),
  c: lang('C', { ...C_COMMENTS, quotes: ['"', "'"], keywords: C_LIKE, types: true }),
  h: lang('C', { ...C_COMMENTS, quotes: ['"', "'"], keywords: C_LIKE, types: true }),
  cpp: lang('C++', { ...C_COMMENTS, quotes: ['"', "'"], keywords: C_LIKE, types: true }),
  hpp: lang('C++', { ...C_COMMENTS, quotes: ['"', "'"], keywords: C_LIKE, types: true }),
  cs: lang('C#', { ...C_COMMENTS, quotes: ['"', "'"], keywords: C_LIKE, types: true }),
  php: lang('PHP', {
    line: ['//', '#'],
    block: [['/*', '*/']],
    quotes: ['"', "'"],
    keywords: C_LIKE,
    types: true,
  }),
  css: lang('CSS', {
    block: [['/*', '*/']],
    quotes: ['"', "'"],
    keywords: CSS_WORDS,
    dashes: true,
    keys: true,
  }),
  scss: lang('SCSS', {
    ...C_COMMENTS,
    quotes: ['"', "'"],
    keywords: CSS_WORDS,
    dashes: true,
    keys: true,
  }),
  json: lang('JSON', { quotes: ['"'], keywords: CONSTANTS, keys: true }),
  jsonc: lang('JSON', { ...C_COMMENTS, quotes: ['"'], keywords: CONSTANTS, keys: true }),
  toml: lang('TOML', CONFIG),
  yaml: lang('YAML', CONFIG),
  yml: lang('YAML', CONFIG),
  ini: lang('INI', { ...CONFIG, line: ['#', ';'] }),
  env: lang('Env', CONFIG),
  sh: lang('Shell', SHELL_SPEC),
  bash: lang('Shell', SHELL_SPEC),
  zsh: lang('Shell', SHELL_SPEC),
  ps1: lang('PowerShell', { ...SHELL_SPEC, block: [['<#', '#>']], anyCase: true }),
  psm1: lang('PowerShell', { ...SHELL_SPEC, block: [['<#', '#>']], anyCase: true }),
  sql: lang('SQL', {
    line: ['--'],
    block: [['/*', '*/']],
    quotes: ["'", '"'],
    keywords: SQL,
    anyCase: true,
  }),
  html: MARKUP,
  htm: MARKUP,
  vue: { ...MARKUP, name: 'Vue' },
  svelte: { ...MARKUP, name: 'Svelte' },
  xml: { ...MARKUP, name: 'XML' },
  svg: { ...MARKUP, name: 'SVG' },
  md: lang('Markdown', { kind: 'markdown' }),
  markdown: lang('Markdown', { kind: 'markdown' }),
};

const BY_NAME: Record<string, Language> = {
  dockerfile: lang('Dockerfile', SHELL_SPEC),
  makefile: lang('Makefile', SHELL_SPEC),
  '.gitignore': lang('Git', { line: ['#'] }),
  '.env': lang('Env', CONFIG),
};

const PLAIN: Language = { ...BASE, kind: 'plain' };

/** The language of a file, by its name; plain text when it is not known. */
export function languageOf(path: string): Language {
  const name = (path.split(/[\\/]/).pop() ?? '').toLowerCase();
  const named = BY_NAME[name];
  if (named) return named;
  const dot = name.lastIndexOf('.');
  if (dot < 0) return PLAIN;
  return BY_EXTENSION[name.slice(dot + 1)] ?? PLAIN;
}

/** What a line leaves open for the next one. */
interface Carry {
  /** The mark that closes it: a block comment, a string, a Markdown fence. */
  close: string | null;
  kind: TokenKind;
  /** Inside a tag of markup, among its attributes. */
  inTag: boolean;
}

/** The text of a file split into lines of tokens, with the colours of its language. */
export function highlight(text: string, language: Language): Token[][] {
  const lines = text.split('\n').map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line));
  if (language.kind === 'plain' || text.length > MAX_HIGHLIGHT_CHARS) {
    return lines.map((line) => (line ? [{ kind: 'plain', text: line }] : []));
  }
  const carry: Carry = { close: null, kind: 'plain', inTag: false };
  const scan =
    language.kind === 'markup'
      ? markupLine
      : language.kind === 'markdown'
        ? markdownLine
        : codeLine;
  return lines.map((line) => merge(scan(line, language, carry)));
}

/** Joins neighbours of the same kind, so that a line draws with few pieces. */
function merge(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (const token of tokens) {
    if (!token.text) continue;
    const last = out.at(-1);
    if (last && last.kind === token.kind) last.text += token.text;
    else out.push({ ...token });
  }
  return out;
}

const isWordChar = (char: string | undefined) => char !== undefined && /[\w$]/.test(char);
/** Prefixes before a quote that still start a string: f'…', r"…", b'…', @"…". */
const STRING_PREFIX = /(?:^|[^\w$])(?:[rRbBuUfF]{1,2}|@|L|u8)$/;

/** Where a string that starts at `from` ends (after its quote), or -1 if it goes on. */
function stringEnd(line: string, from: number, quote: string): number {
  for (let at = from; at < line.length; at += 1) {
    if (line[at] === '\\' && quote !== "'''" && quote !== '"""') {
      at += 1;
      continue;
    }
    if (line.startsWith(quote, at)) return at + quote.length;
  }
  return -1;
}

/** Goes on with what the last line left open; returns where this line starts again. */
function resume(line: string, carry: Carry, tokens: Token[]): number {
  if (carry.close === null) return 0;
  const end =
    carry.kind === 'string' ? stringEnd(line, 0, carry.close) : indexAfter(line, 0, carry.close);
  if (end < 0) {
    tokens.push({ kind: carry.kind, text: line });
    return line.length;
  }
  tokens.push({ kind: carry.kind, text: line.slice(0, end) });
  carry.close = null;
  return end;
}

function indexAfter(line: string, from: number, mark: string): number {
  const at = line.indexOf(mark, from);
  return at < 0 ? -1 : at + mark.length;
}

const NUMBER =
  /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)[A-Za-z%]*/;

function codeLine(line: string, language: Language, carry: Carry): Token[] {
  const tokens: Token[] = [];
  let at = resume(line, carry, tokens);
  if (at === 0 && language.config) at = configStart(line, tokens);

  while (at < line.length) {
    const char = line[at]!;
    const before = line[at - 1];

    if (/\s/.test(char)) {
      const end = line.slice(at).search(/\S/);
      const stop = end < 0 ? line.length : at + end;
      tokens.push({ kind: 'plain', text: line.slice(at, stop) });
      at = stop;
      continue;
    }

    const comment = language.line.find((mark) => line.startsWith(mark, at));
    if (comment && (!language.lineAfterSpace || before === undefined || /\s/.test(before))) {
      tokens.push({ kind: 'comment', text: line.slice(at) });
      break;
    }

    const block = language.block.find(([open]) => line.startsWith(open, at));
    if (block) {
      const end = indexAfter(line, at + block[0].length, block[1]);
      if (end < 0) {
        tokens.push({ kind: 'comment', text: line.slice(at) });
        Object.assign(carry, { close: block[1], kind: 'comment' });
        break;
      }
      tokens.push({ kind: 'comment', text: line.slice(at, end) });
      at = end;
      continue;
    }

    // The double quote as a character: '"'.
    if (char === '"' && before === "'" && line[at + 1] === "'") {
      tokens.push({ kind: 'string', text: char });
      at += 1;
      continue;
    }

    const quote = language.quotes.find((mark) => line.startsWith(mark, at));
    // An apostrophe inside a word (it's, don't) is not a string.
    const apostrophe =
      quote === "'" && isWordChar(before) && !STRING_PREFIX.test(line.slice(0, at));
    if (quote && !apostrophe) {
      const end = stringEnd(line, at + quote.length, quote);
      if (end < 0) {
        tokens.push({ kind: 'string', text: line.slice(at) });
        if (language.multiline.includes(quote))
          Object.assign(carry, { close: quote, kind: 'string' });
        break;
      }
      const isKey = language.keys && /^\s*:(?!:)/.test(line.slice(end));
      tokens.push({ kind: isKey ? 'attr' : 'string', text: line.slice(at, end) });
      at = end;
      continue;
    }

    if (
      /\d/.test(char) &&
      !isWordChar(before) &&
      !(language.dashes && before === '-' && isWordChar(line[at - 2]))
    ) {
      const text = NUMBER.exec(line.slice(at))?.[0] ?? char;
      tokens.push({ kind: 'number', text });
      at += text.length;
      continue;
    }

    // A colour of CSS: #fff, #1e1e1e.
    if (char === '#' && language.keys && language.dashes) {
      const hex = /^#[\da-fA-F]{3,8}\b/.exec(line.slice(at))?.[0];
      if (hex) {
        tokens.push({ kind: 'number', text: hex });
        at += hex.length;
        continue;
      }
    }

    const name = (language.dashes ? /^[A-Za-z_][\w-]*/ : /^[A-Za-z_$][\w$]*/).exec(
      line.slice(at),
    )?.[0];
    if (name) {
      tokens.push({ kind: nameKind(name, line, at, language), text: name });
      at += name.length;
      continue;
    }

    // An at-rule of CSS or a decorator: @media, @Component.
    if (char === '@' && /[A-Za-z]/.test(line[at + 1] ?? '')) {
      const text = /^@[\w-]+/.exec(line.slice(at))![0];
      tokens.push({ kind: 'keyword', text });
      at += text.length;
      continue;
    }

    tokens.push({ kind: 'punct', text: char });
    at += 1;
  }
  return tokens;
}

function nameKind(name: string, line: string, at: number, language: Language): TokenKind {
  const word = language.anyCase ? name.toLowerCase() : name;
  if (language.keywords.has(word)) return 'keyword';
  const after = line.slice(at + name.length);
  if (language.keys && /^\s*:(?!:)/.test(after)) return 'attr';
  if (/^!?\(/.test(after) && language.kind === 'code' && !language.config) return 'function';
  if (language.types && /^[A-Z]/.test(name) && /[a-z]/.test(name)) return 'type';
  return 'plain';
}

/** `[section]` and the key before `=` or `:` at the start of a line of TOML, YAML or INI. */
function configStart(line: string, tokens: Token[]): number {
  const section = /^(\s*)(\[\[?[^\]]*\]\]?)/.exec(line);
  if (section) {
    tokens.push({ kind: 'plain', text: section[1]! }, { kind: 'heading', text: section[2]! });
    return section[0].length;
  }
  // A colon only before a space or the end, so that an address is not a key.
  const key = /^(\s*(?:-\s+)?)([\w.\-"' ]*[\w"'])(\s*)(=|:(?=\s|$))/.exec(line);
  if (key) {
    tokens.push(
      { kind: 'plain', text: key[1]! },
      { kind: 'attr', text: key[2]! },
      { kind: 'plain', text: key[3]! },
      { kind: 'punct', text: key[4]! },
    );
    return key[0].length;
  }
  return 0;
}

function markupLine(line: string, language: Language, carry: Carry): Token[] {
  const tokens: Token[] = [];
  let at = resume(line, carry, tokens);
  while (at < line.length) {
    if (carry.inTag) {
      const rest = line.slice(at);
      const space = /^\s+/.exec(rest)?.[0];
      if (space) {
        tokens.push({ kind: 'plain', text: space });
        at += space.length;
        continue;
      }
      const close = /^\/?>/.exec(rest)?.[0];
      if (close) {
        tokens.push({ kind: 'punct', text: close });
        carry.inTag = false;
        at += close.length;
        continue;
      }
      const quote = rest[0] === '"' || rest[0] === "'" ? rest[0] : null;
      if (quote) {
        const end = line.indexOf(quote, at + 1);
        if (end < 0) {
          tokens.push({ kind: 'string', text: rest });
          Object.assign(carry, { close: quote, kind: 'string' });
          break;
        }
        tokens.push({ kind: 'string', text: line.slice(at, end + 1) });
        at = end + 1;
        continue;
      }
      const attr = /^[^\s=>/"']+/.exec(rest)?.[0];
      if (attr) {
        tokens.push({ kind: 'attr', text: attr });
        at += attr.length;
        continue;
      }
      tokens.push({ kind: 'punct', text: rest[0]! });
      at += 1;
      continue;
    }
    const [open, shut] = language.block[0] ?? ['<!--', '-->'];
    if (line.startsWith(open, at)) {
      const end = indexAfter(line, at + open.length, shut);
      if (end < 0) {
        tokens.push({ kind: 'comment', text: line.slice(at) });
        Object.assign(carry, { close: shut, kind: 'comment' });
        break;
      }
      tokens.push({ kind: 'comment', text: line.slice(at, end) });
      at = end;
      continue;
    }
    const tag = /^(<\/?|<[!?])([\w:.-]*)/.exec(line.slice(at));
    if (tag && (tag[2] || tag[1] !== '<')) {
      tokens.push({ kind: 'punct', text: tag[1]! }, { kind: 'tag', text: tag[2]! });
      carry.inTag = true;
      at += tag[0].length;
      continue;
    }
    const next = line.indexOf('<', at + 1);
    const stop = next < 0 ? line.length : next;
    tokens.push({ kind: 'plain', text: line.slice(at, stop) });
    at = stop;
  }
  return tokens;
}

function markdownLine(line: string, _language: Language, carry: Carry): Token[] {
  const fence = /^\s*(```|~~~)/.exec(line)?.[1];
  if (carry.close !== null) {
    if (fence === carry.close) carry.close = null;
    return [{ kind: fence === undefined ? 'string' : 'comment', text: line }];
  }
  if (fence) {
    Object.assign(carry, { close: fence, kind: 'string' });
    return [{ kind: 'comment', text: line }];
  }
  if (/^#{1,6}\s/.test(line)) return [{ kind: 'heading', text: line }];
  if (/^\s*>/.test(line)) return [{ kind: 'comment', text: line }];
  const tokens: Token[] = [];
  const item = /^(\s*)([-*+]|\d+[.)])(\s+)/.exec(line);
  let at = 0;
  if (item) {
    tokens.push(
      { kind: 'plain', text: item[1]! },
      { kind: 'punct', text: item[2]! },
      { kind: 'plain', text: item[3]! },
    );
    at = item[0].length;
  }
  // Code between backticks, and the address of a link: [text](address).
  const inline = /`[^`]+`|\]\([^)]*\)/g;
  inline.lastIndex = at;
  for (let match = inline.exec(line); match; match = inline.exec(line)) {
    tokens.push({ kind: 'plain', text: line.slice(at, match.index) });
    if (match[0].startsWith('`')) tokens.push({ kind: 'string', text: match[0] });
    else
      tokens.push(
        { kind: 'punct', text: '](' },
        { kind: 'attr', text: match[0].slice(2, -1) },
        { kind: 'punct', text: ')' },
      );
    at = match.index + match[0].length;
  }
  tokens.push({ kind: 'plain', text: line.slice(at) });
  return tokens;
}
