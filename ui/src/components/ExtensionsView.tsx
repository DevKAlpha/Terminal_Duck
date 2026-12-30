import { useEffect, useState, type ReactNode } from 'react';
import {
  extensionsReveal,
  onWindows,
  openExternal,
  type Finding,
  type Installed,
  type Level,
  type Library,
  type VulnReport,
} from '../ipc';
import {
  agentName,
  findingText,
  kindText,
  levelOf,
  needsLook,
  probeLevel,
  probeText,
  probeWarning,
  sameTarget,
  scopeText,
  severityText,
  tally,
  vulnLevel,
  vulnPage,
  vulnsOf,
  useExtensions,
  type ScanTarget,
} from '../stores/extensions';
import { useSidePanel } from '../stores/sidePanel';
import { ScrollArea } from './ScrollArea';
import { AgentReports } from './SidePanel';
import { tr } from '../i18n';

const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent';
const button = `shrink-0 rounded border border-fg/20 px-2 py-0.5 text-xs hover:bg-fg/10 disabled:opacity-50 ${focusRing}`;

const TONE: Record<Level, string> = {
  danger: 'text-danger',
  warning: 'text-caution',
  info: 'text-fg/60',
};
const MARK: Record<Level, string> = { danger: '!', warning: '▲', info: 'i' };
const say = (level: Level): string =>
  ({
    danger: tr('Riesgo', 'Risk'),
    warning: tr('Revisar', 'Check'),
    info: tr('Nota', 'Note'),
  })[level];

/**
 * What the user added from third parties to their agents and to the app,
 * and the libraries of the project in front, with what deserves a look.
 */
export function ExtensionsView({ projectId, session }: ScanTarget) {
  const report = useExtensions((state) => state.report);
  const scanning = useExtensions((state) => state.scanning);
  const error = useExtensions((state) => state.error);
  const vulns = useExtensions((state) => state.vulns);
  const vulnsRunning = useExtensions((state) => state.vulnsRunning);
  const vulnsError = useExtensions((state) => state.vulnsError);
  const [onlyLook, setOnlyLook] = useState(false);

  // Reading files only: it happens on its own when the tab shows.
  useEffect(() => {
    const state = useExtensions.getState();
    const target = { projectId, session };
    if (!sameTarget(state.target, target) || (!state.report && !state.scanning)) {
      void state.scan(target);
    }
  }, [projectId, session]);

  const counts = report ? tally(report, vulns) : null;
  const vulnTotal = vulns
    ? Object.values(vulns.found)
        .flat()
        .reduce((sum, pkg) => sum + pkg.vulns.length, 0)
    : 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-2 border-b border-fg/10 px-3 py-2 text-xs text-fg/70">
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1">
            {tr('Lo que instalaste de terceros', 'What you installed from third parties')}
            {report?.project ? (
              <>
                {' '}
                {tr('para', 'for')} <span className="text-fg/90 select-text">{report.project}</span>{' '}
                {tr('y para todos tus proyectos', 'and for all your projects')}
              </>
            ) : (
              tr(' para todos tus proyectos', ' for all your projects')
            )}
            .
          </p>
          <button
            type="button"
            disabled={scanning}
            onClick={() => void useExtensions.getState().scan({ projectId, session })}
            className={button}
          >
            {scanning ? tr('Revisando…', 'Checking…') : tr('Revisar de nuevo', 'Check again')}
          </button>
        </div>
        {counts && (
          <p role="status" className="text-sm">
            {counts.danger > 0 && (
              <span className="mr-3 text-danger">
                {counts.danger}{' '}
                {counts.danger === 1 ? tr('riesgo', 'risk') : tr('riesgos', 'risks')}
              </span>
            )}
            {counts.warning > 0 && (
              <span className="mr-3 text-caution">
                {counts.warning} {tr('para revisar', 'to check')}
              </span>
            )}
            <span className="text-fg/60">
              {counts.danger + counts.warning === 0 && counts.total > 0
                ? tr(
                    `Nada pide atención en ${counts.total} elementos.`,
                    `Nothing asks for attention in ${counts.total} items.`,
                  )
                : tr(`${counts.total} elementos.`, `${counts.total} items.`)}
            </span>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <button
            type="button"
            disabled={!report || vulnsRunning}
            onClick={() => void useExtensions.getState().findVulns()}
            className={button}
          >
            {vulnsRunning
              ? tr('Buscando…', 'Searching…')
              : tr('Buscar vulnerabilidades', 'Search vulnerabilities')}
          </button>
          <span className="min-w-0 flex-1">
            {vulns
              ? tr(
                  `${vulns.checked} paquetes revisados en OSV.dev: ${vulnTotal === 0 ? 'ninguna vulnerabilidad conocida.' : `${vulnTotal} ${vulnTotal === 1 ? 'vulnerabilidad conocida' : 'vulnerabilidades conocidas'}.`}`,
                  `${vulns.checked} packages checked on OSV.dev: ${vulnTotal === 0 ? 'no known vulnerability.' : `${vulnTotal} known ${vulnTotal === 1 ? 'vulnerability' : 'vulnerabilities'}.`}`,
                )
              : tr(
                  'Envía a OSV.dev (de Google) el nombre y la versión de cada paquete. Nada más.',
                  'It sends OSV.dev (by Google) the name and the version of each package. Nothing else.',
                )}
          </span>
        </div>
        {vulnsError && <p className="text-danger select-text">{vulnsError}</p>}
        <label className="flex w-fit items-center gap-2">
          <input
            type="checkbox"
            checked={onlyLook}
            onChange={(event) => setOnlyLook(event.target.checked)}
            className="accent-[var(--term-accent)]"
          />
          {tr('Solo lo que pide atención', 'Only what asks for attention')}
        </label>
      </div>

      <ScrollArea axis="y" frameClassName="min-h-0 flex-1" className="px-3 py-2 text-sm">
        {onWindows() && (
          <AgentTools
            // What the agents have changed: their MCP servers are read again.
            onChanged={() => void useExtensions.getState().scan({ projectId, session })}
          />
        )}
        {error && (
          <p className="text-danger select-text">
            {tr('No se pudo revisar:', 'Could not check:')} {error}
          </p>
        )}
        {!report && !error && (
          <p className="text-fg/60">
            {tr('Revisando lo instalado…', 'Checking what is installed…')}
          </p>
        )}
        {report && (
          <div className="space-y-4">
            <Section
              title={tr('Servidores MCP', 'MCP servers')}
              about={tr(
                'Programas o direcciones que tus agentes usan como herramientas.',
                'Programs or addresses your agents use as tools.',
              )}
              items={report.mcp}
              vulns={vulns}
              onlyLook={onlyLook}
            />
            <Section
              title={tr('Plugins, skills, comandos y hooks', 'Plugins, skills, commands and hooks')}
              about={tr(
                'Lo que añade instrucciones, comandos o servidores a tus agentes.',
                'What adds instructions, commands or servers to your agents.',
              )}
              items={report.plugins}
              vulns={vulns}
              onlyLook={onlyLook}
            />
            <Section
              title={tr('En Terminal_Duck', 'In Terminal_Duck')}
              about={tr(
                'Agentes del menú, programas que la app encontró, fondo y reglas.',
                'Agents of the menu, programs the app found, background and rules.',
              )}
              items={report.app}
              vulns={vulns}
              onlyLook={onlyLook}
            />
            <LibrariesSection
              libraries={report.libraries}
              project={report.project}
              vulns={vulns}
              onlyLook={onlyLook}
            />
            {report.unreadable.length > 0 && (
              <section>
                <h3 className="mb-1 text-xs font-semibold tracking-wide text-fg/60 uppercase">
                  {tr('No se pudieron leer', 'Could not be read')}
                </h3>
                <ul className="space-y-1 text-xs">
                  {report.unreadable.map((file) => (
                    <li key={file.file} className="text-caution select-text">
                      {file.file}: {file.reason}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

/**
 * What Terminal_Duck gives the agents of its terminals, as MCP servers: the
 * browser of the side panel, the background one (BrowserSkynnet, when it
 * is installed) and the other terminals. Only Windows has it. DuckBord has
 * its own switch, in its tab of the side panel.
 */
function AgentTools({ onChanged }: { onChanged: () => void }) {
  const on = useSidePanel((state) => state.agentBrowser);
  const busy = useSidePanel((state) => state.agentsBusy);
  const reports = useSidePanel((state) => state.agentReports);
  const reportsFor = useSidePanel((state) => state.reportsFor);
  const title = tr('Para tus agentes', 'For your agents');
  return (
    <section aria-label={title} className="mb-4 space-y-2">
      <h3 className="text-xs font-semibold tracking-wide text-fg/60 uppercase">{title}</h3>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={busy}
        onClick={() => void useSidePanel.getState().setAgents(!on).then(onChanged)}
        className={`flex w-full items-start gap-3 rounded text-left disabled:opacity-60 ${focusRing}`}
      >
        <span
          aria-hidden="true"
          className={`relative mt-1 h-3.5 w-6 shrink-0 rounded-full transition-colors ${
            on ? 'bg-accent' : 'bg-fg/25'
          }`}
        >
          <span
            className={`absolute top-0.5 size-2.5 rounded-full bg-bg transition-[left] ${
              on ? 'left-3' : 'left-0.5'
            }`}
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block">
            {tr('Agentes: navegadores y terminales', 'Agents: browsers and terminals')}
          </span>
          <span className="block text-xs text-fg/60">
            {on
              ? tr(
                  'Claude Code, Codex, Gemini CLI, OpenCode y Copilot CLI usan el navegador del panel y el de segundo plano (BrowserSkynnet), y hablan con las demás terminales. Pulsa para apagarlo.',
                  'Claude Code, Codex, Gemini CLI, OpenCode and Copilot CLI use the browser of the panel and the background one (BrowserSkynnet), and talk with the other terminals. Press to turn it off.',
                )
              : tr(
                  'Deja que Claude Code, Codex, Gemini CLI, OpenCode y Copilot CLI usen el navegador del panel y el de segundo plano (BrowserSkynnet), y hablen con las demás terminales.',
                  'Lets Claude Code, Codex, Gemini CLI, OpenCode and Copilot CLI use the browser of the panel and the background one (BrowserSkynnet), and talk with the other terminals.',
                )}
          </span>
        </span>
      </button>
      <p className="text-xs text-fg/60">
        {tr(
          'DuckBord tiene su interruptor en su pestaña del panel lateral.',
          'DuckBord has its switch in its tab of the side panel.',
        )}
      </p>
      {reportsFor === 'switch' && reports && (
        <AgentReports
          reports={reports}
          onDone={() => useSidePanel.getState().clearAgentReports()}
          className="text-xs"
        />
      )}
    </section>
  );
}

function Section(props: {
  title: string;
  about: string;
  items: Installed[];
  vulns: VulnReport | null;
  onlyLook: boolean;
}) {
  const shown = props.onlyLook
    ? props.items.filter((item) => needsLook(levelOf(item.warnings, item.id, props.vulns)))
    : props.items;
  return (
    <section aria-label={props.title}>
      <h3 className="text-xs font-semibold tracking-wide text-fg/60 uppercase">
        {props.title} <span className="font-normal">({props.items.length})</span>
      </h3>
      <p className="mb-1 text-xs text-fg/50">{props.about}</p>
      {shown.length === 0 ? (
        <p className="text-xs text-fg/50">
          {props.items.length === 0
            ? tr('Nada instalado.', 'Nothing installed.')
            : tr('Nada pide atención.', 'Nothing asks for attention.')}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {shown.map((item) => (
            <ItemRow key={item.id} item={item} vulns={props.vulns} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 rounded bg-fg/10 px-1.5 py-px text-[0.75em] text-fg/70">
      {children}
    </span>
  );
}

function Findings({ warnings }: { warnings: Finding[] }) {
  if (warnings.length === 0) return null;
  return (
    <ul className="mt-1 space-y-0.5 text-xs">
      {warnings.map((finding, index) => (
        <li key={index} className={`flex gap-1.5 ${TONE[finding.level]}`}>
          <span aria-hidden="true" className="w-3 shrink-0 text-center">
            {MARK[finding.level]}
          </span>
          <span className="sr-only">{say(finding.level)}:</span>
          <span className="min-w-0 select-text">{findingText(finding)}</span>
        </li>
      ))}
    </ul>
  );
}

function Vulns({ ownerId, vulns }: { ownerId: string; vulns: VulnReport | null }) {
  const affected = vulnsOf(vulns, ownerId);
  if (affected.length === 0) return null;
  return (
    <ul className="mt-1 space-y-1 text-xs">
      {affected.map((pkg) => (
        <li key={`${pkg.name}@${pkg.version}`}>
          <span className="text-fg/80 select-text">
            {pkg.name} {pkg.version}
          </span>
          <ul className="mt-0.5 space-y-0.5">
            {pkg.vulns.map((vuln) => {
              const page = vulnPage(vuln.id);
              const level = vulnLevel(vuln);
              return (
                <li key={vuln.id} className={`flex gap-1.5 ${TONE[level]}`}>
                  <span aria-hidden="true" className="w-3 shrink-0 text-center">
                    {MARK[level]}
                  </span>
                  <span className="min-w-0 select-text">
                    {page ? (
                      <button
                        type="button"
                        onClick={() => void openExternal(page)}
                        title={tr(
                          'Abrir en el navegador del sistema',
                          'Open in the browser of the system',
                        )}
                        className={`underline ${focusRing}`}
                      >
                        {vuln.id}
                      </button>
                    ) : (
                      vuln.id
                    )}{' '}
                    ({severityText(vuln.severity)}){vuln.summary && <> · {vuln.summary}</>}
                    {vuln.fixed.length > 0 && (
                      <span className="text-fg/70">
                        {tr(' · Corregida en ', ' · Fixed in ')}
                        {vuln.fixed.join(', ')}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function ItemRow({ item, vulns }: { item: Installed; vulns: VulnReport | null }) {
  const probe = useExtensions((state) => state.probes[item.id]);
  const [asking, setAsking] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);
  const level = levelOf(item.warnings, item.id, vulns);
  const agent = agentName(item.agent);

  return (
    <li
      className={`rounded border px-2 py-1.5 ${
        level === 'danger'
          ? 'border-danger/50'
          : level === 'warning'
            ? 'border-caution/40'
            : 'border-fg/10'
      }`}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="min-w-0 truncate font-medium select-text" title={item.name}>
          {item.name}
        </span>
        {item.version && <span className="text-xs text-fg/50">{item.version}</span>}
        <Chip>{kindText(item.kind)}</Chip>
        {agent && <Chip>{agent}</Chip>}
        {item.scope !== 'app' && <Chip>{scopeText(item.scope)}</Chip>}
        {item.enabled === false && <Chip>{tr('Desactivado', 'Turned off')}</Chip>}
      </div>
      {item.detail && (
        <p
          className={`mt-0.5 truncate text-xs text-fg/70 select-text ${
            item.kind === 'mcp' || item.kind === 'hook' || item.kind === 'agent' ? 'font-mono' : ''
          }`}
          title={item.detail}
        >
          {item.detail}
        </p>
      )}
      {item.invoke && (
        <p className="mt-0.5 truncate text-xs text-fg/70 select-text">
          {tr('Se usa con', 'Used with')}{' '}
          <code className="font-mono text-fg/90">{item.invoke}</code>
        </p>
      )}
      {(item.via || item.source) && (
        <p className="mt-0.5 truncate text-xs text-fg/50 select-text">
          {item.via && <>{tr(`Con ${item.via}`, `With ${item.via}`)}</>}
          {item.via && item.source && ' · '}
          {item.source && <>{tr(`Origen: ${item.source}`, `Source: ${item.source}`)}</>}
        </p>
      )}
      <Findings warnings={item.warnings} />
      <Vulns ownerId={item.id} vulns={vulns} />

      {asking && (
        <div role="alert" className="mt-1.5 rounded bg-fg/5 p-2 text-xs">
          <p className="select-text">{probeWarning(item)}</p>
          <div className="mt-1.5 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setAsking(false);
                void useExtensions.getState().probe(item.id);
              }}
              className={button}
            >
              {tr('Probar', 'Try')}
            </button>
            <button type="button" onClick={() => setAsking(false)} className={button}>
              {tr('Cancelar', 'Cancel')}
            </button>
          </div>
        </div>
      )}
      {probe && (
        <p
          role="status"
          className={`mt-1 text-xs select-text ${
            probe === 'running' ? 'text-fg/60' : probe.ok ? 'text-fg/80' : TONE[probeLevel(probe)]
          }`}
        >
          {probe === 'running' ? tr('Probando…', 'Trying…') : probeText(probe)}
        </p>
      )}
      {revealError && <p className="mt-1 text-xs text-caution">{revealError}</p>}

      <div className="mt-1 flex gap-2">
        {item.can_probe && !asking && probe !== 'running' && (
          <button type="button" onClick={() => setAsking(true)} className={button}>
            {probe ? tr('Probar otra vez', 'Try again') : tr('Probar', 'Try')}
          </button>
        )}
        {(item.file || item.kind === 'program') && (
          <button
            type="button"
            onClick={() =>
              void extensionsReveal(item.id).then(
                () => setRevealError(null),
                (error: unknown) => setRevealError(String(error)),
              )
            }
            title={item.file ?? item.detail ?? undefined}
            className={button}
          >
            {item.kind === 'program'
              ? tr('Mostrar dónde está', 'Show where it is')
              : tr('Mostrar archivo', 'Show file')}
          </button>
        )}
      </div>
    </li>
  );
}

function LibrariesSection(props: {
  libraries: Library[];
  project: string | null;
  vulns: VulnReport | null;
  onlyLook: boolean;
}) {
  const levelOfLibrary = (library: Library) =>
    levelOf(
      [...library.warnings, ...library.direct.flatMap((dep) => dep.warnings)],
      library.id,
      props.vulns,
    );
  const shown = props.onlyLook
    ? props.libraries.filter((library) => needsLook(levelOfLibrary(library)))
    : props.libraries;
  return (
    <section aria-label={tr('Bibliotecas del proyecto', 'Libraries of the project')}>
      <h3 className="text-xs font-semibold tracking-wide text-fg/60 uppercase">
        {tr('Bibliotecas del proyecto', 'Libraries of the project')}{' '}
        <span className="font-normal">({props.libraries.length})</span>
      </h3>
      <p className="mb-1 text-xs text-fg/50">
        {tr(
          'Lo que piden los archivos del proyecto (package.json, Cargo.toml, composer.json…).',
          'What the files of the project ask for (package.json, Cargo.toml, composer.json…).',
        )}
      </p>
      {props.project === null ? (
        <p className="text-xs text-fg/50">
          {tr(
            'Abre una terminal en la carpeta de un proyecto para ver sus bibliotecas.',
            'Open a terminal in the folder of a project to see its libraries.',
          )}
        </p>
      ) : shown.length === 0 ? (
        <p className="text-xs text-fg/50">
          {props.libraries.length === 0
            ? tr('Este proyecto no declara bibliotecas.', 'This project declares no libraries.')
            : tr('Nada pide atención.', 'Nothing asks for attention.')}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {shown.map((library) => (
            <LibraryRow
              key={library.id}
              library={library}
              level={levelOfLibrary(library)}
              vulns={props.vulns}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function LibraryRow({
  library,
  level,
  vulns,
}: {
  library: Library;
  level: Level | null;
  vulns: VulnReport | null;
}) {
  const [all, setAll] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);
  const flagged = library.direct.filter((dep) => dep.warnings.length > 0);
  const listed = all ? library.direct : flagged;
  return (
    <li
      className={`rounded border px-2 py-1.5 ${
        level === 'danger'
          ? 'border-danger/50'
          : level === 'warning'
            ? 'border-caution/40'
            : 'border-fg/10'
      }`}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="min-w-0 truncate font-medium select-text">{library.file}</span>
        <Chip>{library.ecosystem}</Chip>
        <span className="text-xs text-fg/60">
          {library.direct.length}{' '}
          {tr(library.direct.length === 1 ? 'directa' : 'directas', 'direct')}
          {library.total > 0 && tr(` · ${library.total} en total`, ` · ${library.total} in all`)}
        </span>
      </div>
      <Findings warnings={library.warnings} />
      <Vulns ownerId={library.id} vulns={vulns} />
      {listed.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-xs">
          {listed.map((dep) => (
            <li key={`${dep.name}-${dep.dev}`}>
              <span className="font-mono text-fg/80 select-text">{dep.name}</span>
              <span className="text-fg/50 select-text">
                {' '}
                {dep.version ?? dep.declared ?? ''}
                {dep.dev && tr(' · solo para desarrollar', ' · only for development')}
              </span>
              <Findings warnings={dep.warnings} />
            </li>
          ))}
        </ul>
      )}
      {revealError && <p className="mt-1 text-xs text-caution">{revealError}</p>}
      <div className="mt-1 flex gap-2">
        {library.direct.length > flagged.length && (
          <button type="button" onClick={() => setAll(!all)} className={button}>
            {all
              ? tr('Ver solo las que piden atención', 'See only those that ask for attention')
              : tr(`Ver las ${library.direct.length}`, `See the ${library.direct.length}`)}
          </button>
        )}
        <button
          type="button"
          onClick={() =>
            void extensionsReveal(library.id).then(
              () => setRevealError(null),
              (error: unknown) => setRevealError(String(error)),
            )
          }
          className={button}
        >
          {tr('Mostrar archivo', 'Show file')}
        </button>
      </div>
    </li>
  );
}
