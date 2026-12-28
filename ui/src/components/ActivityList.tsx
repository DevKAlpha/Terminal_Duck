import { useSteps, type Step } from '../stores/steps';
import { tr } from '../i18n';

/** The mark of each kind of step, for the eye: the text says the rest. */
const MARKS: Record<Step['kind'], string> = { browser: '◎', task: '✦', command: '❯' };

const clock = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/** What every agent and every terminal did, newest first. Nothing yet, nothing drawn. */
export function ActivityList() {
  const steps = useSteps((state) => state.steps);
  if (steps.length === 0) return null;
  return (
    <section aria-label={tr('Actividad', 'Activity')} className="flex shrink-0 flex-col">
      <h3 className="px-3 pt-2 pb-1 text-xs text-fg/60">
        {tr('Actividad de los agentes y las terminales', 'Activity of the agents and terminals')}
      </h3>
      <ol className="max-h-[20vh] overflow-y-auto border-b border-fg/10 pb-1 text-xs select-text">
        {steps.map((step) => (
          <li
            key={step.key}
            title={`${step.who}: ${step.text}`}
            className="flex items-baseline gap-2 px-3 py-0.5"
          >
            <time className="shrink-0 text-fg/40 tabular-nums">{clock.format(step.at)}</time>
            <span
              aria-hidden="true"
              className="shrink-0"
              style={{ color: step.colour ?? undefined }}
            >
              {MARKS[step.kind]}
            </span>
            <span className="min-w-0 truncate">
              <b className="font-semibold">{step.who}</b>{' '}
              <span className={step.kind === 'command' ? 'font-mono text-fg/80' : 'text-fg/80'}>
                {step.text}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
