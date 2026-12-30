import type { Duck } from '../stores/attention';
import { dotsPath, duckColours, marksOf, type DuckLook } from '../stores/banner';
import {
  ASKING_MS,
  ASLEEP_MS,
  askingFrame,
  asleepFrame,
  BORED_MS,
  boredFrame,
  DONE_MS,
  doneFrame,
  elapsedLabel,
  FAILED_MS,
  failedFrame,
  FRAME_MS,
  INSTALL_MS,
  installingFrame,
  OFFLINE_MS,
  offlineFrame,
  prefersSlow,
  WORKING_DELAY_MS,
  WORKING_HEIGHT,
  WORKING_WIDTH,
  workingFrame,
} from '../stores/working';
import { useClock } from './duckClock';
import { tr } from '../i18n';

/** Height of the duck, in the letter around it: it grows with the text. */
const HEIGHT_EM = 1.25;

interface DuckMarkProps {
  /** What the duck shows, and since when. */
  duck: Duck;
  /** The colours of the look in use. */
  look: DuckLook;
}

/**
 * Time between two frames. With less movement asked by the system, each
 * duck goes slower but still moves: a duck that stands still says nothing,
 * which is the whole point of it.
 */
function paceOf(duck: Duck, slow: boolean): number {
  if (duck.kind === 'working' && duck.by === 'install') return slow ? INSTALL_MS * 3 : INSTALL_MS;
  if (duck.kind === 'working') return slow ? FRAME_MS * 3 : FRAME_MS;
  if (duck.kind === 'asking') return slow ? ASKING_MS * 2.5 : ASKING_MS;
  if (duck.kind === 'done') return slow ? DONE_MS * 2.5 : DONE_MS;
  if (duck.kind === 'failed') return slow ? FAILED_MS * 2.5 : FAILED_MS;
  if (duck.kind === 'offline') return slow ? OFFLINE_MS * 2.5 : OFFLINE_MS;
  if (duck.kind === 'bored') return slow ? BORED_MS * 2 : BORED_MS;
  return slow ? ASLEEP_MS * 2 : ASLEEP_MS;
}

/**
 * The duck of a terminal, small enough for a tab or a row of the sidebar:
 * it swims while the terminal works, hammers away in a hard hat while
 * something installs, looks up at a «?» while an agent waits for an answer,
 * hops among bits of light when an agent finished and the user has not
 * seen it yet, sits under a storm cloud when its work ended in an error and
 * the user has not seen it yet, looks for the connection when there is no
 * internet, yawns when its shell has nothing to do, and sleeps when nothing
 * happened for longer. The working ducks show nothing during the first
 * second, like the duck under the terminal.
 */
export function DuckMark({ duck, look }: DuckMarkProps) {
  const slow = prefersSlow();
  const pace = paceOf(duck, slow);
  const time = useClock(pace);
  const elapsed = Math.max(0, time - duck.since);
  if (duck.kind === 'working' && elapsed < WORKING_DELAY_MS) return null;
  const tick = Math.floor(elapsed / pace);
  const installing = duck.kind === 'working' && duck.by === 'install';
  const frame = installing
    ? installingFrame(tick)
    : duck.kind === 'working'
      ? workingFrame(tick)
      : duck.kind === 'asking'
        ? askingFrame(tick)
        : duck.kind === 'done'
          ? doneFrame(tick)
          : duck.kind === 'failed'
            ? failedFrame(tick)
            : duck.kind === 'offline'
              ? offlineFrame(tick)
              : duck.kind === 'bored'
                ? boredFrame(tick)
                : asleepFrame(tick);
  const colours = duckColours(look);
  const since = elapsedLabel(elapsed);
  const label = installing
    ? tr(`Instalando desde hace ${since}`, `Installing for ${since}`)
    : duck.kind === 'working'
      ? tr(`Trabajando desde hace ${since}`, `Working for ${since}`)
      : duck.kind === 'asking'
        ? tr(`Espera tu respuesta desde hace ${since}`, `Waiting for your answer for ${since}`)
        : duck.kind === 'done'
          ? tr(
              `Terminó hace ${since}: te toca escribir`,
              `Finished ${since} ago: your turn to write`,
            )
          : duck.kind === 'failed'
            ? tr(`Acabó en un error hace ${since}`, `Ended in an error ${since} ago`)
            : duck.kind === 'offline'
              ? tr(
                  `Sin internet desde hace ${since}: busca la conexión`,
                  `No internet for ${since}: looking for the connection`,
                )
              : duck.kind === 'bored'
                ? tr(
                    `Aburrido, sin nada que hacer desde hace ${since}`,
                    `Bored, with nothing to do for ${since}`,
                  )
                : tr(`Sin hacer nada desde hace ${since}`, `Idle for ${since}`);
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
