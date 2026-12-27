import { useEffect, useState } from 'react';
import { dotsPath, duckColours, marksOf, type DuckLook } from '../stores/banner';
import {
  elapsedLabel,
  FRAME_MS,
  INSTALL_MS,
  installingFrame,
  installVerbFor,
  verbFor,
  WORKING_DELAY_MS,
  WORKING_HEIGHT,
  WORKING_WIDTH,
  prefersSlow,
  workingFrame,
} from '../stores/working';
import { tr } from '../i18n';

/** Side of one dot, in pixels: whole pixels keep the dots sharp. */
const DOT = 2;

interface DuckWorkingProps {
  /** When the command started, as `Date.now()`. */
  since: number;
  /** Whether the command installs something: the duck works as an engineer then. */
  installing?: boolean;
  /** The colours of the look in use: the swimming duck wears its hat. */
  look: DuckLook;
  /** Whether the terminal is on screen. A hidden one does not animate. */
  visible: boolean;
}

/**
 * The small duck that swims while a command runs, with what it is doing and
 * the time gone by. While the command installs something it is an
 * engineer instead, in a hard hat, hammering away with a wrench. Nothing
 * shows during the first second: most commands end before that, and the
 * duck would only flash.
 */
export function DuckWorking({ since, installing = false, look, visible }: DuckWorkingProps) {
  const [now, setNow] = useState(() => Date.now());
  const pace = installing ? INSTALL_MS : FRAME_MS;

  useEffect(() => {
    if (!visible) return;
    const timer = window.setInterval(() => setNow(Date.now()), pace);
    return () => window.clearInterval(timer);
  }, [visible, pace]);

  const elapsed = now - since;
  if (elapsed < WORKING_DELAY_MS) return null;
  const tick = Math.floor(elapsed / (prefersSlow() ? pace * 3 : pace));
  const frame = installing ? installingFrame(tick) : workingFrame(tick);
  const colours = duckColours(look);
  return (
    <>
      <svg
        aria-hidden
        viewBox={`0 0 ${WORKING_WIDTH} ${WORKING_HEIGHT}`}
        shapeRendering="crispEdges"
        width={WORKING_WIDTH * DOT}
        height={WORKING_HEIGHT * DOT}
        className="shrink-0"
      >
        {marksOf(frame).map((mark) => (
          <path key={mark} d={dotsPath(frame, mark)} style={{ fill: colours[mark] }} />
        ))}
      </svg>
      {/* The text changes once a second, so it is what a screen reader hears. */}
      <span className="shrink-0 text-fg">
        {installing ? installVerbFor(since) : verbFor(since)}…
      </span>
      <span className="shrink-0 tabular-nums">{elapsedLabel(elapsed)}</span>
      <span className="min-w-0 truncate text-fg/50">
        {tr('· Ctrl+C lo detiene', '· Ctrl+C stops it')}
      </span>
    </>
  );
}
