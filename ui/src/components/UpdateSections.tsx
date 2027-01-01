import type { UpdateStatus } from '../ipc';
import { displayVersion, useUpdate, type BrowserUpdate } from '../stores/update';
import { tr } from '../i18n';

/**
 * What is said of each new version, in the two places that tell it: the icon
 * of the tab bar and «Actualizaciones» in the settings.
 */

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';

const mainButton = `rounded-lg bg-[#3b82f6] px-3 py-1.5 font-medium text-white hover:brightness-110 disabled:opacity-60 ${focusRing}`;

/** The new version of the app: arriving, ready, or why it could not arrive. */
export function AppUpdate({ status }: { status: UpdateStatus }) {
  const looking = useUpdate((state) => state.looking);
  if (!status.new) return null;
  const version = displayVersion(status.new.version);
  const ready = status.stage === 'ready';
  return (
    <section className="space-y-3">
      <div>
        <p className="font-semibold text-fg">
          {ready
            ? tr(`Terminal_Duck ${version} está lista`, `Terminal_Duck ${version} is ready`)
            : tr(
                `Terminal_Duck ${version} ya está disponible`,
                `Terminal_Duck ${version} is available`,
              )}
        </p>
        <p className="mt-1 text-fg/70">{about(status)}</p>
      </div>
      {status.stage === 'downloading' && (
        <div className="flex items-center gap-2">
          <div
            role="progressbar"
            aria-label={tr('Descarga de la versión nueva', 'Download of the new version')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={status.percent}
            className="h-1.5 min-w-0 flex-1 overflow-hidden rounded bg-fg/10"
          >
            <div className="h-full bg-[#3b82f6]" style={{ width: `${status.percent}%` }} />
          </div>
          <span className="w-9 text-right text-xs text-fg/70 tabular-nums">{status.percent}%</span>
        </div>
      )}
      <Notes text={status.new.notes} />
      <Problem
        text={status.error}
        // The line above says what failed, unless it still waits to be installed.
        label={ready ? undefined : tr('El motivo:', 'The reason:')}
      />
      {ready && (
        <>
          <button
            type="button"
            onClick={() => void useUpdate.getState().installNow()}
            className={mainButton}
          >
            {tr('Instalar ahora', 'Install now')}
          </button>
          <p className="text-xs text-fg/55">
            {tr(
              '«Instalar ahora» cierra las terminales abiertas y vuelve a abrir la aplicación con tus proyectos.',
              '«Install now» closes the open terminals and opens the app again with your projects.',
            )}
          </p>
        </>
      )}
      {status.stage === 'idle' && status.error && (
        <button
          type="button"
          disabled={looking}
          onClick={() => void useUpdate.getState().look()}
          className={mainButton}
        >
          {tr('Intentar otra vez', 'Try again')}
        </button>
      )}
    </section>
  );
}

function about({ stage, error }: UpdateStatus): string {
  if (stage === 'ready')
    return tr(
      'Ya está descargada y comprobada. Se instala sola cuando cierres la terminal: hasta entonces no cambia nada.',
      'It is downloaded and checked. It installs by itself when you close the terminal: until then nothing changes.',
    );
  if (stage === 'downloading')
    return tr(
      'Se está descargando. Puedes seguir trabajando: no se cierra nada.',
      'It is downloading. You can keep working: nothing closes.',
    );
  if (stage === 'looking') return tr('Buscando…', 'Looking…');
  if (error)
    return tr('No se pudo descargar o instalar.', 'It could not be downloaded or installed.');
  return tr(
    'Esta copia de pruebas solo avisa: la versión nueva se instala en la aplicación de verdad.',
    'This copy for tests only tells: the new version installs in the real application.',
  );
}

/** The new version of the browser agents use in the background. */
export function BrowserUpdateSection({ browser }: { browser: BrowserUpdate }) {
  return (
    <>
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
            onClick={() => void useUpdate.getState().installBrowser()}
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
    </>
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

function Problem({ text, label }: { text: string | null; label?: string }) {
  if (!text) return null;
  return (
    <p role="alert" className="text-xs text-fg select-text">
      {label ?? tr('No se pudo instalar:', 'It could not be installed:')} {text}
    </p>
  );
}
