/**
 * The marks of an AI agent that waits for the user, of one that finished,
 * and of the autopilot. Yellow, like the duck: it is the duck that squeaks
 * when an agent waits or finishes.
 */
import { dotsPath, duckColours, marksOf, ROBOT_DUCK } from '../stores/banner';
import { useSettings } from '../stores/settings';

interface WaitingBadgeProps {
  count: number;
  /** What it means, for the tooltip and screen readers. */
  label: string;
  className?: string;
}

/** A yellow pill with the number of agents waiting. */
export function WaitingBadge({ count, label, className = '' }: WaitingBadgeProps) {
  return (
    <span
      role="status"
      aria-label={label}
      title={label}
      className={`inline-grid min-w-[1.45em] place-items-center rounded-full bg-[#facc15] px-[0.4em] text-[0.8em] leading-[1.45em] font-bold text-[#1f1c1b] motion-safe:animate-pulse ${className}`}
    >
      {count}
    </span>
  );
}

/**
 * The same yellow pill with a «:D»: the agent finished and waits for the
 * next message. It does not throb like a request: nothing waits on it.
 */
export function DoneBadge({ label, className = '' }: { label: string; className?: string }) {
  return (
    <span
      role="status"
      aria-label={label}
      title={label}
      className={`inline-grid min-w-[1.45em] place-items-center rounded-full bg-[#facc15] px-[0.4em] text-[0.8em] leading-[1.45em] font-bold whitespace-nowrap text-[#1f1c1b] ${className}`}
    >
      :D
    </span>
  );
}

/**
 * A red «:(» instead of the number: the work of a terminal ended in an
 * error and the user has not looked at it yet.
 */
export function FailedBadge({ label, className = '' }: { label: string; className?: string }) {
  return (
    <span
      role="status"
      aria-label={label}
      title={label}
      className={`inline-grid min-w-[1.45em] place-items-center rounded-full bg-[#ef4444] px-[0.4em] text-[0.8em] leading-[1.45em] font-bold whitespace-nowrap text-white ${className}`}
    >
      :(
    </span>
  );
}

interface PilotIconProps {
  className?: string;
  /** Tooltip; without it the icon is decoration. */
  title?: string;
}

/** A paper plane: the autopilot, while it is off. */
export function PilotIcon({ className = '', title }: PilotIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <path d="M1.8 7.4 14.2 2.2l-3.6 11.6-3-4.4z" />
      <path d="m7.6 9.4 6.6-7.2" />
    </svg>
  );
}

interface AutopilotMarkProps {
  /** Whether the autopilot is on: a robot duck then, a paper plane otherwise. */
  on: boolean;
  /** Its size and colour, for the paper plane. The robot duck takes the height of the text. */
  className?: string;
  /** Tooltip; without it the mark is decoration. */
  title?: string;
}

/** Height of the robot duck, in the letter around it, like the duck of the tabs. */
const ROBOT_HEIGHT_EM = 1.1;
const ROBOT_WIDTH = ROBOT_DUCK[0]!.length;

/**
 * The mark of the autopilot: a robot duck while it is on, in the colours of
 * the look in use; the paper plane while it is off, and before the
 * configuration is read.
 */
export function AutopilotMark({ on, className = '', title }: AutopilotMarkProps) {
  const look = useSettings((state) => state.config?.theme);
  if (!on || !look) return <PilotIcon className={className} title={title} />;
  const colours = duckColours(look);
  return (
    <svg
      viewBox={`0 0 ${ROBOT_WIDTH} ${ROBOT_DUCK.length}`}
      shapeRendering="crispEdges"
      style={{
        height: `${ROBOT_HEIGHT_EM}em`,
        width: `${(ROBOT_HEIGHT_EM * ROBOT_WIDTH) / ROBOT_DUCK.length}em`,
      }}
      className="shrink-0"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      {marksOf(ROBOT_DUCK).map((mark) => (
        <path key={mark} d={dotsPath(ROBOT_DUCK, mark)} style={{ fill: colours[mark] }} />
      ))}
    </svg>
  );
}
