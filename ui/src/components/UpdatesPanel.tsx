import { useEffect, useRef } from 'react';
import { setUpdateCheck, type UpdateStatus } from '../ipc';
import { locale, tr } from '../i18n';
import { useSettings } from '../stores/settings';
import { displayVersion, useUpdate } from '../stores/update';
import { Switch } from './Switch';
import { AppUpdate, BrowserUpdateSection } from './UpdateSections';

interface UpdatesPanelProps {
  onClose: () => void;
}

const button =
  'rounded border border-fg/20 px-3 py-1.5 text-fg/80 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60';

/**
 * «Actualizaciones», from the settings of the sidebar: the version that is
 * running, whether there is a new one and how it goes, and «Buscar ahora».
 */
export function UpdatesPanel({ onClose }: UpdatesPanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const status = useUpdate((state) => state.status);
  const browser = useUpdate((state) => state.browser);
  const looking = useUpdate((state) => state.looking) || status.stage === 'looking';
  const check = useSettings((state) => state.config?.updates.check) ?? true;
  useEffect(() => {
    closeRef.current?.focus();
    return () => useUpdate.getState().browserSeen();
  }, []);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="updates-title"
        className="flex max-h-full w-full max-w-lg flex-col rounded border border-fg/20 bg-bg text-sm shadow-lg"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-fg/10 py-2 pr-2 pl-4">
          <h2 id="updates-title" className="min-w-0 flex-1 truncate font-semibold">
            {tr('Actualizaciones', 'Updates')}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-fg/70 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
          >
            {tr('Cerrar (Esc)', 'Close (Esc)')}
          </button>
        </header>
        <div className="min-h-0 space-y-4 overflow-y-auto p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Terminal_Duck {displayVersion(__APP_VERSION__)}</p>
              <p role="status" className="text-fg/70">
                {looking
                  ? tr('Buscando una versión nueva…', 'Looking for a new version…')
                  : known(status)}
              </p>
            </div>
            {status.stage !== 'ready' && (
              <button
                type="button"
                disabled={looking || status.stage === 'downloading'}
                onClick={() => void useUpdate.getState().look()}
                className={button}
              >
                {tr('Buscar ahora', 'Check now')}
              </button>
            )}
          </div>
          {!status.new && status.error && !looking && (
            <p role="alert" className="text-xs text-fg/70 select-text">
              {status.error}
            </p>
          )}
          <AppUpdate status={status} />
          <BrowserUpdateSection browser={browser} />
          <div className="border-t border-fg/10 pt-4">
            <Switch
              label={tr('Buscar automáticamente', 'Look automatically')}
              about={tr(
                'Al abrirse y cada 6 horas. Apagado, la terminal solo se conecta a GitHub cuando pulsas «Buscar ahora».',
                'When it opens and every 6 hours. Off, the terminal only connects to GitHub when you press «Check now».',
              )}
              on={check}
              disabled={false}
              // The configuration comes back to the window once it is saved.
              onChange={() => void setUpdateCheck(!check).catch(() => undefined)}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

/** What is known of the next version, in a line. */
function known({ new: found, looked_at: at, error }: UpdateStatus): string {
  if (found) return tr('Hay una versión nueva.', 'There is a new version.');
  if (error)
    return tr(
      'No se pudo buscar. Revisa tu conexión e inténtalo otra vez.',
      'It could not look. Check your connection and try again.',
    );
  if (at === null)
    return tr(
      'Aún no se ha buscado una versión nueva.',
      'It has not looked for a new version yet.',
    );
  const when = new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  return tr(
    `Tienes la última versión (visto a las ${when}).`,
    `You have the latest version (seen at ${when}).`,
  );
}
