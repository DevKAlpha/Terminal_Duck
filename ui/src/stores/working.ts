import { tr } from '../i18n';
/**
 * The duck that swims while a command runs.
 *
 * A command that takes a while leaves the screen still, and a still screen
 * looks stuck. So the line under the terminal shows a small duck paddling
 * on moving water, a word for what it is doing and the time gone by, until
 * the shell shows its prompt again. Pure functions: the component only
 * draws and counts.
 */

/** A command that ends before this never shows the duck: it would only flash. */
export const WORKING_DELAY_MS = 1000;
/** Time between two frames of the duck. */
export const FRAME_MS = 140;

/**
 * Programs that talk with the user instead of working on their own: an
 * editor, a pager, an AI agent, a remote shell. While one of them runs, the
 * terminal is not waiting for anything, so the duck stays away.
 */
const INTERACTIVE = new Set([
  'aider',
  'btop',
  'claude',
  'codex',
  'copilot',
  'emacs',
  'gemini',
  'htop',
  'less',
  'man',
  'more',
  'mosh',
  'nano',
  'nvim',
  'opencode',
  'sftp',
  'ssh',
  'telnet',
  'top',
  'vi',
  'vim',
]);

/** Shells and language consoles: interactive when started without arguments. */
const CONSOLES = new Set([
  'bash',
  'cmd',
  'fish',
  'ghci',
  'irb',
  'mongosh',
  'mysql',
  'node',
  'powershell',
  'psql',
  'pwsh',
  'python',
  'python3',
  'redis-cli',
  'sh',
  'sqlite3',
  'wsl',
  'zsh',
]);

/**
 * The last simple command of a line, the one left at work: the line runs
 * its commands one after the other (`;`, `&&`, `||`), and the ones before
 * end first, such as `cd` in `cd api; claude`. Inside quotes those signs
 * are text: `claude "uno; dos"` is one command.
 */
export function lastCommand(line: string): string {
  const commands: string[] = [];
  let quote: string | null = null;
  let start = 0;
  for (let at = 0; at < line.length; at++) {
    const char = line[at]!;
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === ';' || ((char === '&' || char === '|') && line[at + 1] === char)) {
      commands.push(line.slice(start, at));
      if (char !== ';') at++;
      start = at + 1;
    }
  }
  commands.push(line.slice(start));
  return (
    commands
      .map((command) => command.trim())
      .filter(Boolean)
      .at(-1) ?? ''
  );
}

/**
 * The program `command` leaves at work (see `lastCommand`), by its plain
 * name: `C:\Tools\vim.exe` and `./vim` are `vim`, and `cd api; claude`
 * is `claude`. Empty for an empty command.
 */
export function programOf(command: string): string {
  return (lastCommand(command).split(/\s+/)[0] ?? '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.(exe|cmd|bat|ps1)$/i, '')
    .toLowerCase();
}

/** Whether the duck should swim while `command` runs. */
export function showsWorking(command: string): boolean {
  const words = lastCommand(command).split(/\s+/);
  const program = programOf(command);
  if (!program || INTERACTIVE.has(program)) return false;
  if (CONSOLES.has(program) && words.length === 1) return false;
  // `docker run -it`, `docker exec -it`: a shell inside a container.
  const flags = words.slice(1);
  const attached = flags.some(
    (flag) => /^-[a-z]*(it|ti)[a-z]*$/i.test(flag) || flag === '--interactive',
  );
  return !(program === 'docker' && attached);
}

/**
 * Package managers, and the words after them that install or update
 * something. Two words when the program needs both (`dotnet tool install`).
 */
const INSTALL_WORDS: Record<string, readonly string[]> = {
  winget: ['install', 'add', 'upgrade', 'update'],
  choco: ['install', 'upgrade'],
  scoop: ['install', 'update'],
  'apt-get': ['install', 'reinstall', 'upgrade', 'dist-upgrade', 'full-upgrade'],
  apt: ['install', 'reinstall', 'upgrade', 'full-upgrade'],
  dnf: ['install', 'in', 'reinstall', 'upgrade', 'update'],
  yum: ['install', 'reinstall', 'upgrade', 'update'],
  zypper: ['install', 'in', 'update', 'up', 'dist-upgrade', 'dup'],
  apk: ['add', 'upgrade'],
  brew: ['install', 'reinstall', 'upgrade'],
  snap: ['install', 'refresh'],
  flatpak: ['install', 'update'],
  npm: ['install', 'i', 'ci', 'add', 'update', 'up', 'upgrade'],
  pnpm: ['install', 'i', 'add', 'update', 'up', 'upgrade'],
  yarn: ['install', 'add', 'upgrade', 'up'],
  bun: ['install', 'i', 'add', 'update'],
  pip: ['install'],
  pip3: ['install'],
  pipx: ['install', 'reinstall', 'upgrade'],
  uv: ['add', 'sync', 'pip install', 'tool install'],
  poetry: ['install', 'add', 'update'],
  conda: ['install', 'update', 'create'],
  mamba: ['install', 'update', 'create'],
  cargo: ['install'],
  rustup: ['install', 'update', 'toolchain install', 'component add', 'target add'],
  go: ['install', 'get'],
  gem: ['install', 'update'],
  bundle: ['install', 'update'],
  composer: ['install', 'require', 'update'],
  dotnet: ['add package', 'tool install', 'tool update', 'workload install', 'workload update'],
};

/** Programs that install by a flag rather than a word: `wsl --install`, `pacman -S`. */
const INSTALL_FLAGS: Record<string, RegExp> = {
  wsl: /^--install$/,
  msiexec: /^\/(i|package)$/i,
  pacman: /^(-S[yu]*|--sync|-U)$/,
  yay: /^(-S[yu]*|--sync|-U)$/,
  paru: /^(-S[yu]*|--sync|-U)$/,
};

/** Programs that install whatever follows them, or with nothing after them. */
const INSTALLERS = new Set([
  'install-module',
  'install-package',
  'install-psresource',
  'install-script',
  'update-module',
]);
const INSTALL_ALONE = new Set(['yarn', 'bundle']);

/** An install script fetched from the network and handed to a shell. */
const INSTALL_SCRIPT =
  /\b(curl|wget|irm|iwr|invoke-restmethod|invoke-webrequest)\b[^|]*install[^|]*\|\s*(sudo\s+)?(sh|bash|zsh|iex|invoke-expression)\b/i;

/** Whether one simple command, without `&&` or `;`, installs something. */
function installs(command: string): boolean {
  const words = command.trim().split(/\s+/);
  while (words[0] === 'sudo' || words[0] === 'doas') words.shift();
  const program = programOf(words.join(' '));
  const rest = words.slice(1);
  if (INSTALLERS.has(program)) return true;
  const flag = INSTALL_FLAGS[program];
  if (flag) return rest.some((word) => flag.test(word));
  // `python -m pip install`, `py -3 -m pip install`.
  if (program === 'python' || program === 'python3' || program === 'py') {
    const at = rest.indexOf('-m');
    if (at < 0 || !/^pip3?$/.test(rest[at + 1] ?? '')) return false;
    return (
      rest
        .slice(at + 2)
        .find((word) => !word.startsWith('-'))
        ?.toLowerCase() === 'install'
    );
  }
  const known = INSTALL_WORDS[program];
  if (!known) return false;
  // The words of package managers, unlike their flags, are said in any case.
  const verbs = rest.filter((word) => !word.startsWith('-')).map((word) => word.toLowerCase());
  if (verbs.length === 0) return INSTALL_ALONE.has(program);
  return known.includes(verbs[0]!) || known.includes(verbs.slice(0, 2).join(' '));
}

/**
 * Whether `command` installs or updates something: a package manager at
 * work (`winget install`, `npm install`, `sudo apt-get install`,
 * `pacman -S`…) or an install script handed to a shell. The duck then works
 * as an engineer, with a hard hat and a wrench.
 */
export function installsSomething(command: string): boolean {
  if (INSTALL_SCRIPT.test(command)) return true;
  return command.split(/&&|\|\||;/).some(installs);
}

/**
 * What an AI agent shows at the bottom while it works: the key that stops
 * it. Codex, and Claude Code up to 2.1.346, say «esc to interrupt»
 * (newer Claude Code: see `CLAUDE_SPINNER`), Gemini CLI «esc to
 * cancel». At rest, or asking for permission, they say something else
 * (Claude Code then says «esc to cancel»: only its own words count). With
 * its detailed transcript open (ctrl+o), Claude Code hides that line and
 * says «working ·» before «Showing detailed transcript» instead.
 */
const BUSY: Record<string, RegExp> = {
  claude: /\besc to interrupt\b|\bworking · showing detailed transcript\b/i,
  codex: /\besc to interrupt\b/i,
  gemini: /\besc to cancel\b/i,
  opencode: /\besc (to )?interrupt\b/i,
  copilot: /\besc to (cancel|interrupt)\b/i,
};

/** How many of the last written rows hold the line that says the agent works. */
const BUSY_ROWS = 4;

/**
 * The line Claude Code shows over its prompt while it works: its spinner,
 * a word or two ending in «…», and then the time gone by
 * (`✻ Fiddle-faddling… (54m 15s · ↓ 93.6k tokens)`). Since 2.1.358 its
 * bottom line no longer says «esc to interrupt», so this line is what tells.
 * It can sit well above the bottom: a tip, its list of tasks and the
 * messages waiting their turn go under it. It starts its row, while the
 * conversation is indented; and once done it says «✻ Sautéed for 18s»,
 * without «…».
 */
const CLAUDE_SPINNER = /^[·✢✳✶✻✽*] [^\s…][^…]{0,40}…/u;
/** How many of the last written rows may hold Claude Code's spinner line. */
const SPINNER_ROWS = 24;

/**
 * Whether the AI agent `program` is at work, by the bottom of its screen
 * (`rows`, top to bottom). Only the last rows with text count: the same
 * words higher up are part of the conversation.
 */
export function agentBusy(program: string, rows: string[]): boolean {
  const busy = BUSY[program];
  if (!busy) return false;
  const written = rows.filter((row) => row.trim() !== '');
  if (written.slice(-BUSY_ROWS).some((row) => busy.test(row))) return true;
  return (
    program === 'claude' && written.slice(-SPINNER_ROWS).some((row) => CLAUDE_SPINNER.test(row))
  );
}

/**
 * What an AI agent shows, as one text to compare between two readings of
 * its screen (`rows`, top to bottom). Lines that are only blank at the end
 * do not count: the same screen with its cursor a line lower is the same.
 */
export function agentScreen(rows: string[]): string {
  return rows
    .map((row) => row.trimEnd())
    .join('\n')
    .trimEnd();
}

/**
 * Whether an AI agent's screen changed since the last reading (`before`,
 * from `agentScreen`; `null` on the first one). An agent whose screen keeps
 * changing is doing something, its spinner and its clock at least, even
 * when the bottom line does not say so: Claude Code's detailed view, or a
 * notice where «esc to interrupt» was. Its duck must not fall asleep then.
 * At rest, it may redraw its screen on its own, but the text stays the same.
 */
export function agentStirred(before: string | null, now: string): boolean {
  return before !== null && before !== now;
}

/**
 * The codes of a command the user stopped with Ctrl+C: 130 in bash and the
 * shells of Linux, 0xC000013A in Windows (a negative number in
 * PowerShell). Stopping a command is not a failure.
 */
const STOPPED = new Set([130, -1073741510, 3221225786]);

/**
 * Whether a command failed, by the code the shell said it ended with
 * (`OSC 133 ; D`, see `promptAssist`): any but 0, unless the user stopped
 * it. `null`, a shell that does not say (cmd), is no failure.
 */
export function commandFailed(status: number | null): boolean {
  return status !== null && status !== 0 && !STOPPED.has(status);
}

/**
 * What Claude Code shows when its work ends in an error, under the message:
 * «⎿  API Error: 529 {…}», «⎿  API Error (Request timed out.)…».
 */
const CLAUDE_ERROR = /^(?:\s*⎿|●)\s+API Error\b/;
/** A row that starts a message: Claude Code's «●», the user's «>» or «❯». */
const MESSAGE_START = /^[●>❯]/;
/** A line across, as Claude Code draws them around its prompt. */
const RULE_ROW = /^\s*─{10,}/;

/**
 * Whether the work of the AI agent `program` ended in an error, by its
 * screen once it rests (`rows`, top to bottom): its last message, above
 * its prompt, says so. Only Claude Code, whose words are known. An error
 * further up, followed by a message that went well, is over.
 */
export function agentFailed(program: string, rows: string[]): boolean {
  if (program !== 'claude') return false;
  const written = rows.filter((row) => row.trim() !== '').slice(-SPINNER_ROWS);
  // The prompt starts at the second line across from the bottom.
  let top = written.length;
  for (let rules = 0; rules < 2;) {
    top--;
    if (top < 0) return false;
    if (RULE_ROW.test(written[top]!)) rules++;
  }
  for (let at = top - 1; at >= 0; at--) {
    const row = written[at]!;
    if (CLAUDE_ERROR.test(row)) return true;
    if (MESSAGE_START.test(row)) return false;
  }
  return false;
}

/** What the duck is doing: one word per command, picked by when it started. */
export const VERBS_EN = [
  'Paddling',
  'Splashing',
  'Swimming',
  'Quacking',
  'Flapping',
  'Diving',
  'Floating',
  'Waddling',
];
export const VERBS = [
  'Remando',
  'Chapoteando',
  'Nadando',
  'Graznando',
  'Aleteando',
  'Buceando',
  'Flotando',
  'Contoneándose',
];

export function verbFor(since: number): string {
  const verbs = tr(VERBS, VERBS_EN);
  return verbs[Math.floor(since / 1000) % verbs.length]!;
}

/** What the engineer duck is doing while something installs. */
export const INSTALL_VERBS = ['Instalando', 'Atornillando', 'Apretando tuercas', 'Montando piezas'];
export const INSTALL_VERBS_EN = ['Installing', 'Screwing', 'Tightening nuts', 'Fitting parts'];

export function installVerbFor(since: number): string {
  const verbs = tr(INSTALL_VERBS, INSTALL_VERBS_EN);
  return verbs[Math.floor(since / 1000) % verbs.length]!;
}

/** Time gone by, the way people say it: `12 s`, `1 min 05 s`, `1 h 02 min`. */
export function elapsedLabel(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ${String(seconds % 60).padStart(2, '0')} s`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

/**
 * The duck, small enough for the line under the terminal: 8 rows of dots.
 * The marks are those of the banner duck (`stores/banner`), so it takes the
 * same colours.
 */
const SWIMMER = [
  '....WWW....',
  '....BBB....',
  '...WWWWW...',
  '....YYYY...',
  '....YKYYOO.',
  'Y..YYYYY...',
  'YYYYYYYYYY.',
  '.YYYDDYYY..',
];

/** Width of the picture, water included. */
export const WORKING_WIDTH = 15;
/** Height of the picture: the duck, one row it bobs down by, and the water. */
export const WORKING_HEIGHT = SWIMMER.length + 2;
/** The waves, repeated along the row and moved one dot per frame. */
const WAVE = 'AAAA..';
const CREST = '.A....';
/** Frames the duck stays up, then down: one bob. */
const BOB = 3;

/**
 * Frame `tick` of the swimming duck, as rows of marks. The water moves left
 * one dot each frame, so the duck seems to swim right, and the duck bobs
 * down into the water and up again.
 */
export function workingFrame(tick: number): string[] {
  const down = Math.floor(tick / BOB) % 2 === 1 ? 1 : 0;
  const rows = Array.from({ length: WORKING_HEIGHT }, () => '.'.repeat(WORKING_WIDTH).split(''));
  SWIMMER.forEach((line, y) => {
    [...line].forEach((mark, x) => {
      if (mark !== '.') rows[y + down]![x + 2] = mark;
    });
  });
  const wave = (pattern: string, row: number) => {
    for (let x = 0; x < WORKING_WIDTH; x++) {
      if (pattern[(x + tick) % pattern.length] === 'A') rows[row]![x] = 'A';
    }
  };
  // The crests go over the duck: that is what makes it look in the water.
  wave(CREST, WORKING_HEIGHT - 2);
  wave(WAVE, WORKING_HEIGHT - 1);
  return rows.map((row) => row.join(''));
}

/**
 * An agent that waits for the user's next message for this long falls
 * asleep: its duck sleeps in its tab. Shorter, it would doze off between
 * two messages.
 */
export const SLEEP_AFTER_MS = 60_000;
/**
 * A terminal at its prompt, with no agent, gets bored after this long with
 * nothing typed or shown: its duck yawns in its tab. Shorter, it would get
 * bored between two commands.
 */
export const BORED_AFTER_MS = 10_000;
/** The bored duck falls asleep after this long with nothing happening. */
export const SHELL_SLEEP_AFTER_MS = 5 * 60_000;

/** What the duck of a terminal at rest is at (see `restStage`). */
export type RestStage = 'awake' | 'bored' | 'asleep';

/**
 * What the duck of a terminal at rest is at, `idle` ms after the last
 * thing typed or shown, and in how many ms that changes (`null`: never).
 * A terminal at its prompt with no agent gets bored, then falls asleep; an
 * agent that waits for the user's message falls asleep, without getting
 * bored: it is waiting, not idle.
 */
export function restStage(idle: number, agent: boolean): { stage: RestStage; next: number | null } {
  if (agent) {
    return idle >= SLEEP_AFTER_MS
      ? { stage: 'asleep', next: null }
      : { stage: 'awake', next: SLEEP_AFTER_MS - idle };
  }
  if (idle >= SHELL_SLEEP_AFTER_MS) return { stage: 'asleep', next: null };
  if (idle >= BORED_AFTER_MS) return { stage: 'bored', next: SHELL_SLEEP_AFTER_MS - idle };
  return { stage: 'awake', next: BORED_AFTER_MS - idle };
}
/** Time between two frames of the sleeping duck: it breathes slowly. */
export const ASLEEP_MS = 1000;
/** Time between two frames of the duck that waits for an answer. */
export const ASKING_MS = 400;
/** Time between two frames of the duck that celebrates: a hop takes two. */
export const DONE_MS = 320;

/**
 * What the terminal sends on its own, not typed by the user: the window
 * gaining or losing focus, the mouse over a program that follows it, and
 * the replies to a program that asks where the cursor is or what the
 * terminal can do.
 */
// eslint-disable-next-line no-control-regex
const NOT_TYPED = /^(?:\x1b\[[IO]|\x1b\[<[\d;]+[Mm]|\x1b\[M[\s\S]{3}|\x1b\[\??[\d;]*[Rc])+$/;

/** Whether `data`, sent to the program, is something the user typed or pasted. */
export function typedByUser(data: string): boolean {
  return data !== '' && !NOT_TYPED.test(data);
}

/** The duck with its eye shut: a line instead of a dot. */
const SLEEPER = SWIMMER.map((line, y) => (y === 4 ? '....YDDYOO.' : line));
/** The duck looking up, its eye and beak one row higher. */
const LOOKER = SWIMMER.map((line, y) => (y === 3 ? '....YKYYOO.' : y === 4 ? '....YYYY...' : line));
/** Its wing, down along its side or up over its back, as dots to set. */
const WING_DOWN: [number, number][] = [
  [3, 6],
  [4, 6],
  [5, 6],
];
const WING_UP: [number, number][] = [
  [2, 4],
  [3, 4],
  [1, 5],
  [2, 5],
];
/**
 * A «z» and a «?», three dots wide. The «z» needs four rows: in three, its
 * stroke across is one dot and it reads as an «I».
 */
const Z = ['ZZZ', '..Z', '.Z.', 'ZZZ'];
const QUESTION = ['QQQ', '..Q', '.Q.', '...', '.Q.'];
/**
 * Where the «z» is, one place per frame: it rises up and away from the
 * duck, then it is gone for a frame.
 */
const Z_STEPS: ([number, number] | null)[] = [[11, 1], [12, 0], null];

/**
 * A still picture of the duck: sitting low on calm water, with nothing
 * moving around it. `wing` adds its wing (dots of the duck); `lift`
 * raises the duck that many rows, in a hop.
 */
function stillDuck(duck: string[], wing: [number, number][] = [], lift = 0): string[][] {
  const rows = Array.from({ length: WORKING_HEIGHT }, () => '.'.repeat(WORKING_WIDTH).split(''));
  duck.forEach((line, y) => {
    [...line].forEach((mark, x) => {
      if (mark !== '.') rows[y + 1 - lift]![x + 2] = mark;
    });
  });
  for (const [x, y] of wing) rows[y + 1 - lift]![x + 2] = 'D';
  rows[WORKING_HEIGHT - 1] = 'A'.repeat(WORKING_WIDTH).split('');
  return rows;
}

/** Draws `glyph` with its top left corner at `x`, `y`. */
function stamp(rows: string[][], glyph: string[], x: number, y: number) {
  glyph.forEach((line, dy) => {
    [...line].forEach((mark, dx) => {
      if (mark !== '.') rows[y + dy]![x + dx] = mark;
    });
  });
}

/**
 * Frame `tick` of the sleeping duck, the same size as the swimming one:
 * eye shut, still water, and a «z» that rises from its head, one step a
 * frame, and goes.
 */
export function asleepFrame(tick: number): string[] {
  const rows = stillDuck(SLEEPER);
  const step = Z_STEPS[tick % Z_STEPS.length];
  if (step) stamp(rows, Z, step[0], step[1]);
  return rows.map((row) => row.join(''));
}

/**
 * Frame `tick` of the duck that waits for an answer, the same size as the
 * swimming one: it looks up at a «?» and flaps its wing. The «?» goes off
 * one frame in four: it blinks.
 */
export function askingFrame(tick: number): string[] {
  const step = tick % 4;
  const rows = stillDuck(LOOKER, step % 2 === 0 ? WING_DOWN : WING_UP);
  if (step !== 3) stamp(rows, QUESTION, 12, 0);
  return rows.map((row) => row.join(''));
}

/** The duck that celebrates: its beak open in a quack. */
const CHEERER = SWIMMER.map((line, y) => (y === 5 ? 'Y..YYYYYP..' : line));
/**
 * Bits of light around it, in the yellow of the «:D» (`Q`, a pale heart
 * `X`), the cyan of the visor (`L`) and the red of the look (`R`).
 */
const TWINKLE = ['.Q.', 'QXQ', '.Q.'];
const GLINT = ['L'];
const SPECK = ['R'];
/**
 * One hop, four frames: on the water with its wing down and a splash at
 * each side, then up in the air with its wing raised, twice. The bits of
 * light come and go around its head, never on it. Each frame says whether
 * the duck is up, and where each bit goes (top left corner).
 */
const CHEER: { up: boolean; bits: [string[], number, number][] }[] = [
  {
    up: false,
    bits: [
      [TWINKLE, 12, 1],
      [GLINT, 1, 1],
    ],
  },
  {
    up: true,
    bits: [
      [GLINT, 13, 0],
      [TWINKLE, 0, 0],
      [SPECK, 13, 5],
    ],
  },
  {
    up: false,
    bits: [
      [SPECK, 13, 1],
      [GLINT, 2, 0],
      [GLINT, 14, 3],
    ],
  },
  {
    up: true,
    bits: [
      [TWINKLE, 12, 0],
      [SPECK, 1, 2],
    ],
  },
];

/**
 * Frame `tick` of the duck whose agent finished its work, the same size as
 * the swimming one: it hops on the spot with its beak open and its wing
 * flapping, and bits of light twinkle around it.
 */
export function doneFrame(tick: number): string[] {
  const { up, bits } = CHEER[tick % CHEER.length]!;
  const rows = stillDuck(CHEERER, up ? WING_UP : WING_DOWN, up ? 1 : 0);
  if (!up) {
    rows[WORKING_HEIGHT - 2]![1] = 'A';
    rows[WORKING_HEIGHT - 2]![WORKING_WIDTH - 2] = 'A';
  }
  for (const [glyph, x, y] of bits) stamp(rows, glyph, x, y);
  return rows.map((row) => row.join(''));
}

/** Time between two frames of the engineer duck: one blow of the wrench takes four. */
export const INSTALL_MS = 180;

/**
 * The duck while something installs: an engineer in a hard hat (`J`, its
 * peak `I`), the same duck as the one that swims.
 */
const ENGINEER = [
  '....JJJ....',
  '...JJJJJ...',
  '...IIIIIII.',
  '....YYYY...',
  '....YKYYOO.',
  'Y..YYYYY...',
  'YYYYYYYYYY.',
  '.YYYDDYYY..',
];
/**
 * Its wrench, steel (`M`, the handle darker `N`), held in front of its
 * chest: up, half way, and down on the bolt, where it strikes sparks (`X`).
 * Each comes with the place of its top left corner.
 */
const WRENCH_UP: [string[], number, number] = [['M.M', 'MMM', '.N.', '.N.', '.N.', 'N..'], 12, 2];
const WRENCH_HALF: [string[], number, number] = [['..M', '.MM', '.N.', 'N..'], 12, 4];
const WRENCH_DOWN: [string[], number, number] = [['NNM', '..M'], 12, 7];
const SPARKS: [string[], number, number] = [['X.X', '.X.', 'X.X'], 12, 4];
/** One blow: up, half way, down with sparks, half way back up. */
const BLOW = [[WRENCH_UP], [WRENCH_HALF], [WRENCH_DOWN, SPARKS], [WRENCH_HALF]];

/**
 * Frame `tick` of the engineer duck, the same size as the swimming one: in
 * its hard hat, on still water, it hammers away with its wrench.
 */
export function installingFrame(tick: number): string[] {
  const rows = stillDuck(ENGINEER);
  for (const [glyph, x, y] of BLOW[tick % BLOW.length]!) stamp(rows, glyph, x, y);
  return rows.map((row) => row.join(''));
}

/** Time between two frames of the duck under the storm: the rain falls a row each. */
export const FAILED_MS = 240;

/** The duck something failed for: its eye red (`R`). */
const STORMED = SWIMMER.map((line, y) => (y === 4 ? '....YRYYOO.' : line));
/** The storm cloud over it, grey (`N`), and lit up by the lightning (`M`). */
const CLOUD = ['.NNN.', 'NNNNN'];
/**
 * Where the cloud goes: over its beak, clear of its hat. Right over the
 * hat, with no room between them, it reads as part of the hat.
 */
const CLOUD_X = 10;
/** The lightning, in the yellow of the «:D» (`Q`), and where it strikes. */
const BOLT: [string[], number, number] = [['.Q', 'Q.', '.Q'], 12, 2];
/** The columns the rain falls in, from under the cloud, and the rows it falls through. */
const RAIN_COLUMNS = [10, 12, 14];
const RAIN_TOP = 2;
const RAIN_ROWS = 4;
/** One flash of lightning every so many frames. */
const FLASH_EVERY = 7;

/**
 * Frame `tick` of the duck whose command or agent's work ended in an
 * error, the same size as the swimming one: wet, its eye red, it sits low
 * in the water, and a storm cloud rains on its face. The rain falls a row
 * each frame, each column a row after the one before, and it does not fall
 * through the duck. Now and then the lightning strikes and lights the cloud
 * up.
 */
export function failedFrame(tick: number): string[] {
  // Down one row: the water hides its bottom, and the cloud fits above it.
  const rows = stillDuck(STORMED, [], -1);
  const flash = tick % FLASH_EVERY === FLASH_EVERY - 1;
  stamp(rows, flash ? CLOUD.map((line) => line.replaceAll('N', 'M')) : CLOUD, CLOUD_X, 0);
  RAIN_COLUMNS.forEach((x, i) => {
    const y = RAIN_TOP + ((tick + i) % RAIN_ROWS);
    if (rows[y]![x] === '.') rows[y]![x] = 'A';
  });
  if (flash) stamp(rows, ...BOLT);
  return rows.map((row) => row.join(''));
}

/**
 * Whether the system asks for less movement. The duck then swims at a third
 * of its speed: it still has to show that something is going on, which is
 * the whole point of it. The small ducks of the tabs go slower too (see
 * `DuckMark`).
 */
export function prefersSlow(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Time between two frames of the messenger duck: a flap of its wing takes two. */
export const MESSENGER_MS = 110;

/**
 * The letter the messenger duck carries in its beak: white (`G`), its flap
 * drawn in grey (`N`).
 */
const LETTER = ['GGGG', 'GNNG', 'GGGG'];

/**
 * Frame `tick` of the messenger duck, the same size as the swimming one:
 * the duck that takes a message from one terminal to another (see
 * `TeamFlight`). It flies with a letter in its beak, flapping its wing, and
 * bobs up and down; a trail of air goes behind it.
 */
export function messengerFrame(tick: number): string[] {
  const up = tick % 2 === 0;
  const rows = Array.from({ length: WORKING_HEIGHT }, () => '.'.repeat(WORKING_WIDTH).split(''));
  const lift = up ? 0 : 1;
  SWIMMER.forEach((line, y) => {
    [...line].forEach((mark, x) => {
      if (mark !== '.') rows[y + lift]![x] = mark;
    });
  });
  for (const [x, y] of up ? WING_UP : WING_DOWN) rows[y + lift]![x] = 'D';
  stamp(rows, LETTER, 10, 3 + lift);
  // The air it leaves behind, under its tail.
  const trail = WORKING_HEIGHT - 2;
  for (let x = 0; x < 3; x++) if ((x + tick) % 3 !== 0) rows[trail]![x + 1] = 'A';
  return rows.map((row) => row.join(''));
}

/** Time between two frames of the duck that looks for the connection. */
export const OFFLINE_MS = 300;

/** The duck looking back over its tail: its beak and its eye turned the other way. */
const BACK_LOOKER = SWIMMER.map((line, y) => (y === 4 ? '..OOYYKY...' : line));
/**
 * The bars of the signal at the top right, from the short to the tall, lit
 * (cyan `L`) or out (grey `N`): the first column, how many, and the row
 * they stand on.
 */
const BAR_X = 11;
const BARS = 4;
const BAR_BOTTOM = 3;
/**
 * What each frame shows: where the duck looks and how many bars are lit.
 * They light up one by one, never all four, and go out: no connection. The
 * duck looks back, up, and ahead again, for it.
 */
const SEARCH: { duck: string[]; lit: number }[] = [
  { duck: SWIMMER, lit: 1 },
  { duck: SWIMMER, lit: 2 },
  { duck: SWIMMER, lit: 3 },
  { duck: SWIMMER, lit: 0 },
  { duck: BACK_LOOKER, lit: 0 },
  { duck: BACK_LOOKER, lit: 0 },
  { duck: LOOKER, lit: 0 },
  { duck: SWIMMER, lit: 0 },
];

/**
 * Frame `tick` of the duck with no internet, the same size as the swimming
 * one: on still water, it looks around for the connection while the bars
 * of the signal over its beak try to fill up, and go out.
 */
export function offlineFrame(tick: number): string[] {
  const { duck, lit } = SEARCH[tick % SEARCH.length]!;
  const rows = stillDuck(duck);
  for (let bar = 0; bar < BARS; bar++) {
    for (let y = BAR_BOTTOM - bar; y <= BAR_BOTTOM; y++) {
      rows[y]![BAR_X + bar] = bar < lit ? 'L' : 'N';
    }
  }
  return rows.map((row) => row.join(''));
}

/** Time between two frames of the bored duck: it does everything slowly. */
export const BORED_MS = 450;

/** The bored duck: its lid half down over its eye (`D`). */
const DROOPY = SWIMMER.map((line, y) => (y === 3 ? '....YDYY...' : line));
/** The duck that yawns: its eye shut and its beak wide open. */
const YAWNER = SWIMMER.map((line, y) => (y === 4 ? '....YDDYOO.' : y === 5 ? 'Y..YYYYYP..' : line));
/** The dots of a «...» over its beak, in the grey of the «z» (`Z`). */
const ELLIPSIS: [number, number][] = [
  [10, 2],
  [12, 2],
  [14, 2],
];
/**
 * What each frame shows: the duck, and how many dots of the «...» are up.
 * The dots come one by one and stay a while, then it yawns, and blinks.
 */
const SIGH: { duck: string[]; dots: number }[] = [
  { duck: DROOPY, dots: 0 },
  { duck: DROOPY, dots: 1 },
  { duck: DROOPY, dots: 2 },
  { duck: DROOPY, dots: 3 },
  { duck: DROOPY, dots: 3 },
  { duck: DROOPY, dots: 0 },
  { duck: YAWNER, dots: 0 },
  { duck: YAWNER, dots: 0 },
  { duck: DROOPY, dots: 0 },
  { duck: SLEEPER, dots: 0 },
  { duck: DROOPY, dots: 0 },
  { duck: DROOPY, dots: 0 },
];

/**
 * Frame `tick` of the bored duck, the same size as the swimming one: its
 * terminal waits at its prompt, with no agent and nothing to do. On still
 * water, its lid half down, it lets out a «...», yawns and blinks.
 */
export function boredFrame(tick: number): string[] {
  const { duck, dots } = SIGH[tick % SIGH.length]!;
  const rows = stillDuck(duck);
  for (const [x, y] of ELLIPSIS.slice(0, dots)) rows[y]![x] = 'Z';
  return rows.map((row) => row.join(''));
}
