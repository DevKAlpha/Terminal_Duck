/**
 * The marks of an AI agent that waits for the user, and of the autopilot.
 * Yellow, like the duck: it is the duck that squeaks when an agent waits.
 */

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

interface PilotIconProps {
  className?: string;
  /** Tooltip; without it the icon is decoration. */
  title?: string;
}

/** A paper plane: the autopilot. */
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
