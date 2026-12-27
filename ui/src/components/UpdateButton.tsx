import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { UpdateInfo } from '../ipc';
import { displayVersion } from '../stores/update';
import { tr } from '../i18n';

interface UpdateButtonProps {
  /** The new version, downloaded and checked. */
  update: UpdateInfo;
  /** Why installing it now did not work, if it did not. */
  error: string | null;
  onInstallNow: () => void;
  /** The panel closed: the keyboard goes back to the terminal. */
  onDone: () => void;
}

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';

/**
 * Tells the user a new version is ready: an icon with a blue dot, in the
 * strip of tabs. It never gets in the way. The panel it opens offers to
 * install now; otherwise nothing changes until the app closes, and the
 * next start is the new version.
 */
export function UpdateButton({ update, error, onInstallNow, onDone }: UpdateButtonProps) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const laterRef = useRef<HTMLButtonElement>(null);
  const version = displayVersion(update.version);

  const close = () => {
    setOpen(false);
    onDone();
  };

  useEffect(() => {
    if (!open) return;
    // The safe choice has the keyboard: Enter by mistake closes no terminal.
    laterRef.current?.focus();
    // A click anywhere else closes it.
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target))
        setOpen(false);
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    // App shortcuts and the terminal stay out of it.
    event.stopPropagation();
    close();
  };

  return (
    <div className="relative flex">
      <button
        ref={buttonRef}
        type="button"
        aria-label={tr(`Nueva versión ${version} lista`, `New version ${version} ready`)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={tr(
          `Terminal_Duck ${version} está lista. Se instala al cerrar la terminal, o ahora desde aquí.`,
          `Terminal_Duck ${version} is ready. It installs when the terminal closes, or now from here.`,
        )}
        onClick={() => setOpen((was) => !was)}
        className={`relative grid w-9 place-items-center border-l border-fg/10 text-fg/70 hover:bg-fg/10 hover:text-fg ${focusRing}`}
      >
        {/* An arrow down into a tray: something new to put in. */}
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M8 2v7.5M4.8 6.6 8 9.8l3.2-3.2" />
          <path d="M2.5 10.5v2a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-2" />
        </svg>
        <span
          aria-hidden
          className="absolute top-[0.45rem] right-[0.45rem] size-2 rounded-full bg-[#3b82f6] ring-2 ring-bg"
        />
      </button>

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={`Terminal_Duck ${version}`}
          onKeyDown={onKeyDown}
          className="absolute top-full right-0 z-30 mt-1 w-80 max-w-[90vw] space-y-3 rounded-xl border border-fg/15 bg-bg p-4 text-sm shadow-xl"
        >
          <div>
            <p className="font-semibold text-fg">
              {tr(`Terminal_Duck ${version} está lista`, `Terminal_Duck ${version} is ready`)}
            </p>
            <p className="mt-1 text-fg/70">
              {tr(
                'Ya está descargada y comprobada. Se instala sola cuando cierres la terminal: hasta entonces no cambia nada.',
                'It is downloaded and checked. It installs by itself when you close the terminal: until then nothing changes.',
              )}
            </p>
          </div>
          {update.notes && (
            // Text of the release, shown as text: never as markup.
            <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-fg/5 p-2 text-xs text-fg/80 select-text">
              {update.notes}
            </p>
          )}
          {error && (
            <p role="alert" className="text-xs text-fg select-text">
              {tr('No se pudo instalar:', 'It could not be installed:')} {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onInstallNow}
              className={`rounded-lg bg-[#3b82f6] px-3 py-1.5 font-medium text-white hover:brightness-110 ${focusRing}`}
            >
              {tr('Instalar ahora', 'Install now')}
            </button>
            <button
              ref={laterRef}
              type="button"
              onClick={close}
              className={`rounded-lg px-3 py-1.5 text-fg/70 hover:bg-fg/10 hover:text-fg ${focusRing}`}
            >
              {tr('Más tarde', 'Later')}
            </button>
          </div>
          <p className="text-xs text-fg/55">
            {tr(
              '«Instalar ahora» cierra las terminales abiertas y vuelve a abrir la aplicación con tus proyectos.',
              '«Install now» closes the open terminals and opens the app again with your projects.',
            )}
          </p>
        </div>
      )}
    </div>
  );
}
