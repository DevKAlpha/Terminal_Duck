/**
 * The banner of the app: pictures made of square dots, like the block
 * characters of a terminal.
 *
 * The dots are drawn as shapes, not as characters of a font. That is what
 * terminals do with block characters too: a font leaves hairlines between
 * its blocks, different in every font and at every screen scale, and a
 * picture made of them looks cut into pieces. Pure functions: the component
 * only colours what comes out of here.
 */

/** Letters of the name, 6 dots wide and 8 tall, with thick strokes. */
const LETTERS: Record<string, string[]> = {
  T: ['######', '######', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..'],
  E: ['######', '######', '##....', '#####.', '#####.', '##....', '######', '######'],
  R: ['#####.', '######', '##..##', '#####.', '####..', '##.##.', '##..##', '##..##'],
  M: ['#....#', '##..##', '######', '######', '##..##', '##..##', '##..##', '##..##'],
  I: ['######', '######', '..##..', '..##..', '..##..', '..##..', '######', '######'],
  N: ['##..##', '###.##', '###.##', '######', '##.###', '##.###', '##..##', '##..##'],
  A: ['.####.', '######', '##..##', '##..##', '######', '######', '##..##', '##..##'],
  L: ['##....', '##....', '##....', '##....', '##....', '##....', '######', '######'],
  D: ['#####.', '######', '##..##', '##..##', '##..##', '##..##', '######', '#####.'],
  U: ['##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '######', '.####.'],
  C: ['.#####', '######', '##....', '##....', '##....', '##....', '######', '.#####'],
  K: ['##..##', '##.##.', '####..', '###...', '###...', '####..', '##.##.', '##..##'],
  _: ['......', '......', '......', '......', '......', '......', '######', '######'],
};

/**
 * The hats the duck can wear, 6 rows of the same width as its body. `W`
 * hat, `S` its shaded side, `B` its band, `G` a ghost, `K` its eyes.
 */
const HATS = {
  /** A plain top hat. */
  top: [
    '........WWWWWWW.......',
    '.......WWWWWWWWS......',
    '.......WWWWWWWWS......',
    '.......WWWWWWWWS......',
    '.......BBBBBBBBB......',
    '.....WWWWWWWWWWWWS....',
  ],
  /** A battered top hat with a ghost peeking out of it: the Original look's. */
  gibus: [
    // The base sits where the plain hat's does, centred on the head. The
    // upper part of the crown folds forward (towards the beak) like a lid,
    // and the ghost looks out from under it.
    '.........SWWWWWWWW....',
    '........SWWWWGGGGGW...',
    '.......SWWWWGKGKG.....',
    '.......SWWWWWWWWS.....',
    '.......BBBBBBBBB......',
    '.....WWWWWWWWWWWWS....',
  ],
};

export type HatStyle = keyof typeof HATS;

/** The hat of a look: the console preset (the Original look) wears the battered one. */
export function hatOf(preset: string): HatStyle {
  return preset === 'console' ? 'gibus' : 'top';
}

/**
 * The duck under its hat: a rubber duck that looks right. `Y` body, `H`
 * shine, `D` shade, `O` beak, `P` its lower half, `K` eye, `E` the glint in
 * it; the marks of the hat are those of `HATS`.
 */
export function duckGrid(hat: HatStyle): string[] {
  return [...HATS[hat], ...DUCK_BODY];
}

const DUCK_BODY = [
  '........YYYYYYY.......',
  '.......YHHYYYYYY......',
  '.......YHYYYKEYYOOOO..',
  '.......YYYYYKKYYOOOOO.',
  '.......YYYYYYYYYPPPP..',
  '..Y.....YYYYYYYY......',
  '..YY...YYYYYYYYYY.....',
  '..YYYYYYYYYYYYYYYY....',
  '..YYYHHYYYYYYYYYYYY...',
  '..YYYYDDDDDDYYYYYYY...',
  '...YYYYDDDDDYYYYYYY...',
  '...YYYYYYYYYYYYYYYD...',
  '....YYYYYYYYYYYYDD....',
  '.....DDDDDDDDDDD......',
];

/** The duck under a plain top hat. */
export const DUCK = duckGrid('top');

/** The colours of a look the duck is drawn with (see `[theme]` in the configuration). */
export interface DuckLook {
  /** The preset the look starts from: it decides the shape of the hat (see `hatOf`). */
  preset: string;
  /** The 16 numbered colours of the look. */
  ansi: string[];
  /** The top hat, and the band around it. */
  hat: string;
  hat_band: string;
}

/**
 * The CSS colour of each mark of the duck, taken from the look in use: its
 * hat and band, and its 16 numbered colours for the rest. The shaded side
 * of the hat is the hat a little darker. `A` is the water the small duck
 * swims in (`stores/working`), `Z` the «z» of the sleeping duck, in the
 * colour of the text, and `Q` the «?» of the duck that waits for an
 * answer, in the yellow of the number that counts requests; the duck that
 * celebrates an agent that finished opens its beak (`P`) and twinkles in
 * that yellow, with a pale heart (`X`), cyan (`L`) and red (`R`). The robot duck
 * of the autopilot (`ROBOT_DUCK`) is steel (`M`, darker `N`), with a
 * light at the tip of its antenna (`R`, the red of the look) and a visor
 * that glows (`L`). The engineer duck that works while something installs
 * wears a safety-orange hard hat (`J`, its peak `I` darker) and strikes
 * sparks (`X`) with a wrench of the same steel.
 */
export function duckColours(look: DuckLook): Record<string, string> {
  const { ansi } = look;
  const yellow = ansi[11] ?? '#ffd866';
  const amber = ansi[3] ?? '#f2c744';
  const red = ansi[1] ?? '#ff5f56';
  const cyan = ansi[6] ?? '#33c9dc';
  return {
    W: look.hat,
    S: `color-mix(in srgb, ${look.hat} 72%, #000000)`,
    B: look.hat_band,
    Y: yellow,
    H: `color-mix(in srgb, ${yellow} 45%, #ffffff)`,
    D: `color-mix(in srgb, ${amber} 78%, #6b3d00)`,
    O: `color-mix(in srgb, ${amber} 45%, ${red})`,
    P: `color-mix(in srgb, ${amber} 25%, ${red})`,
    K: '#16161a',
    G: '#f4f4f4',
    E: '#ffffff',
    A: `color-mix(in srgb, ${cyan} 75%, var(--term-bg))`,
    Z: 'color-mix(in srgb, var(--term-fg) 70%, var(--term-bg))',
    Q: '#facc15',
    M: '#b4bcc6',
    N: '#6c7682',
    L: '#5ce1ff',
    R: red,
    J: '#ff9f1c',
    I: '#c96f00',
    X: '#fff3a3',
  };
}

/**
 * The duck of the autopilot, a robot: an antenna with a light where the
 * hat goes, a visor for an eye, a steel body with a plate for a wing. The
 * same shape as the small duck that swims (`stores/working`), facing the
 * same way, so they read as one family.
 */
export const ROBOT_DUCK = [
  '......R....',
  '......N....',
  '....MMMM...',
  '....MLLMOO.',
  '....MMMM...',
  'M..MMMMM...',
  'MMMMMMMMMM.',
  '.MMMNNMMM..',
];

/** The dots of `text` in one row, one empty column between letters. */
export function textDots(text: string): string[] {
  const letters = [...text].map((letter) => LETTERS[letter]);
  if (letters.some((letter) => !letter)) throw new Error(`no letter for: ${text}`);
  return Array.from({ length: 8 }, (_, row) => letters.map((letter) => letter![row]).join('.'));
}

/**
 * The outline, as an SVG path, of the dots of `grid` marked with `mark`.
 * One unit is one dot. Dots that touch in a row become one rectangle, so no
 * line can show between them.
 */
export function dotsPath(grid: string[], mark: string): string {
  let path = '';
  grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (row[x] !== mark) {
        x++;
        continue;
      }
      const start = x;
      while (row[x] === mark) x++;
      path += `M${start} ${y}h${x - start}v1h${start - x}z`;
    }
  });
  return path;
}

/** The marks used in `grid`, without the empty dot. */
export function marksOf(grid: string[]): string[] {
  return [...new Set(grid.join(''))].filter((mark) => mark !== '.');
}
