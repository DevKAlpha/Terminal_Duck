import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { UpdateInfo } from '../ipc';
import { displayVersion, useUpdate, type BrowserUpdate } from '../stores/update';
import { PixelIcon } from './PixelIcon';
import { tr } from '../i18n';

interface UpdateButtonProps {
  /** The new version of the app, downloaded and checked. */
  update: UpdateInfo | null;
  /** Why installing it now did not work, if it did not. */
  error: string | null;
  onInstallNow: () => void;
  /** What is new in the browser agents use in the background. */
  browser: BrowserUpdate;
  onInstallBrowser: () => void;
  /** The panel closed: the keyboard goes back to the terminal. */
  onDone: () => void;
}

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';

const mainButton = `rounded-lg bg-[#3b82f6] px-3 py-1.5 font-medium text-white hover:brightness-110 disabled:opacity-60 ${focusRing}`;

/**
 * Tells the user a new version is ready, of the app or of BrowserSkynnet: an
 * icon with a blue dot, in the strip of tabs. It never gets in the way. The
 * panel it opens offers to install now. Otherwise the app changes when it
 * closes, and the browser stays as it is.
 */
export function UpdateButton(props: UpdateButtonProps) {
  const { update, error, onInstallNow, browser, onInstallBrowser, onDone } = props;
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const laterRef = useRef<HTMLButtonElement>(null);
  const version = update && displayVersion(update.version);
  const label = version
    ? tr(`Nueva versión ${version} lista`, `New version ${version} ready`)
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

  return (
    <div className="relative flex">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={
          version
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
          {update && (
            <section className="space-y-3">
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
              <Notes text={update.notes} />
              <Problem text={error} />
              <button type="button" onClick={onInstallNow} className={mainButton}>
                {tr('Instalar ahora', 'Install now')}
              </button>
              <p className="text-xs text-fg/55">
                {tr(
                  '«Instalar ahora» cierra las terminales abiertas y vuelve a abrir la aplicación con tus proyectos.',
                  '«Install now» closes the open terminals and opens the app again with your projects.',
                )}
              </p>
            </section>
          )}
          {browser.ready && (
            <section className="space-y-3">
              <div>
                <p className="font-semibold text-fg">
                  {tr(
                    `BrowserSkynnet ${browser.ready.version} está disponible`,
                    `BrowserSkynnet ${browser.ready.version} is available`,
                  )}
                </p>
                <p className="mt-1 text-fg/70">
                  {tr(
                    'Es el navegador que tus agentes usan en segundo plano. Actualizarlo no cierra ninguna terminal ni detiene a ningún agente.',
                    'It is the browser your agents use in the background. Updating it closes no terminal and stops no agent.',
                  )}
                </p>
              </div>
              <Notes text={browser.ready.notes} />
              <Problem text={browser.error} />
              <button
                type="button"
                disabled={browser.busy}
                onClick={onInstallBrowser}
                className={mainButton}
              >
                {browser.busy
                  ? tr('Actualizando…', 'Updating…')
                  : tr('Actualizar BrowserSkynnet', 'Update BrowserSkynnet')}
              </button>
            </section>
          )}
          {browser.done && (
            <p role="status" className="text-fg">
              {tr(
                `BrowserSkynnet ${browser.done} está instalado.`,
                `BrowserSkynnet ${browser.done} is installed.`,
              )}
            </p>
          )}
          <button
            ref={laterRef}
            type="button"
            onClick={close}
            className={`rounded-lg px-3 py-1.5 text-fg/70 hover:bg-fg/10 hover:text-fg ${focusRing}`}
          >
            {update || browser.ready ? tr('Más tarde', 'Later') : tr('Cerrar', 'Close')}
          </button>
        </div>
      )}
    </div>
  );
}

/** What a release says about itself, shown as text: never as markup. */
function Notes({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-fg/5 p-2 text-xs text-fg/80 select-text">
      {text}
    </p>
  );
}

function Problem({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="text-xs text-fg select-text">
      {tr('No se pudo instalar:', 'It could not be installed:')} {text}
    </p>
  );
}
