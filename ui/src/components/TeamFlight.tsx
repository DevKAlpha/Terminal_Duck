import { useEffect, useRef, useState } from 'react';
import { dotsPath, duckColours, marksOf, type DuckLook } from '../stores/banner';
import {
  flightEnds,
  FLIGHT_MS,
  pairKey,
  pairOf,
  partnersOf,
  useTeam,
  type Box,
  type Flight,
} from '../stores/team';
import {
  MESSENGER_MS,
  messengerFrame,
  prefersSlow,
  WORKING_HEIGHT,
  WORKING_WIDTH,
} from '../stores/working';
import { busyDuck, useAttention } from '../stores/attention';
import { useClock } from './duckClock';
import { tr } from '../i18n';

/** Height of the flying duck, in pixels. */
const DUCK_PX = 26;

/**
 * The box of `element` if the user can see it: on screen, and not hidden
 * by a scroller or by something over it.
 */
function inSight(element: Element | null): Box | null {
  if (!element) return null;
  const box = element.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return null;
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const hit = document.elementFromPoint(x, y);
  return hit && element.contains(hit) ? box : null;
}

const tabOf = (id: number) => inSight(document.querySelector(`[data-tab="${id}"]`));
const rowOf = (id: number) => inSight(document.querySelector(`[data-tab-row="${id}"]`));

/** The messenger duck, in the colours of the look. */
function Messenger({ look, flip }: { look: DuckLook; flip: boolean }) {
  const tick = Math.floor(useClock(MESSENGER_MS) / MESSENGER_MS);
  const frame = messengerFrame(tick);
  const colours = duckColours(look);
  return (
    <svg
      viewBox={`0 0 ${WORKING_WIDTH} ${WORKING_HEIGHT}`}
      shapeRendering="crispEdges"
      style={{
        height: DUCK_PX,
        width: (DUCK_PX * WORKING_WIDTH) / WORKING_HEIGHT,
        transform: flip ? 'scaleX(-1)' : undefined,
      }}
    >
      {marksOf(frame).map((mark) => (
        <path key={mark} d={dotsPath(frame, mark)} style={{ fill: colours[mark] }} />
      ))}
    </svg>
  );
}

/** One duck on its way: it flies in an arc from one terminal to the other, then lands. */
function FlyingDuck({ flight, look }: { flight: Flight; look: DuckLook }) {
  const element = useRef<HTMLDivElement | null>(null);
  const [ends] = useState(() =>
    flightEnds([tabOf(flight.from), tabOf(flight.to)], [rowOf(flight.from), rowOf(flight.to)]),
  );
  useEffect(() => {
    const landed = () => useTeam.getState().landed(flight.id);
    if (!ends || !element.current || prefersSlow()) {
      landed();
      return;
    }
    const width = (DUCK_PX * WORKING_WIDTH) / WORKING_HEIGHT;
    const [x1, y1] = [ends.from[0] - width / 2, ends.from[1] - DUCK_PX / 2];
    const [x2, y2] = [ends.to[0] - width / 2, ends.to[1] - DUCK_PX / 2];
    // Up over the tabs and down: an arc, higher the farther it goes.
    const lift = Math.min(60, 18 + Math.hypot(x2 - x1, y2 - y1) / 8);
    const midY = Math.max(0, Math.min(y1, y2) - lift);
    const animation = element.current.animate(
      [
        { transform: `translate(${x1}px, ${y1}px) scale(0.6)`, opacity: 0 },
        { transform: `translate(${x1}px, ${y1}px) scale(1)`, opacity: 1, offset: 0.12 },
        { transform: `translate(${(x1 + x2) / 2}px, ${midY}px) scale(1.15)`, offset: 0.55 },
        { transform: `translate(${x2}px, ${y2}px) scale(1)`, opacity: 1, offset: 0.9 },
        { transform: `translate(${x2}px, ${y2}px) scale(0.6)`, opacity: 0 },
      ],
      { duration: FLIGHT_MS, easing: 'ease-in-out', fill: 'forwards' },
    );
    animation.onfinish = landed;
    return () => animation.cancel();
  }, [ends, flight.id]);
  if (!ends) return null;
  return (
    <div ref={element} className="absolute top-0 left-0" style={{ opacity: 0 }}>
      <Messenger look={look} flip={ends.to[0] < ends.from[0]} />
    </div>
  );
}

/** A line between two cards of the sidebar: their terminals work together. */
interface Thread {
  key: string;
  x: number;
  y1: number;
  y2: number;
  paused: boolean;
}

/** Every pair working together whose two cards are in sight, as lines. */
function threadsNow(now: number): Thread[] {
  const { pairs, paused } = useTeam.getState();
  const ducks = useAttention.getState().ducks;
  const busy = (id: number) => busyDuck(ducks[id]);
  const keys = new Set<string>();
  for (const key of [...Object.keys(pairs), ...paused]) {
    const [a, b] = pairOf(key);
    if (partnersOf(pairs, paused, a, now, busy).includes(b)) keys.add(pairKey(a, b));
  }
  const threads: Thread[] = [];
  for (const key of keys) {
    const [a, b] = pairOf(key).map(rowOf);
    if (!a || !b) continue;
    threads.push({
      key,
      x: Math.min(a.left, b.left) + 3,
      y1: a.top + a.height / 2,
      y2: b.top + b.height / 2,
      paused: paused.includes(key),
    });
  }
  return threads;
}

/**
 * Over the whole window, without taking the mouse: the ducks that take a
 * message from one terminal to another, and the lines that join, in the
 * sidebar, the terminals that work together.
 */
export function TeamFlight({ look }: { look?: DuckLook }) {
  const flights = useTeam((state) => state.flights);
  const pairs = useTeam((state) => state.pairs);
  const paused = useTeam((state) => state.paused);
  const [read, setThreads] = useState<Thread[]>([]);
  const together = Object.keys(pairs).length > 0 || paused.length > 0;
  useEffect(() => {
    if (!together) return;
    // The cards move as the sidebar scrolls and terminals come and go.
    const read = () => setThreads(threadsNow(Date.now()));
    const first = window.setTimeout(read, 0);
    const timer = window.setInterval(read, 400);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [together, pairs, paused]);
  const threads = together ? read : [];
  if (!look) return null;
  const slow = prefersSlow();
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {threads.length > 0 && (
        <svg className="absolute inset-0 h-full w-full">
          {threads.map((thread) => {
            const top = Math.min(thread.y1, thread.y2);
            const bottom = Math.max(thread.y1, thread.y2);
            const bulge = Math.min(14, 6 + (bottom - top) / 20);
            return (
              <path
                key={thread.key}
                d={`M${thread.x} ${top} C${thread.x - bulge} ${top}, ${thread.x - bulge} ${bottom}, ${thread.x} ${bottom}`}
                fill="none"
                strokeWidth={2}
                // Square dots, like the rest of the app.
                strokeDasharray="2 4"
                shapeRendering="crispEdges"
                className={`${thread.paused ? 'stroke-fg/30' : 'stroke-accent'} ${
                  slow || thread.paused ? '' : 'animate-[team-thread_1.2s_linear_infinite]'
                }`}
              />
            );
          })}
        </svg>
      )}
      {flights.map((flight) => (
        <FlyingDuck key={flight.id} flight={flight} look={look} />
      ))}
    </div>
  );
}

/**
 * Two ducks facing each other, in the colour of the partner's agent (`C`):
 * the terminal works with another one.
 */
const PAIR = ['..CC...CC..', '..CKO.OKC..', 'C.CC...CC.C', 'CCCCC.CCCCC', '.CCC...CCC.'];

interface PairMarkProps {
  /** The colour of the partner's agent. */
  colour: string;
  /** The name of the partner, for people. */
  name: string;
  /** The user stopped their messages. */
  paused: boolean;
  onToggle: () => void;
}

/**
 * The mark of a tab that works with another terminal. A click stops the
 * messages between them, and another lets them go again.
 */
export function PairMark({ colour, name, paused, onToggle }: PairMarkProps) {
  const label = paused
    ? tr(
        `Mensajes detenidos con ${name}. Pulsa para dejarlos pasar.`,
        `Messages stopped with ${name}. Click to let them through.`,
      )
    : tr(
        `Trabaja con: ${name}. Pulsa para detener sus mensajes.`,
        `Works with: ${name}. Click to stop their messages.`,
      );
  const colours: Record<string, string> = {
    C: paused ? 'color-mix(in srgb, var(--term-fg) 40%, transparent)' : colour,
    K: '#16161a',
    O: '#f59e0b',
  };
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={paused}
      title={label}
      onClick={onToggle}
      className="mr-0.5 grid h-5 shrink-0 place-items-center rounded px-0.5 hover:bg-fg/15"
    >
      <svg
        viewBox={`0 0 ${PAIR[0]!.length} ${PAIR.length}`}
        shapeRendering="crispEdges"
        style={{ height: '0.8em', width: `${(0.8 * PAIR[0]!.length) / PAIR.length}em` }}
      >
        {marksOf(PAIR).map((mark) => (
          <path key={mark} d={dotsPath(PAIR, mark)} style={{ fill: colours[mark] }} />
        ))}
      </svg>
    </button>
  );
}
