import type { Hint } from '../stores/guide';
import type { DuckLook } from '../stores/banner';
import { DuckWorking } from './DuckWorking';
import { tr } from '../i18n';

interface HintBarProps {
  /** What to say about the command being typed. `null` leaves the line blank. */
  hint: Hint | null;
  /** When the command running now started, or `null` when the duck stays away. */
  working: number | null;
  /** Whether that command installs something: the duck works as an engineer. */
  installing?: boolean;
  /** The colours of the look in use, for the duck. */
  look: DuckLook;
  /** Whether the terminal is on screen. */
  visible: boolean;
  /** Colour of the word that opens a warning: the theme's yellow. */
  warningColor: string;
  /** The user accepted the change the hint proposes, or the install it offers. */
  onFix: () => void;
}

/**
 * The line under a terminal that talks about the command being typed: what
 * it does, a mistake it may hold, a warning. Presentational only.
 *
 * It lives in the bar under the terminal, so it costs no row of its own,
 * and saying something or nothing never resizes the terminal: the shell
 * redraws its prompt on every resize.
 */
export function HintBar(props: HintBarProps) {
  const { hint, working, installing, look, visible, warningColor, onFix } = props;
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden"
    >
      {working !== null ? (
        <DuckWorking since={working} installing={installing} look={look} visible={visible} />
      ) : (
        hint && (
          <>
            {hint.tone === 'warning' && (
              <strong className="shrink-0" style={{ color: warningColor }}>
                {tr('Cuidado', 'Careful')}
              </strong>
            )}
            {hint.subject && (
              <code className="shrink-0 rounded bg-fg/10 px-1 text-fg">{hint.subject}</code>
            )}
            {/* The whole text stays reachable when the window is too narrow for it. */}
            <span className="min-w-0 truncate select-text" title={hint.text}>
              {hint.text}
            </span>
            {hint.fix && (
              <button
                type="button"
                title={tr(
                  `Cambia esa parte del comando por: ${hint.fix.text}`,
                  `Changes that part of the command to: ${hint.fix.text}`,
                )}
                // Keeps the keyboard in the terminal: the user goes on typing.
                onMouseDown={(event) => event.preventDefault()}
                onClick={onFix}
                className="shrink-0 rounded border border-fg/25 px-1.5 text-fg outline-none hover:bg-fg/10 focus-visible:ring-2 focus-visible:ring-accent"
              >
                {tr('Cambiar', 'Change')} <span className="text-fg/60">Ctrl+.</span>
              </button>
            )}
            {hint.install && (
              <button
                type="button"
                title={tr(
                  `Abre una pestaña e instala ${hint.install.name}`,
                  `Opens a tab and installs ${hint.install.name}`,
                )}
                onMouseDown={(event) => event.preventDefault()}
                onClick={onFix}
                className="shrink-0 rounded border border-fg/25 px-1.5 text-fg outline-none hover:bg-fg/10 focus-visible:ring-2 focus-visible:ring-accent"
              >
                {tr('Instalar', 'Install')} <span className="text-fg/60">Ctrl+.</span>
              </button>
            )}
          </>
        )
      )}
    </div>
  );
}
