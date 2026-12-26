import { useEffect, useState, type ReactNode } from 'react';
import {
  extensionsReveal,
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
import { ScrollArea } from './ScrollArea';

const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent';
const button = `shrink-0 rounded border border-fg/20 px-2 py-0.5 text-xs hover:bg-fg/10 disabled:opacity-50 ${focusRing}`;

const TONE: Record<Level, string> = {
  danger: 'text-danger',
  warning: 'text-caution',
  info: 'text-fg/60',
};
const MARK: Record<Level, string> = { danger: '!', warning: '▲', info: 'i' };
const SAY: Record<Level, string> = { danger: 'Riesgo', warning: 'Revisar', info: 'Nota' };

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
            Lo que instalaste de terceros
            {report?.project ? (
              <>
                {' '}
                para <span className="text-fg/90 select-text">{report.project}</span> y para todos
                tus proyectos
              </>
            ) : (
              ' para todos tus proyectos'
            )}
            .
          </p>
          <button
            type="button"
            disabled={scanning}
            onClick={() => void useExtensions.getState().scan({ projectId, session })}
            className={button}
          >
            {scanning ? 'Revisando…' : 'Revisar de nuevo'}
          </button>
        </div>
        {counts && (
          <p role="status" className="text-sm">
            {counts.danger > 0 && (
              <span className="mr-3 text-danger">
                {counts.danger} {counts.danger === 1 ? 'riesgo' : 'riesgos'}
              </span>
            )}
            {counts.warning > 0 && (
              <span className="mr-3 text-caution">{counts.warning} para revisar</span>
            )}
            <span className="text-fg/60">
              {counts.danger + counts.warning === 0 && counts.total > 0
                ? `Nada pide atención en ${counts.total} elementos.`
                : `${counts.total} elementos.`}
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
            {vulnsRunning ? 'Buscando…' : 'Buscar vulnerabilidades'}
          </button>
          <span className="min-w-0 flex-1">
            {vulns
              ? `${vulns.checked} paquetes revisados en OSV.dev: ${
                  vulnTotal === 0
                    ? 'ninguna vulnerabilidad conocida.'
                    : `${vulnTotal} ${vulnTotal === 1 ? 'vulnerabilidad conocida' : 'vulnerabilidades conocidas'}.`
                }`
              : 'Envía a OSV.dev (de Google) el nombre y la versión de cada paquete. Nada más.'}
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
          Solo lo que pide atención
        </label>
      </div>

      <ScrollArea axis="y" frameClassName="min-h-0 flex-1" className="px-3 py-2 text-sm">
        {error && <p className="text-danger select-text">No se pudo revisar: {error}</p>}
        {!report && !error && <p className="text-fg/60">Revisando lo instalado…</p>}
        {report && (
          <div className="space-y-4">
            <Section
              title="Servidores MCP"
              about="Programas o direcciones que tus agentes usan como herramientas."
              items={report.mcp}
              vulns={vulns}
              onlyLook={onlyLook}
            />
            <Section
              title="Plugins, skills, comandos y hooks"
              about="Lo que añade instrucciones, comandos o servidores a tus agentes."
              items={report.plugins}
              vulns={vulns}
              onlyLook={onlyLook}
            />
            <Section
              title="En Terminal_Duck"
              about="Agentes del menú, programas que la app encontró, fondo y reglas."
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
                  No se pudieron leer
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
          {props.items.length === 0 ? 'Nada instalado.' : 'Nada pide atención.'}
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
          <span className="sr-only">{SAY[finding.level]}:</span>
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
                        title="Abrir en el navegador del sistema"
                        className={`underline ${focusRing}`}
                      >
                        {vuln.id}
                      </button>
                    ) : (
                      vuln.id
                    )}{' '}
                    ({severityText(vuln.severity)}){vuln.summary && <> · {vuln.summary}</>}
                    {vuln.fixed.length > 0 && (
                      <span className="text-fg/70"> · Corregida en {vuln.fixed.join(', ')}</span>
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
        {item.enabled === false && <Chip>Desactivado</Chip>}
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
          Se usa con <code className="font-mono text-fg/90">{item.invoke}</code>
        </p>
      )}
      {(item.via || item.source) && (
        <p className="mt-0.5 truncate text-xs text-fg/50 select-text">
          {item.via && <>Con {item.via}</>}
          {item.via && item.source && ' · '}
          {item.source && <>Origen: {item.source}</>}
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
              Probar
            </button>
            <button type="button" onClick={() => setAsking(false)} className={button}>
              Cancelar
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
          {probe === 'running' ? 'Probando…' : probeText(probe)}
        </p>
      )}
      {revealError && <p className="mt-1 text-xs text-caution">{revealError}</p>}

      <div className="mt-1 flex gap-2">
        {item.can_probe && !asking && probe !== 'running' && (
          <button type="button" onClick={() => setAsking(true)} className={button}>
            {probe ? 'Probar otra vez' : 'Probar'}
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
            {item.kind === 'program' ? 'Mostrar dónde está' : 'Mostrar archivo'}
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
    <section aria-label="Bibliotecas del proyecto">
      <h3 className="text-xs font-semibold tracking-wide text-fg/60 uppercase">
        Bibliotecas del proyecto <span className="font-normal">({props.libraries.length})</span>
      </h3>
      <p className="mb-1 text-xs text-fg/50">
        Lo que piden los archivos del proyecto (package.json, Cargo.toml, composer.json…).
      </p>
      {props.project === null ? (
        <p className="text-xs text-fg/50">
          Abre una terminal en la carpeta de un proyecto para ver sus bibliotecas.
        </p>
      ) : shown.length === 0 ? (
        <p className="text-xs text-fg/50">
          {props.libraries.length === 0
            ? 'Este proyecto no declara bibliotecas.'
            : 'Nada pide atención.'}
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
          {library.direct.length} {library.direct.length === 1 ? 'directa' : 'directas'}
          {library.total > 0 && ` · ${library.total} en total`}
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
                {dep.dev && ' · solo para desarrollar'}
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
            {all ? 'Ver solo las que piden atención' : `Ver las ${library.direct.length}`}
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
          Mostrar archivo
        </button>
      </div>
    </li>
  );
}
