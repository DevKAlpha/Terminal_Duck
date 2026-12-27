import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import type { ShellProfile } from '../ipc';
import { tr } from '../i18n';

interface ShellPickerProps {
  shells: ShellProfile[];
  /** The shell chosen: it becomes the default and opens. */
  onPick: (shell: ShellProfile) => void;
  /** «Ahora no»: the first shell opens, and the question comes back next time. */
  onSkip: () => void;
  /** The letter of the look, like the sidebar. */
  font?: CSSProperties;
}

const choice =
  'flex w-full items-center rounded-lg border border-fg/15 px-4 py-2 text-left outline-none hover:border-fg/40 hover:bg-fg/10 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent';

/**
 * The first time the terminal opens, with more than one shell installed: it
 * asks which one new terminals open with, instead of guessing. The answer
 * is written in the configuration file (`default_shell`); «Shell por
 * defecto», in the sidebar, changes it later.
 *
 * Keyboard: the first shell has the focus; the arrows move; Enter chooses;
 * Escape is «Ahora no».
 */
export function ShellPicker({ shells, onPick, onSkip, font }: ShellPickerProps) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.querySelector('button')?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onSkip();
      return;
    }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const buttons = [...(listRef.current?.querySelectorAll('button') ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  }

  return (
    <section
      role="dialog"
      aria-labelledby="shell-picker-title"
      aria-describedby="shell-picker-note"
      onKeyDown={onKeyDown}
      style={font}
      className="w-full max-w-md rounded-xl border border-fg/15 bg-bg p-5 text-fg shadow-lg"
    >
      <h2 id="shell-picker-title" className="text-[1.15em] font-semibold">
        {tr(
          '¿Qué terminal quieres abrir por defecto?',
          'Which terminal do you want to open by default?',
        )}
      </h2>
      <p id="shell-picker-note" className="mt-1 text-[0.9em] text-fg/65">
        {tr(
          'Es la que se abre en cada pestaña nueva. La cambias cuando quieras en «Shell por defecto», en la barra lateral.',
          'It is the one each new tab opens. You change it any time in «Default shell», in the sidebar.',
        )}
      </p>
      <div ref={listRef} className="mt-4 space-y-2">
        {shells.map((shell) => (
          <button key={shell.id} type="button" onClick={() => onPick(shell)} className={choice}>
            {shell.name}
          </button>
        ))}
      </div>
      <div className="mt-4 text-right">
        <button
          type="button"
          onClick={onSkip}
          className="rounded px-2 py-1 text-[0.9em] text-fg/60 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
        >
          {tr('Ahora no', 'Not now')}
        </button>
      </div>
    </section>
  );
}
