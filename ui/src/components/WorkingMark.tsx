import { useSyncExternalStore } from 'react';
import { dotsPath, duckColours, marksOf, type DuckLook } from '../stores/banner';
import {
  elapsedLabel,
  FRAME_MS,
  prefersSlow,
  WORKING_DELAY_MS,
  WORKING_HEIGHT,
  WORKING_WIDTH,
  workingFrame,
} from '../stores/working';

/**
 * One clock for every small duck on screen: all of them paddle in step, and
 * it ticks only while at least one is drawn.
 */
let now = Date.now();
let timer = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    now = Date.now();
    timer = window.setInterval(() => {
      now = Date.now();
      for (const notify of listeners) notify();
    }, FRAME_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.clearInterval(timer);
  };
}

const clock = () => now;

/** Height of the duck, in the letter around it: it grows with the text. */
const HEIGHT_EM = 1.25;

interface WorkingMarkProps {
  /** When the work began, as `Date.now()`. */
  since: number;
  /** The colours of the look in use. */
  look: DuckLook;
}

/**
 * The swimming duck, small enough for a tab or a row of the sidebar: the
 * terminal it is next to is at work. Nothing shows during the first
 * second, like the duck under the terminal.
 */
export function WorkingMark({ since, look }: WorkingMarkProps) {
  const time = useSyncExternalStore(subscribe, clock);
  const elapsed = time - since;
  if (elapsed < WORKING_DELAY_MS) return null;
  const frame = workingFrame(Math.floor(elapsed / (prefersSlow() ? FRAME_MS * 3 : FRAME_MS)));
  const colours = duckColours(look);
  const label = `Trabajando desde hace ${elapsedLabel(elapsed)}`;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${WORKING_WIDTH} ${WORKING_HEIGHT}`}
      shapeRendering="crispEdges"
      style={{
        height: `${HEIGHT_EM}em`,
        width: `${(HEIGHT_EM * WORKING_WIDTH) / WORKING_HEIGHT}em`,
      }}
      className="shrink-0"
    >
      <title>{label}</title>
      {marksOf(frame).map((mark) => (
        <path key={mark} d={dotsPath(frame, mark)} style={{ fill: colours[mark] }} />
      ))}
    </svg>
  );
}
