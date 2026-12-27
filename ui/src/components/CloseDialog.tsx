import { useState } from 'react';
import type { ClosingChoices } from '../stores/closing';
import { panelTextSize } from '../stores/settings';
import { tr } from '../i18n';

interface CloseDialogProps {
  choices: ClosingChoices;
  /**
   * Closes the app keeping the folders of the terminals `tabIds` for next
   * time, and with `general` the folder of the General terminal as the
   * start folder.
   */
  onKeep: (tabIds: number[], general: boolean, askAgain: boolean) => void;
  /** Closes the app keeping nothing. */
  onDiscard: (askAgain: boolean) => void;
  /** Does not close the app. */
  onCancel: () => void;
  fontFamily?: string;
  fontSize?: number;
}

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';
const button = `rounded border border-fg/25 px-3 py-1 hover:bg-fg/10 hover:text-fg ${focusRing}`;

/**
 * Asked on closing the app when some terminals are in another folder than
 * the one they would start in next time: which of them start there from
 * now on. Each line can be left out. A terminal of General is not saved, so
 * its folder can become the start folder of General instead.
 */
export function CloseDialog({ choices, onKeep, onDiscard, onCancel, ...look }: CloseDialogProps) {
  const [kept, setKept] = useState<ReadonlySet<number>>(
    () => new Set(choices.terminals.map((choice) => choice.tabId)),
  );
  const [general, setGeneral] = useState(false);
  const [askAgain, setAskAgain] = useState(true);
  const toggle = (id: number) =>
    setKept((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const nothing = kept.size === 0 && !general;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-bg/80 p-4"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        // The app shortcuts and the terminal stay out of it.
        event.stopPropagation();
        onCancel();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="close-title"
        aria-describedby="close-text"
        style={
          look.fontFamily && look.fontSize
            ? { fontFamily: look.fontFamily, fontSize: panelTextSize(look.fontSize) }
            : undefined
        }
        className="flex max-h-full w-full max-w-2xl flex-col rounded border border-fg/20 bg-bg text-sm shadow-lg"
      >
        <header className="border-b border-fg/10 px-4 py-3">
          <h2 id="close-title" className="font-semibold">
            {tr('¿Guardar las rutas para la próxima vez?', 'Save the folders for next time?')}
          </h2>
          <p id="close-text" className="mt-1 text-fg/70">
            {tr(
              'Estas terminales están en otra carpeta que donde arrancarían. Las que marques arrancarán ahí al abrir la app.',
              'These terminals are in another folder than the one they would start in. The ones you tick will start there when the app opens.',
            )}
          </p>
        </header>

        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-3">
          {choices.terminals.map((choice) => (
            <li key={choice.tabId}>
              <label className="flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 hover:bg-fg/5">
                <input
                  type="checkbox"
                  checked={kept.has(choice.tabId)}
                  onChange={() => toggle(choice.tabId)}
                  className="mt-1 accent-[var(--term-accent)]"
                />
                <span className="min-w-0">
                  <span className="block">
                    {choice.title} <span className="text-fg/55">· {choice.group}</span>
                  </span>
                  <span
                    className="block truncate text-left text-fg/65 [direction:rtl]"
                    title={choice.folder}
                  >
                    {choice.folder}
                  </span>
                </span>
              </label>
            </li>
          ))}
          {choices.general && (
            <li>
              <label className="flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 hover:bg-fg/5">
                <input
                  type="checkbox"
                  checked={general}
                  onChange={() => setGeneral(!general)}
                  className="mt-1 accent-[var(--term-accent)]"
                />
                <span className="min-w-0">
                  <span className="block">
                    {tr(
                      'Usar como ruta por defecto de General',
                      'Use as the default folder of General',
                    )}{' '}
                    <span className="text-fg/55">· {choices.general.title}</span>
                  </span>
                  <span
                    className="block truncate text-left text-fg/65 [direction:rtl]"
                    title={choices.general.folder}
                  >
                    {choices.general.folder}
                  </span>
                </span>
              </label>
            </li>
          )}
        </ul>

        <footer className="flex flex-wrap items-center gap-2 border-t border-fg/10 px-4 py-3">
          <label className="mr-auto flex cursor-pointer items-center gap-2 text-fg/70">
            <input
              type="checkbox"
              checked={!askAgain}
              onChange={() => setAskAgain(!askAgain)}
              className="accent-[var(--term-accent)]"
            />
            {tr('No volver a preguntar', 'Do not ask again')}
          </label>
          <button type="button" onClick={onCancel} className={button}>
            {tr('Cancelar', 'Cancel')}
          </button>
          <button type="button" onClick={() => onDiscard(askAgain)} className={button}>
            {tr('Cerrar sin guardar', 'Close without saving')}
          </button>
          <button
            type="button"
            autoFocus
            disabled={nothing}
            onClick={() => onKeep([...kept], general, askAgain)}
            className={`${button} border-accent bg-accent/15 disabled:opacity-50`}
          >
            {tr('Guardar y cerrar', 'Save and close')}
          </button>
        </footer>
      </section>
    </div>
  );
}
