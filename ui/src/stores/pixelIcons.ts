/**
 * The icons of the app, drawn dot by dot like the duck and the letter of
 * the terminal, so that they read as one family: each is a square of
 * `ICON_DOTS` by `ICON_DOTS` dots, `#` for a dot of the colour of the text
 * around it and `.` for none (see `PixelIcon`).
 */

/** Side of every icon, in dots: odd, so that a «+» or a «×» has a middle. */
export const ICON_DOTS = 9;

/** The rows turned into columns: a picture pointing down points right. */
export function transpose(rows: string[]): string[] {
  return [...rows[0]!].map((_, x) => rows.map((row) => row[x]).join(''));
}

/** The rows the other way round, left for right: an arrow back points forward. */
export function mirror(rows: string[]): string[] {
  return rows.map((row) => [...row].reverse().join(''));
}

/** An arrowhead pointing down, two dots thick: what folds and unfolds. */
const DOWN = [
  '.........',
  '.........',
  '.#.....#.',
  '.##...##.',
  '..##.##..',
  '...###...',
  '....#....',
  '.........',
  '.........',
];

/** An arrow pointing back. */
const BACK = [
  '.........',
  '.........',
  '...#.....',
  '..#......',
  '.#######.',
  '..#......',
  '...#.....',
  '.........',
  '.........',
];

/** A folder, empty. */
const FOLDER = [
  '.........',
  '###......',
  '#..######',
  '#.......#',
  '#.......#',
  '#.......#',
  '#.......#',
  '#########',
  '.........',
];

export const PIXEL_ICONS = {
  /** A window with a prompt: one terminal. */
  terminal: [
    '.........',
    '#########',
    '#.......#',
    '#.#.....#',
    '#..#....#',
    '#.#..##.#',
    '#.......#',
    '#########',
    '.........',
  ],
  /** Four tiles, one of them filled: the terminals that belong to no project. */
  general: [
    '####.####',
    '#..#.#..#',
    '#..#.#..#',
    '####.####',
    '.........',
    '####.####',
    '#..#.####',
    '#..#.####',
    '####.####',
  ],
  /** A folder with a prompt inside: a project. */
  project: [
    '.........',
    '###......',
    '#..######',
    '#.......#',
    '#.#.....#',
    '#..#....#',
    '#.#.....#',
    '#########',
    '.........',
  ],
  /** Two terminals, one behind the other: a set of terminals. */
  set: [
    '..#######',
    '..#.....#',
    '#######.#',
    '#.....#.#',
    '#.#...#.#',
    '#..#..###',
    '#.#...#..',
    '#.....#..',
    '#######..',
  ],
  /** The set, with a «+» in the terminal in front: a new set. */
  newSet: [
    '..#######',
    '..#.....#',
    '#######.#',
    '#.....#.#',
    '#..#..#.#',
    '#.###.###',
    '#..#..#..',
    '#.....#..',
    '#######..',
  ],
  /** A circle half dark and half light: the ready-made looks. */
  templates: [
    '..#####..',
    '.#..####.',
    '#...#####',
    '#...#####',
    '#...#####',
    '#...#####',
    '#...#####',
    '.#..####.',
    '..#####..',
  ],
  /** Three sliders: the configuration file. */
  customise: [
    '.##......',
    '#########',
    '.##......',
    '.....##..',
    '#########',
    '.....##..',
    '...##....',
    '#########',
    '...##....',
  ],
  /** A house: the folder where terminals start. */
  start: [
    '....#....',
    '...#.#...',
    '..#...#..',
    '.#.....#.',
    '#########',
    '.#.....#.',
    '.#.###.#.',
    '.#.#.#.#.',
    '.#######.',
  ],
  /** A keyboard: keyboard shortcuts. */
  shortcuts: [
    '.........',
    '#########',
    '#.......#',
    '#.#.#.#.#',
    '#.......#',
    '#.#####.#',
    '#.......#',
    '#########',
    '.........',
  ],
  /** Two speech bubbles, one over the other: the language of the app. */
  language: [
    '.........',
    '#####....',
    '#...#....',
    '#...#####',
    '#####...#',
    '.#..#...#',
    '....#...#',
    '....#####',
    '.......#.',
  ],
  /** A cog: the options of the app. */
  settings: [
    '...###...',
    '.#.###.#.',
    '.#######.',
    '####.####',
    '###...###',
    '####.####',
    '.#######.',
    '.#.###.#.',
    '...###...',
  ],
  /** A piece of a puzzle: what is added to the agents. */
  extensions: [
    '..###....',
    '..#.#....',
    '###.###..',
    '#.....#..',
    '#.....###',
    '#.......#',
    '#.....###',
    '#.....#..',
    '#######..',
  ],
  /** A pencil: change a name. */
  rename: [
    '.......#.',
    '......###',
    '.....###.',
    '....###..',
    '...###...',
    '..###....',
    '.###.....',
    '.##......',
    '#........',
  ],
  plus: [
    '.........',
    '....#....',
    '....#....',
    '....#....',
    '.#######.',
    '....#....',
    '....#....',
    '....#....',
    '.........',
  ],
  close: [
    '.........',
    '.#.....#.',
    '..#...#..',
    '...#.#...',
    '....#....',
    '...#.#...',
    '..#...#..',
    '.#.....#.',
    '.........',
  ],
  down: DOWN,
  up: [...DOWN].reverse(),
  right: transpose(DOWN),
  /** A «?» in a circle: the help. */
  help: [
    '..#####..',
    '.#.....#.',
    '#..###..#',
    '#.#...#.#',
    '#....#..#',
    '#...#...#',
    '#.......#',
    '.#..#..#.',
    '..#####..',
  ],
  /** A window with its left part filled: the sidebar. */
  sidebar: [
    '.........',
    '#########',
    '####....#',
    '####....#',
    '####....#',
    '####....#',
    '####....#',
    '#########',
    '.........',
  ],
  /** A window with its right part filled: the side panel. */
  sidePanel: [
    '.........',
    '#########',
    '#....####',
    '#....####',
    '#....####',
    '#....####',
    '#....####',
    '#########',
    '.........',
  ],
  folder: FOLDER,
  /** A folder with its front open: open it in the file manager. */
  openFolder: [
    '.........',
    '###......',
    '#..#####.',
    '#......#.',
    '#..######',
    '#.#.....#',
    '##.....#.',
    '#######..',
    '.........',
  ],
  /** Two commits on a line and a third on a branch that joins it: Git. */
  branch: [
    '###..###.',
    '#.#..#.#.',
    '###..###.',
    '.#....#..',
    '.#...#...',
    '.#..#....',
    '####.....',
    '#.#......',
    '###......',
  ],
  /** A cinema: the screen, and the heads of the audience in front of it. */
  cinema: [
    '.#######.',
    '#.......#',
    '#.......#',
    '#.......#',
    '.#######.',
    '.........',
    '.........',
    '##.###.##',
    '##.###.##',
  ],
  /** An arrow down into a tray: a new version to put in. */
  download: [
    '....#....',
    '....#....',
    '....#....',
    '.#..#..#.',
    '..#.#.#..',
    '...###...',
    '....#....',
    '#.......#',
    '#########',
  ],
  /** A paper plane: the autopilot. */
  pilot: [
    '##.......',
    '#.##.....',
    '#...##...',
    '#.....##.',
    '#####...#',
    '#.....##.',
    '#...##...',
    '#.##.....',
    '##.......',
  ],
  back: BACK,
  forward: mirror(BACK),
  /** An arrow going round: load the page again. */
  reload: [
    '..####...',
    '.#....#..',
    '#....###.',
    '#.....#..',
    '#........',
    '#.......#',
    '.#.....#.',
    '..#####..',
    '.........',
  ],
} satisfies Record<string, string[]>;

export type PixelIconName = keyof typeof PIXEL_ICONS;

/**
 * Side of an icon, in units of the font size: a little smaller than the
 * letter. With the text of the app (13 to 17 pixels) it is two pixels of
 * the screen a dot at 150 %, the scale that rounds up the most, and never
 * three.
 */
export const ICON_SIZE = 0.85;

/**
 * The side of an icon of `size` em, for CSS: as near as can be, but with
 * each dot a whole number of pixels of the screen, two at least, so that
 * every dot is as big as the others. `--dpr` is the pixels of the screen in
 * a pixel of the page (see `followPixelRatio`).
 */
export function crispSide(size: number): string {
  const dots = ICON_DOTS;
  return `calc(max(${2 * dots}px, round(nearest, ${size}em * var(--dpr, 1), ${dots}px)) / var(--dpr, 1))`;
}

/**
 * Keeps `--dpr` on the page: the pixels of the screen in a pixel of the
 * page, which change with the scale of the screen the window is on.
 */
export function followPixelRatio(): void {
  const ratio = window.devicePixelRatio || 1;
  document.documentElement.style.setProperty('--dpr', String(ratio));
  window
    .matchMedia(`(resolution: ${ratio}dppx)`)
    .addEventListener('change', followPixelRatio, { once: true });
}

/**
 * The pointer of an agent that browses in the background, over its page:
 * the arrow of a mouse, in the agent's colour (`C`) with a white edge
 * (`W`), its tip at the top left.
 */
export const POINTER = [
  'W..........',
  'WW.........',
  'WCW........',
  'WCCW.......',
  'WCCCW......',
  'WCCCCW.....',
  'WCCCCCW....',
  'WCCCCCCW...',
  'WCCCCCCCW..',
  'WCCCCCCCCW.',
  'WCCCCCWWWWW',
  'WCCWCCW....',
  'WCW.WCCW...',
  'WW..WCCW...',
  'W....WCCW..',
  '.....WCCW..',
  '......WW...',
];
