import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { useEffect, useState, type ReactNode } from 'react';
import type { Installed, Probe } from '../ipc';
import { commandsByAgent, promptsHint, toolsOf, type AgentCommands } from '../stores/agentCommands';
import { kindText, sameTarget, scopeText, useExtensions } from '../stores/extensions';
import { useSessions } from '../stores/sessions';
import { useTabs } from '../stores/tabs';
import { tr } from '../i18n';

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';
const button = `shrink-0 rounded border border-fg/20 px-2 py-0.5 text-xs hover:bg-fg/10 disabled:opacity-50 ${focusRing}`;

interface HelpCommandsProps {
  /** The terminal in use: the skills, commands and servers of its project count too. */
  activeId: number | null;
  /** Closes the guide and shows the «Extensiones» tab, where a server is tried. */
  onOpenExtensions: () => void;
}

/**
 * The live part of the «Comandos de skills y MCP» topic: each agent's own
 * commands and, under them, the skills, commands and MCP servers found on
 * this machine, with what to type. Reads files only, as the «Extensiones»
 * tab does when it shows; nothing is started from here.
 */
export function HelpCommands({ activeId, onOpenExtensions }: HelpCommandsProps) {
  const session = useSessions((state) =>
    activeId === null ? null : (state.byTab[activeId] ?? null),
  );
  const projectId = useTabs((state) =>
    activeId === null ? null : (state.tabs.find((tab) => tab.id === activeId)?.projectId ?? null),
  );
  const report = useExtensions((state) => state.report);
  const scanning = useExtensions((state) => state.scanning);
  const error = useExtensions((state) => state.error);
  const probes = useExtensions((state) => state.probes);
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState<string | null>(null);

  // Reading files only: it happens on its own when the topic shows.
  useEffect(() => {
    const state = useExtensions.getState();
    const target = { projectId, session };
    if (!sameTarget(state.target, target) || (!state.report && !state.scanning)) {
      void state.scan(target);
    }
  }, [projectId, session]);

  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopied(null), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = (text: string) => {
    void writeText(text).then(
      () => setCopied(text),
      () => setCopied(null),
    );
  };
  const groups = commandsByAgent(report, query);

  return (
    <div className="mt-5 space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={tr(
            'Buscar un comando, una skill o un servidor',
            'Search a command, a skill or a server',
          )}
          aria-label={tr(
            'Buscar comandos, skills y servidores',
            'Search commands, skills and servers',
          )}
          className={`min-w-0 flex-1 rounded border border-fg/20 bg-transparent px-2 py-1 ${focusRing}`}
        />
        <button
          type="button"
          disabled={scanning}
          onClick={() => void useExtensions.getState().scan({ projectId, session })}
          className={button}
        >
          {scanning ? tr('Leyendo…', 'Reading…') : tr('Volver a leer', 'Read again')}
        </button>
        <button type="button" onClick={onOpenExtensions} className={button}>
          {tr('Abrir Extensiones', 'Open Extensions')}
        </button>
      </div>
      {report?.project && (
        <p className="text-xs text-fg/60">
          {tr('Con los del proyecto', 'With those of the project')}{' '}
          <span className="font-mono">{report.project}</span>.
        </p>
      )}
      {error && (
        <p className="text-xs text-caution">
          {tr('No se pudieron leer:', 'Could not be read:')} {error}
        </p>
      )}
      {groups.length === 0 && (
        <p className="text-fg/60">
          {tr(`Nada coincide con «${query.trim()}».`, `Nothing matches «${query.trim()}».`)}
        </p>
      )}
      {groups.map((group) => (
        <AgentSection
          key={group.agent}
          group={group}
          read={report !== null}
          searching={query.trim() !== ''}
          probes={probes}
          copied={copied}
          onCopy={copy}
        />
      ))}
    </div>
  );
}

function AgentSection(props: {
  group: AgentCommands;
  /** Whether the files were read: else only the agent's own commands are known. */
  read: boolean;
  searching: boolean;
  probes: Record<string, Probe | 'running'>;
  copied: string | null;
  onCopy: (text: string) => void;
}) {
  const { group, read, searching, probes, copied, onCopy } = props;
  const mine = group.callable.length + group.bySelf.length + group.servers.length;

  return (
    <section aria-labelledby={`commands-${group.agent}`} className="space-y-2">
      <h4 id={`commands-${group.agent}`} className="border-b border-fg/10 pb-1 font-semibold">
        {group.name}
      </h4>

      {group.builtins.length > 0 && (
        <Part title={tr('Del agente', 'Of the agent')}>
          {group.builtins.map((one) => (
            <li key={one.command} className="flex items-baseline gap-3">
              <Code>{one.command}</Code>
              <span className="min-w-0 flex-1 text-fg/85">{one.text}</span>
            </li>
          ))}
        </Part>
      )}

      {group.callable.length > 0 && (
        <Part title={tr('Tus skills y comandos', 'Your skills and commands')}>
          {group.callable.map((item) => (
            <li key={item.id} className="flex items-baseline gap-3">
              <Code>{item.invoke}</Code>
              <span className="min-w-0 flex-1">
                {item.detail && <span className="block text-fg/85">{item.detail}</span>}
                <About item={item} />
              </span>
              <button type="button" onClick={() => onCopy(item.invoke!)} className={button}>
                {copied === item.invoke ? tr('Copiado', 'Copied') : tr('Copiar', 'Copy')}
              </button>
            </li>
          ))}
        </Part>
      )}

      {group.bySelf.length > 0 && (
        <Part
          title={tr(
            'Skills que el agente usa solo, cuando la tarea encaja',
            'Skills the agent uses by itself, when the task fits',
          )}
        >
          {group.bySelf.map((item) => (
            <li key={item.id} className="flex items-baseline gap-3">
              <span className="shrink-0 font-mono text-xs text-fg/90">{item.name}</span>
              <span className="min-w-0 flex-1">
                {item.detail && <span className="block text-fg/85">{item.detail}</span>}
                <About item={item} />
              </span>
            </li>
          ))}
        </Part>
      )}

      {group.servers.length > 0 && (
        <Part title={tr('Servidores MCP', 'MCP servers')}>
          {group.servers.map((item) => {
            const hint = promptsHint(item);
            const tools = toolsOf(probes[item.id]);
            return (
              <li key={item.id} className="flex items-baseline gap-3">
                <span className="shrink-0 font-mono text-xs text-fg/90">{item.name}</span>
                <span className="min-w-0 flex-1 text-fg/85">
                  {hint && (
                    <span className="block">
                      {tr('Sus prompts, en el menú de /:', 'Its prompts, in the / menu:')}{' '}
                      <Code>{`${hint}prompt`}</Code>
                    </span>
                  )}
                  {tools ? (
                    <span className="block">
                      {tools.length === 0
                        ? tr('Respondió sin herramientas.', 'It answered with no tools.')
                        : tr(`Herramientas: ${tools.join(', ')}.`, `Tools: ${tools.join(', ')}.`)}
                    </span>
                  ) : (
                    <span className="block text-fg/60">
                      {tr(
                        'El agente usa sus herramientas solo. «Probar», en Extensiones, las lista.',
                        'The agent uses its tools by itself. «Try», in Extensions, lists them.',
                      )}
                    </span>
                  )}
                  <About item={item} />
                </span>
              </li>
            );
          })}
        </Part>
      )}

      {read && !searching && mine === 0 && (
        <p className="text-xs text-fg/60">
          {tr(
            `No hay skills, comandos ni servidores MCP tuyos para ${group.name} en este equipo.`,
            `There are no skills, commands or MCP servers of yours for ${group.name} on this computer.`,
          )}
        </p>
      )}
    </section>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h5 className="mb-1 text-xs font-semibold tracking-wide text-fg/60 uppercase">{title}</h5>
      <ul className="space-y-1.5">{children}</ul>
    </div>
  );
}

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="shrink-0 rounded border border-fg/20 bg-fg/5 px-1.5 py-0.5 font-mono text-xs break-all select-text">
      {children}
    </code>
  );
}

/** Where it comes from, in small letters: its kind, who it applies to, its plugin. */
function About({ item }: { item: Installed }) {
  const parts = [
    item.kind === 'mcp' ? null : kindText(item.kind),
    scopeText(item.scope),
    item.via ? tr(`con ${item.via}`, `with ${item.via}`) : null,
    item.enabled === false ? tr('desactivado', 'turned off') : null,
  ].filter(Boolean);
  return <span className="block text-xs text-fg/50">{parts.join(' · ')}</span>;
}
