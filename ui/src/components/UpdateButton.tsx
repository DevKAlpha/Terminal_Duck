import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { displayVersion, useUpdate } from '../stores/update';
import { PixelIcon } from './PixelIcon';
import { AppUpdate, BrowserUpdateSection } from './UpdateSections';
import { tr } from '../i18n';

interface UpdateButtonProps {
  /** The panel closed: the keyboard goes back to the terminal. */
  onDone: () => void;
}

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';

/**
 * Tells the user there is a new version, of the app or of BrowserSkynnet: an
 * icon with a blue dot, in the strip of tabs, from the moment it is known. It
 * never gets in the way. The panel it opens says how the download goes and
 * offers to install now. Otherwise the app changes when it closes, and the
 * browser stays as it is.
 */
export function UpdateButton({ onDone }: UpdateButtonProps) {
  const status = useUpdate((state) => state.status);
  const browser = useUpdate((state) => state.browser);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const laterRef = useRef<HTMLButtonElement>(null);
  const version = status.new && displayVersion(status.new.version);
  const ready = status.stage === 'ready';
  const label = version
    ? ready
      ? tr(`Nueva versión ${version} lista`, `New version ${version} ready`)
      : tr(`Nueva versión ${version} disponible`, `New version ${version} available`)
    : tr('Nueva versión de BrowserSkynnet', 'New version of BrowserSkynnet');

  const close = () => {
    setOpen(false);
    useUpdate.getState().browserSeen();
    onDone();
  };

  useEffect(() => {
    if (!open) return;
    // The safe choice has the keyboard: Enter by mistake closes no terminal.
    laterRef.current?.focus();
    // A click anywhere else closes it.
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) {
        setOpen(false);
        useUpdate.getState().browserSeen();
      }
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

  if (!status.new && !browser.ready && !browser.done) return null;
  return (
    <div className="relative flex">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={
          version && ready
            ? tr(
                `Terminal_Duck ${version} está lista. Se instala al cerrar la terminal, o ahora desde aquí.`,
                `Terminal_Duck ${version} is ready. It installs when the terminal closes, or now from here.`,
              )
            : label
        }
        onClick={() => setOpen((was) => !was)}
        className={`relative grid w-9 place-items-center border-l border-fg/10 text-fg/70 hover:bg-fg/10 hover:text-fg ${focusRing}`}
      >
        {/* An arrow down into a tray: something new to put in. */}
        <PixelIcon name="download" />
        <span
          aria-hidden
          className="absolute top-[0.45rem] right-[0.45rem] size-2 rounded-full bg-[#3b82f6] ring-2 ring-bg"
        />
      </button>

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={label}
          onKeyDown={onKeyDown}
          className="absolute top-full right-0 z-30 mt-1 w-80 max-w-[90vw] space-y-4 rounded-xl border border-fg/15 bg-bg p-4 text-sm shadow-xl"
        >
          <AppUpdate status={status} />
          <BrowserUpdateSection browser={browser} />
          <button
            ref={laterRef}
            type="button"
            onClick={close}
            className={`rounded-lg px-3 py-1.5 text-fg/70 hover:bg-fg/10 hover:text-fg ${focusRing}`}
          >
            {status.new || browser.ready ? tr('Más tarde', 'Later') : tr('Cerrar', 'Close')}
          </button>
        </div>
      )}
    </div>
  );
}
