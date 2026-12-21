import { useState } from 'react';
import type { Need, ToolStatus } from '../ipc';
import { panelTextSize } from '../stores/settings';
import { missingByGroup, missingTools, recommendations } from '../stores/tools';

interface ToolsBarProps {
  /** Every known tool, installed or not. The bar renders nothing when none is missing. */
  tools: ToolStatus[];
  /** What the project of the terminal in use calls for. */
  needs: Need[];
  /** Tools the user said "not now" to. */
  skipped: readonly string[];
  /** The user asked not to see the list of every missing tool again. */
  hidden: boolean;
  /** The letter of the look in use, as in the tab bar. */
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
  'rounded border border-fg/25 px-2 py-0.5 outline-none hover:bg-fg/10 focus-visible:ring-2 focus-visible:ring-accent';
const quiet =
  'text-fg/60 underline outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-accent';

/** The install button of a tool, or where to download it when there is no command here. */
function Install({ tool, onInstall }: { tool: ToolStatus; onInstall: (tool: ToolStatus) => void }) {
  return tool.install_command ? (
    <button
      type="button"
      // The exact command, before anything runs.
      title={`Abre una pestaña y ejecuta: ${tool.install_command}`}
      onClick={() => onInstall(tool)}
      className={action}
    >
      Instalar
    </button>
  ) : (
    <span className="text-fg/60 select-text">Descarga: {tool.website}</span>
  );
}

/**
 * Tells the user which tools are missing and offers to install each one.
 * First the ones that matter now: those the project of the terminal in use
 * calls for (its `Cargo.toml`, its `package.json`) and those the AI agents
 * need. Then every other missing tool, by group, behind "Ver todas".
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
      aria-label="Herramientas que faltan"
      style={
        props.fontFamily && props.fontSize
          ? { fontFamily: props.fontFamily, fontSize: panelTextSize(props.fontSize) }
          : undefined
      }
      className="border-b border-fg/10 bg-fg/5 px-3 py-1.5"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {offered.length > 0 && (
          <>
            <span className="text-fg/70">Te conviene instalar:</span>
            {offered.map(({ tool, reasons }) => (
              <span key={tool.id} className="flex items-center gap-2">
                <span title={tool.about}>
                  {tool.name} <span className="text-fg/60">({reasons.join('; ')})</span>
                </span>
                <Install tool={tool} onInstall={onInstall} />
              </span>
            ))}
            <button
              type="button"
              title="No las vuelve a proponer hasta que cierres la terminal"
              onClick={() => onSkip(offered.map(({ tool }) => tool.id))}
              className={quiet}
            >
              Ahora no
            </button>
          </>
        )}

        {showAll && (
          <span className="ml-auto flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-fg/70">
              {offered.length > 0
                ? `Faltan ${others} más en este equipo`
                : `Faltan ${others} herramientas en este equipo`}
            </span>
            <button
              type="button"
              aria-expanded={open}
              aria-controls="tools-all"
              onClick={() => setOpen(!open)}
              className={action}
            >
              {open ? 'Ocultar la lista' : 'Ver todas'}
            </button>
            <button type="button" onClick={onHide} className={quiet}>
              No volver a mostrar
            </button>
          </span>
        )}
      </div>

      {showAll && open && (
        // At most part of the window: the terminal below stays in sight.
        <div
          id="tools-all"
          className="mt-2 grid max-h-[40vh] gap-x-6 gap-y-3 overflow-y-auto overscroll-contain pr-1 pb-1 sm:grid-cols-2 lg:grid-cols-3"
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
