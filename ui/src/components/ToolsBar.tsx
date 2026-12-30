import { useState } from 'react';
import type { Need, ToolStatus } from '../ipc';
import { barTextSize } from '../stores/settings';
import { missingByGroup, missingTools, recommendations } from '../stores/tools';
import { PixelIcon } from './PixelIcon';
import { tr } from '../i18n';

interface ToolsBarProps {
  /** Every known tool, installed or not. The bar renders nothing when none is missing. */
  tools: ToolStatus[];
  /** What the project of the terminal in use calls for. */
  needs: Need[];
  /** Tools the user said "not now" to. */
  skipped: readonly string[];
  /** The user asked not to see the list of every missing tool again. */
  hidden: boolean;
  /** The letter of the app (the letter of the look), as in the tab bar. */
  fontFamily?: string;
  fontSize?: number;
  /** Runs the install command of `tool` where the user can watch it. */
  onInstall: (tool: ToolStatus) => void;
  /** "Not now" for these tools, until the app closes. */
  onSkip: (ids: string[]) => void;
  /** The user does not want to see the list of every missing tool again. */
  onHide: () => void;
}

const action =
  'shrink-0 rounded border border-fg/25 px-1.5 leading-snug outline-none hover:bg-fg/10 focus-visible:ring-2 focus-visible:ring-accent';
const quiet =
  'shrink-0 text-fg/60 underline outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-accent';

/** The install button of a tool, or where to download it when there is no command here. */
function Install({ tool, onInstall }: { tool: ToolStatus; onInstall: (tool: ToolStatus) => void }) {
  return tool.install_command ? (
    <button
      type="button"
      // The exact command, before anything runs.
      title={tr(
        `Abre una pestaña y ejecuta: ${tool.install_command}`,
        `Opens a tab and runs: ${tool.install_command}`,
      )}
      onClick={() => onInstall(tool)}
      className={action}
    >
      {tr('Instalar', 'Install')}
    </button>
  ) : (
    <span className="text-fg/60 select-text">
      {tr('Descarga:', 'Download:')} {tool.website}
    </span>
  );
}

/**
 * Tells the user which tools are missing and offers to install each one.
 * First the ones that matter now: those the project of the terminal in use
 * calls for (its `Cargo.toml`, its `package.json`) and those the AI agents
 * need. Then every other missing tool, by group, behind "Ver todas".
 *
 * A slim bar, in smaller letters than the sidebar: in a narrow window its
 * words get shorter and the reasons move to the titles, so that it keeps
 * to one line as long as it can.
 *
 * Nothing is installed without a click: the command is shown first and then
 * runs in a tab of its own. Presentational only.
 */
export function ToolsBar(props: ToolsBarProps) {
  const { tools, needs, skipped, hidden, onInstall, onSkip, onHide } = props;
  const [open, setOpen] = useState(false);
  const offered = recommendations(tools, needs, skipped, hidden);
  const others = missingTools(tools).length - offered.length;
  const showAll = !hidden && others > 0;
  if (offered.length === 0 && !showAll) return null;

  return (
    <section
      aria-label={tr('Herramientas que faltan', 'Missing tools')}
      style={
        props.fontFamily && props.fontSize
          ? { fontFamily: props.fontFamily, fontSize: barTextSize(props.fontSize) }
          : undefined
      }
      className="@container border-b border-fg/10 bg-fg/5 px-3 py-1 text-xs"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {offered.length > 0 && (
          <>
            <span className="text-fg/70">
              <span className="@max-[40rem]:hidden">
                {tr('Te conviene instalar:', 'Worth installing:')}
              </span>
              <span className="@min-[40rem]:hidden">{tr('Instala:', 'Install:')}</span>
            </span>
            {offered.map(({ tool, reasons }) => (
              <span key={tool.id} className="flex min-w-0 items-center gap-1.5">
                <span className="min-w-0 truncate" title={`${tool.about} (${reasons.join('; ')})`}>
                  {tool.name}{' '}
                  <span className="text-fg/60 @max-[48rem]:hidden">({reasons.join('; ')})</span>
                </span>
                <Install tool={tool} onInstall={onInstall} />
              </span>
            ))}
            <button
              type="button"
              title={tr(
                'No las vuelve a proponer hasta que cierres la terminal',
                'It does not offer them again until you close the terminal',
              )}
              onClick={() => onSkip(offered.map(({ tool }) => tool.id))}
              className={quiet}
            >
              {tr('Ahora no', 'Not now')}
            </button>
          </>
        )}

        {showAll && (
          <span className="ml-auto flex min-w-0 items-center gap-x-2">
            <span className="min-w-0 truncate text-fg/70">
              {offered.length > 0 ? (
                tr(`Faltan ${others} más`, `${others} more missing`)
              ) : (
                <>
                  {tr(`Faltan ${others}`, `Missing ${others}`)}{' '}
                  <span className="@max-[24rem]:hidden">{tr('herramientas', 'tools')}</span>
                  <span className="@max-[40rem]:hidden">
                    {tr(' en este equipo', ' on this computer')}
                  </span>
                </>
              )}
            </span>
            <button
              type="button"
              aria-expanded={open}
              aria-controls="tools-all"
              onClick={() => setOpen(!open)}
              className={action}
            >
              {open ? (
                <>
                  {tr('Ocultar', 'Hide')}
                  <span className="@max-[40rem]:hidden">{tr(' la lista', ' the list')}</span>
                </>
              ) : (
                <>
                  {tr('Ver', 'See')}
                  <span className="@max-[40rem]:hidden">{tr(' todas', ' all')}</span>
                </>
              )}
            </button>
            <button
              type="button"
              aria-label={tr('No volver a mostrar', 'Do not show again')}
              title={tr(
                'No volver a mostrar la lista de herramientas que faltan',
                'Do not show the list of missing tools again',
              )}
              onClick={onHide}
              className={quiet}
            >
              <span aria-hidden className="@max-[40rem]:hidden">
                {tr('No volver a mostrar', 'Do not show again')}
              </span>
              <span
                aria-hidden
                // Inline-block, so that the underline of the link stays off the ×.
                className="inline-block px-1 align-middle leading-none no-underline @min-[40rem]:hidden"
              >
                <PixelIcon name="close" size={0.9} />
              </span>
            </button>
          </span>
        )}
      </div>

      {showAll && open && (
        // At most part of the window: the terminal below stays in sight.
        <div
          id="tools-all"
          className="mt-2 grid max-h-[40vh] gap-x-6 gap-y-3 overflow-y-auto overscroll-contain pr-1 pb-1 @min-[36rem]:grid-cols-2 @min-[60rem]:grid-cols-3"
        >
          {missingByGroup(tools).map((group) => (
            <section key={group.id} aria-label={group.label}>
              <h3 className="mb-1 text-fg/70">{group.label}</h3>
              <ul className="flex flex-col gap-2">
                {group.tools.map((tool) => (
                  <li key={tool.id}>
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        {tool.name} <span className="text-fg/60">({tool.provides})</span>
                      </span>
                      {tool.install_command && (
                        <span className="shrink-0">
                          <Install tool={tool} onInstall={onInstall} />
                        </span>
                      )}
                    </div>
                    <p className="text-fg/60">{tool.about}</p>
                    {!tool.install_command && (
                      <p className="break-all">
                        <Install tool={tool} onInstall={onInstall} />
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
