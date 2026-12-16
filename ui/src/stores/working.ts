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
 * The program `command` starts, by its plain name: `C:\Tools\vim.exe` and
 * `./vim` are `vim`. Empty for an empty command.
 */
export function programOf(command: string): string {
  return (command.trim().split(/\s+/)[0] ?? '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.(exe|cmd|bat|ps1)$/i, '')
    .toLowerCase();
}

/** Whether the duck should swim while `command` runs. */
export function showsWorking(command: string): boolean {
  const words = command.trim().split(/\s+/);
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
 * What an AI agent shows at the bottom while it works: the key that stops
 * it. Claude Code and Codex say «esc to interrupt», Gemini CLI «esc to
 * cancel». At rest, or asking for permission, they say something else
 * (Claude Code then says «esc to cancel»: only its own words count).
 */
const BUSY: Record<string, RegExp> = {
  claude: /\besc to interrupt\b/i,
  codex: /\besc to interrupt\b/i,
  gemini: /\besc to cancel\b/i,
  opencode: /\besc (to )?interrupt\b/i,
  copilot: /\besc to (cancel|interrupt)\b/i,
};

/** How many of the last written rows hold the line that says the agent works. */
const BUSY_ROWS = 4;

/**
 * Whether the AI agent `program` is at work, by the bottom of its screen
 * (`rows`, top to bottom). Only the last rows with text count: the same
 * words higher up are part of the conversation.
 */
export function agentBusy(program: string, rows: string[]): boolean {
  const busy = BUSY[program];
  if (!busy) return false;
  const written = rows.filter((row) => row.trim() !== '');
  return written.slice(-BUSY_ROWS).some((row) => busy.test(row));
}

/** What the duck is doing: one word per command, picked by when it started. */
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
  return VERBS[Math.floor(since / 1000) % VERBS.length]!;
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
 * A terminal with nothing to do for this long falls asleep: its duck
 * sleeps in its tab. Shorter, it would doze off between two commands.
 */
export const SLEEP_AFTER_MS = 60_000;
/** Time between two frames of the sleeping duck: it breathes slowly. */
export const ASLEEP_MS = 1000;
/** Time between two frames of the duck that waits for an answer. */
export const ASKING_MS = 400;

/**
 * The question of an AI agent with answers to pick from, the one that
 * stops it until the user picks one. Claude Code's ends «enter to select ·
 * esc to cancel»; its own menus («/model», «/resume») say something else.
 */
const QUESTION_FOOTER: Record<string, RegExp> = {
  claude: /\benter to select\b.*\besc to cancel\b/i,
};

/**
 * Whether the AI agent `program` shows a question with answers to pick
 * from at the bottom of its screen (`rows`, top to bottom). Its requests
 * for permission are read elsewhere (`stores/permissions`).
 */
export function agentQuestion(program: string, rows: string[]): boolean {
  const footer = QUESTION_FOOTER[program];
  if (!footer) return false;
  const written = rows.filter((row) => row.trim() !== '');
  return written.slice(-BUSY_ROWS).some((row) => footer.test(row));
}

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
 * moving around it. `wing` adds its wing (dots of the duck).
 */
function stillDuck(duck: string[], wing: [number, number][] = []): string[][] {
  const rows = Array.from({ length: WORKING_HEIGHT }, () => '.'.repeat(WORKING_WIDTH).split(''));
  duck.forEach((line, y) => {
    [...line].forEach((mark, x) => {
      if (mark !== '.') rows[y + 1]![x + 2] = mark;
    });
  });
  for (const [x, y] of wing) rows[y + 1]![x + 2] = 'D';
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
