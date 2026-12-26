import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import {
  agentBrowserSet,
  browserCloseTab,
  browserGo,
  browserNewTab,
  browserPlace,
  browserStep,
  browserStopAgent,
  browserTabs,
  browserView,
  codeRead,
  codeUnwatch,
  codeWatch,
  onBrowserReveal,
  onBrowserTabs,
  onCodeChanged,
  onWindows,
  type AgentReport,
  type BrowserTab,
} from '../ipc';
import { panelTextSize } from '../stores/settings';
import { useSessions } from '../stores/sessions';
import { useTabs } from '../stores/tabs';
import {
  changedLines,
  panelWidthIn,
  tabTitle,
  useSidePanel,
  type CodeFile,
} from '../stores/sidePanel';
import { DuckbordView } from './DuckbordView';
import { ExtensionsView } from './ExtensionsView';

/** How often the folder of the terminal in front is asked for: the shell may have moved. */
const WATCH_EVERY_MS = 3000;
/** How long a file must be quiet before it is read again: a save comes in several events. */
const READ_AFTER_MS = 150;

const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent';

interface SidePanelProps {
  /** The terminal in front: the code tab watches its folder. */
  activeId: number | null;
  /** Something of the window is on top (the help): the browser hides, or it would cover it. */
  covered: boolean;
  fontFamily?: string;
  fontSize?: number;
  /** Opens a terminal with the project's agent ready to work on a card of DuckBord. */
  onWork: (board: string, card: string, web: boolean) => void;
}

/**
 * The panel at the right of the terminals. Always mounted, so an agent that
 * opens a tab of the browser opens the panel too; it draws nothing while
 * closed.
 */
export function SidePanel({ activeId, covered, fontFamily, fontSize, onWork }: SidePanelProps) {
  const panel = useSidePanel();
  // The app knows the terminal by its shell session.
  const session = useSessions((state) =>
    activeId === null ? null : (state.byTab[activeId] ?? null),
  );
  // With no terminal open, the project on screen.
  const projectId = useTabs((state) => {
    const active = state.tabs.find((tab) => tab.id === activeId);
    if (active) return active.projectId;
    const group = state.sets.find((item) => item.id === state.activeProjectId);
    return group ? group.projectId : state.activeProjectId;
  });
  const windows = onWindows();
  const [folder, setFolder] = useState<string | null>(null);
  const [reports, setReports] = useState<AgentReport[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState(() => window.innerWidth);

  useEffect(() => {
    const measure = () => setRoom(window.innerWidth);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // What the app says about the browser and the files.
  useEffect(() => {
    const state = useSidePanel.getState;
    const stops = [
      onCodeChanged((change) => state().addChange(change)),
      ...(windows
        ? [
            onBrowserTabs((tabs) => state().setTabs(tabs)),
            onBrowserReveal((id) => {
              state().setOpen(true);
              state().setView(id);
            }),
          ]
        : []),
    ];
    if (windows) {
      void browserTabs();
      // On from an earlier run: the pipe opens again. Agents were told then.
      if (state().agentBrowser) {
        void agentBrowserSet(true, false).catch(() => state().setAgentBrowser(false));
      }
    }
    return () => stops.forEach((stop) => void stop.then((unlisten) => unlisten()));
  }, [windows]);

  // The folder of the terminal in front, asked for again now and then.
  useEffect(() => {
    if (!panel.open || session === null) {
      void codeUnwatch();
      return;
    }
    let current: string | null | undefined;
    const ask = () =>
      void codeWatch(session)
        .then((watched) => {
          if (watched !== current) {
            if (current !== undefined) useSidePanel.getState().clearFiles();
            current = watched;
            setFolder(watched);
          }
        })
        .catch(() => setFolder(null));
    ask();
    const timer = window.setInterval(ask, WATCH_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [panel.open, session]);

  // The browser shows only while its tab is in front and nothing covers it.
  const shownTab = typeof panel.view === 'number' ? panel.view : null;
  useEffect(() => {
    if (!windows) return;
    void browserView(panel.open && shownTab !== null && !covered, shownTab);
  }, [windows, panel.open, shownTab, covered]);

  if (!panel.open) return null;

  const font: CSSProperties =
    fontFamily && fontSize ? { fontFamily, fontSize: panelTextSize(fontSize) } : {};
  const tab = panel.tabs.find((each) => each.id === shownTab) ?? null;

  const toggleAgents = () => {
    const on = !panel.agentBrowser;
    setBusy(true);
    agentBrowserSet(on, true)
      .then((done) => {
        panel.setAgentBrowser(on);
        setReports(done.length > 0 ? done : null);
      })
      .catch((error: unknown) => {
        panel.setAgentBrowser(false);
        setReports([{ agent: 'Navegador para agentes', done: false, note: String(error) }]);
      })
      .finally(() => setBusy(false));
  };

  return (
    <aside
      aria-label="Panel lateral"
      style={{ ...font, width: panelWidthIn(panel.width, room) }}
      className="flex h-full shrink-0 flex-col border-l border-fg/10 bg-fg/[0.03]"
    >
      <div
        role="tablist"
        aria-label="Pestañas del panel"
        className="flex h-9 shrink-0 border-b border-fg/10"
      >
        <div className="flex min-w-0 flex-1 overflow-x-auto">
          <PanelTab
            label="Código"
            selected={panel.view === 'code'}
            onSelect={() => panel.setView('code')}
          />
          <PanelTab
            label="DuckBord"
            selected={panel.view === 'duckbord'}
            onSelect={() => panel.setView('duckbord')}
          />
          <PanelTab
            label="Extensiones"
            selected={panel.view === 'extensions'}
            onSelect={() => panel.setView('extensions')}
          />
          {panel.tabs.map((each) => (
            <PanelTab
              key={each.id}
              label={tabTitle(each)}
              colour={each.agent && !each.taken ? each.agent.colour : undefined}
              busy={each.loading}
              selected={panel.view === each.id}
              onSelect={() => panel.setView(each.id)}
              onClose={() => void browserCloseTab(each.id)}
            />
          ))}
          {windows && (
            <button
              type="button"
              aria-label="Pestaña nueva del navegador"
              title="Pestaña nueva del navegador"
              onClick={() =>
                void browserNewTab().then(
                  (id) => panel.setView(id),
                  () => undefined,
                )
              }
              className={`w-9 shrink-0 text-lg text-fg/60 hover:bg-fg/10 hover:text-fg ${focusRing}`}
            >
              +
            </button>
          )}
        </div>
        {windows && (
          <button
            type="button"
            role="switch"
            aria-checked={panel.agentBrowser}
            disabled={busy}
            onClick={toggleAgents}
            title={
              panel.agentBrowser
                ? 'Los agentes de las terminales pueden usar este navegador. Pulsa para apagarlo.'
                : 'Deja que Claude Code, Gemini CLI, OpenCode y Copilot CLI usen este navegador.'
            }
            className={`flex shrink-0 items-center gap-2 border-l border-fg/10 px-2 text-xs hover:bg-fg/10 ${focusRing}`}
          >
            <span
              aria-hidden="true"
              className={`relative h-3.5 w-6 rounded-full transition-colors ${
                panel.agentBrowser ? 'bg-accent' : 'bg-fg/25'
              }`}
            >
              <span
                className={`absolute top-0.5 size-2.5 rounded-full bg-bg transition-[left] ${
                  panel.agentBrowser ? 'left-3' : 'left-0.5'
                }`}
              />
            </span>
            Agentes
          </button>
        )}
        <button
          type="button"
          aria-label="Cerrar el panel"
          title="Cerrar el panel"
          onClick={() => panel.setOpen(false)}
          className={`w-9 shrink-0 border-l border-fg/10 text-fg/60 hover:bg-fg/10 hover:text-fg ${focusRing}`}
        >
          ×
        </button>
      </div>

      {reports && (
        <div role="status" className="shrink-0 border-b border-fg/10 px-3 py-2 text-xs select-text">
          <ul className="space-y-1">
            {reports.map((report, index) => (
              <li key={index} className={report.done ? 'text-fg/80' : 'text-fg'}>
                {report.done ? '✓' : '!'} <b className="font-semibold">{report.agent}</b>:{' '}
                {report.note}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setReports(null)}
            className={`mt-1 underline ${focusRing}`}
          >
            Entendido
          </button>
        </div>
      )}

      {tab ? (
        <BrowserView key={tab.id} tab={tab} covered={covered} />
      ) : panel.view === 'duckbord' ? (
        // Another project, another board: it starts again.
        <DuckbordView
          key={projectId ?? ''}
          projectId={projectId}
          windows={windows}
          covered={covered}
          onWork={onWork}
        />
      ) : panel.view === 'extensions' ? (
        <ExtensionsView projectId={projectId} session={session} />
      ) : (
        <CodeView
          folder={session === null ? null : folder}
          windows={windows}
          agentBrowser={panel.agentBrowser}
        />
      )}
    </aside>
  );
}

function PanelTab(props: {
  label: string;
  selected: boolean;
  onSelect: () => void;
  onClose?: () => void;
  /** The colour of the agent driving it. */
  colour?: string;
  busy?: boolean;
}) {
  return (
    <div
      className={`group flex max-w-48 min-w-0 shrink-0 items-center border-r border-fg/10 ${
        props.selected ? 'bg-fg/10 text-fg' : 'text-fg/60 hover:bg-fg/5'
      }`}
    >
      <button
        type="button"
        role="tab"
        aria-selected={props.selected}
        onClick={props.onSelect}
        title={props.label}
        className={`flex h-full min-w-0 items-center gap-1.5 px-3 text-sm ${focusRing}`}
      >
        {props.colour && (
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: props.colour }}
          />
        )}
        <span className={`truncate ${props.busy ? 'opacity-70' : ''}`}>{props.label}</span>
      </button>
      {props.onClose && (
        <button
          type="button"
          aria-label={`Cerrar ${props.label}`}
          onClick={props.onClose}
          className={`mr-1 grid size-5 shrink-0 place-items-center rounded text-fg/50 hover:bg-fg/15 hover:text-fg ${focusRing}`}
        >
          ×
        </button>
      )}
    </div>
  );
}

/** A tab of the browser: its bar, and the room the page is drawn in by the app. */
function BrowserView({ tab, covered }: { tab: BrowserTab; covered: boolean }) {
  const room = useRef<HTMLDivElement>(null);
  // What the user is typing in the address bar; `null` shows where the tab is.
  const [typed, setTyped] = useState<string | null>(null);
  const address = typed ?? (tab.url === 'about:blank' ? '' : tab.url);

  // The page is a web view of its own, laid over this room.
  useLayoutEffect(() => {
    const element = room.current;
    if (!element) return;
    const send = () => {
      const box = element.getBoundingClientRect();
      void browserPlace({ x: box.left, y: box.top, width: box.width, height: box.height });
    };
    send();
    const observer = new ResizeObserver(send);
    observer.observe(element);
    window.addEventListener('resize', send);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', send);
    };
  }, [covered]);

  const agent = tab.agent;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form
        className="flex h-9 shrink-0 items-center gap-1 border-b border-fg/10 px-1"
        onSubmit={(event) => {
          event.preventDefault();
          if (address.trim()) void browserGo(tab.id, address).catch(() => undefined);
          setTyped(null);
          (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        <BarButton label="Atrás" onClick={() => void browserStep(tab.id, -1)} glyph="←" />
        <BarButton label="Adelante" onClick={() => void browserStep(tab.id, 1)} glyph="→" />
        <BarButton label="Volver a cargar" onClick={() => void browserStep(tab.id, 0)} glyph="↻" />
        <input
          aria-label="Dirección o búsqueda"
          value={address}
          placeholder="Escribe una dirección o lo que quieras buscar"
          spellCheck={false}
          onFocus={(event) => {
            setTyped(address);
            event.currentTarget.select();
          }}
          onBlur={() => setTyped(null)}
          onChange={(event) => setTyped(event.target.value)}
          className="h-7 min-w-0 flex-1 rounded border border-fg/15 bg-transparent px-2 text-sm outline-none focus:border-accent"
        />
      </form>
      {agent && (
        <div
          role="status"
          className="flex shrink-0 items-center gap-2 border-b border-fg/10 px-3 py-1.5 text-xs"
        >
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: agent.colour }}
          />
          <span className="min-w-0 flex-1 truncate">
            {tab.taken ? (
              <>Detuviste a {agent.name}. La pestaña es tuya.</>
            ) : (
              <>
                <b className="font-semibold">{agent.name}</b> usa el navegador
                {agent.doing && <> · {agent.doing}</>}
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => void browserStopAgent(tab.id, !tab.taken)}
            className={`shrink-0 rounded border border-fg/20 px-2 py-0.5 hover:bg-fg/10 ${focusRing}`}
          >
            {tab.taken ? 'Dejar que siga' : 'Detener'}
          </button>
        </div>
      )}
      <div ref={room} className="min-h-0 flex-1 bg-white/90" />
    </div>
  );
}

function BarButton({
  label,
  glyph,
  onClick,
}: {
  label: string;
  glyph: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid size-7 shrink-0 place-items-center rounded text-fg/70 hover:bg-fg/10 hover:text-fg ${focusRing}`}
    >
      {glyph}
    </button>
  );
}

/** The files that changed in the folder of the terminal in front, and the one picked. */
function CodeView({
  folder,
  windows,
  agentBrowser,
}: {
  folder: string | null;
  windows: boolean;
  agentBrowser: boolean;
}) {
  const files = useSidePanel((state) => state.files);
  const picked = useSidePanel((state) => state.picked);
  const pick = useSidePanel((state) => state.pick);
  const shown: CodeFile | undefined =
    files.find((file) => file.id === picked) ?? (picked === null ? files[0] : undefined);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-fg/10 px-3 py-2 text-xs text-fg/60">
        {folder ? (
          <>
            Cambios en <span className="text-fg/80 select-text">{folder}</span>
          </>
        ) : (
          'La terminal en uso no está en una carpeta de este equipo.'
        )}
      </div>
      {files.length > 0 && (
        <ul
          aria-label="Archivos que cambiaron"
          className="max-h-[30%] shrink-0 overflow-y-auto border-b border-fg/10 py-1"
        >
          {files.map((file) => (
            <li key={file.id}>
              <button
                type="button"
                aria-current={file.id === shown?.id}
                onClick={() => pick(file.id === picked ? null : file.id)}
                title={file.path}
                className={`block w-full truncate px-3 py-0.5 text-left text-sm [direction:rtl] ${
                  file.id === shown?.id ? 'bg-fg/10 text-fg' : 'text-fg/70 hover:bg-fg/5'
                } ${file.removed ? 'line-through opacity-60' : ''} ${focusRing}`}
              >
                <bdi>{file.path}</bdi>
              </button>
            </li>
          ))}
        </ul>
      )}
      {shown && !shown.removed ? (
        <CodeFileView key={shown.id} file={shown} following={picked === null} />
      ) : (
        <div className="grid flex-1 place-items-center p-6 text-center text-sm text-fg/60">
          <div className="max-w-[44ch] space-y-3">
            <p>
              {shown?.removed
                ? 'Ese archivo se borró.'
                : 'Aquí aparece el código que el agente de la terminal escribe, con lo que cambió resaltado.'}
            </p>
            {windows && !agentBrowser && (
              <p>
                Con <b className="font-semibold">Agentes</b> encendido, Claude Code, Gemini CLI,
                OpenCode y Copilot CLI pueden abrir páginas en pestañas de este panel y verás su
                puntero.
              </p>
            )}
            {!windows && <p>El navegador del panel funciona solo en Windows por ahora.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/** One file, with its lines numbered and the ones that changed last marked. */
function CodeFileView({ file, following }: { file: CodeFile; following: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [changed, setChanged] = useState<{ from: number; to: number } | null>(null);
  const before = useRef<string | null>(null);
  const firstChanged = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      codeRead(file.id)
        .then((now) => {
          setChanged(changedLines(before.current, now));
          before.current = now;
          setText(now);
          setProblem(null);
        })
        .catch((error: unknown) => setProblem(String(error)));
    }, READ_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [file.id, file.at]);

  useEffect(() => {
    if (changed && following) firstChanged.current?.scrollIntoView({ block: 'center' });
  }, [changed, following]);

  if (problem) return <p className="p-4 text-sm text-fg/60">No se puede mostrar: {problem}</p>;
  if (text === null) return <div className="flex-1" />;
  const lines = text.split('\n');
  const digits = String(lines.length).length;
  return (
    <div className="min-h-0 flex-1 overflow-auto font-mono text-[0.85em] leading-snug select-text">
      <div className="sticky top-0 border-b border-fg/10 bg-bg px-3 py-1 font-sans text-xs text-fg/70">
        {file.path}
      </div>
      <pre className="py-1">
        {lines.map((line, index) => {
          const number = index + 1;
          const marked = changed !== null && number >= changed.from && number <= changed.to;
          return (
            <div
              key={index}
              ref={changed?.from === number ? firstChanged : undefined}
              className={`flex ${marked ? 'bg-accent/15' : ''}`}
            >
              <span
                aria-hidden="true"
                className="shrink-0 pr-3 pl-2 text-right text-fg/35 select-none"
                style={{ width: `${digits + 2}ch` }}
              >
                {number}
              </span>
              <span className="pr-3 whitespace-pre">{line || ' '}</span>
            </div>
          );
        })}
      </pre>
    </div>
  );
}
