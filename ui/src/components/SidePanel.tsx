import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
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
  onSkynnetPointer,
  onSkynnetSteps,
  onSkynnetTabs,
  onWindows,
  skynnetTabs,
  type AgentReport,
  type BrowserTab,
} from '../ipc';
import { panelTextSize } from '../stores/settings';
import { highlight, languageOf, type TokenKind } from '../stores/codeSyntax';
import { useSessions } from '../stores/sessions';
import { useTabs } from '../stores/tabs';
import {
  changedLines,
  isBrowserView,
  panelWidthIn,
  tabTitle,
  useSidePanel,
  type CodeFile,
} from '../stores/sidePanel';
import { useAttention } from '../stores/attention';
import { atWork, useSkynnet } from '../stores/skynnet';
import { backgroundSteps, panelSteps, terminalSteps, useSteps } from '../stores/steps';
import { useActivity } from '../stores/tabNames';
import { DuckbordView } from './DuckbordView';
import { PixelIcon } from './PixelIcon';
import type { PixelIconName } from '../stores/pixelIcons';
import { SkynnetView } from './SkynnetView';
import { tr } from '../i18n';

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
  // An agent browses in the background: its tab, or the button of the panel, says so.
  const agentColour = useSkynnet((state) => atWork(state.tabs)?.agent.colour);
  const windows = onWindows();
  const [folder, setFolder] = useState<string | null>(null);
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
            onBrowserTabs((tabs) => {
              useSteps.getState().add(panelSteps(state().tabs, tabs.tabs, Date.now()));
              state().setTabs(tabs);
            }),
            onBrowserReveal((id) => {
              state().setOpen(true);
              state().setView(id);
            }),
            // These only fill their tab: the user goes to it, or not.
            onSkynnetTabs((tabs) => useSkynnet.getState().setTabs(tabs)),
            onSkynnetPointer((pointer) => useSkynnet.getState().movePointer(pointer)),
            onSkynnetSteps((steps) => useSteps.getState().add(backgroundSteps(steps))),
          ]
        : []),
    ];
    if (windows) {
      void browserTabs();
      void skynnetTabs();
      // On from an earlier run: the pipe opens again. Agents were told then.
      if (state().agentBrowser) {
        void agentBrowserSet(true, false).catch(() => state().setAgentBrowser(false));
      }
    }
    return () => stops.forEach((stop) => void stop.then((unlisten) => unlisten()));
  }, [windows]);

  // What every terminal begins to do goes to the list under the page.
  useEffect(
    () =>
      useActivity.subscribe((now, before) =>
        useSteps
          .getState()
          .add(
            terminalSteps(
              before.byTab,
              now.byTab,
              useTabs.getState().tabs,
              useAttention.getState().agents,
              Date.now(),
            ),
          ),
      ),
    [],
  );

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

  return (
    <aside
      aria-label={tr('Panel lateral', 'Side panel')}
      style={{ ...font, width: panelWidthIn(panel.width, room) }}
      className="flex h-full shrink-0 flex-col border-l border-fg/10 bg-fg/[0.03]"
    >
      <div
        role="tablist"
        aria-label={tr('Pestañas del panel', 'Tabs of the panel')}
        className="flex h-9 shrink-0 border-b border-fg/10"
      >
        <div className="flex min-w-0 flex-1 overflow-x-auto">
          <PanelTab
            label={tr('Código', 'Code')}
            selected={panel.view === 'code'}
            onSelect={() => panel.setView('code')}
          />
          {windows && (
            <PanelTab
              label={tr('Navegador', 'Browser')}
              colour={agentColour}
              selected={isBrowserView(panel.view)}
              onSelect={() =>
                panel.setView(
                  // Back to the page it showed last, while it is still there.
                  panel.tabs.some((each) => each.id === panel.lastBrowser)
                    ? panel.lastBrowser
                    : 'background',
                )
              }
            />
          )}
          <PanelTab
            label="DuckBord"
            selected={panel.view === 'duckbord'}
            onSelect={() => panel.setView('duckbord')}
          />
        </div>
        <button
          type="button"
          aria-label={tr('Cerrar el panel', 'Close the panel')}
          title={tr('Cerrar el panel', 'Close the panel')}
          onClick={() => panel.setOpen(false)}
          className={`grid w-9 shrink-0 place-items-center border-l border-fg/10 text-fg/60 hover:bg-fg/10 hover:text-fg ${focusRing}`}
        >
          <PixelIcon name="close" size={1} />
        </button>
      </div>

      {windows && isBrowserView(panel.view) && (
        <div
          role="tablist"
          aria-label={tr('Páginas del navegador', 'Pages of the browser')}
          className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-fg/10 p-1"
        >
          <PageChip
            label={tr('Segundo plano', 'Background')}
            title={tr(
              'Lo que los agentes navegan en segundo plano, sin ventana',
              'What agents browse in the background, without a window',
            )}
            colour={agentColour}
            selected={panel.view === 'background'}
            onSelect={() => panel.setView('background')}
          />
          {panel.tabs.map((each) => (
            <PageChip
              key={each.id}
              label={tabTitle(each)}
              title={each.url}
              colour={each.agent && !each.taken ? each.agent.colour : undefined}
              busy={each.loading}
              selected={panel.view === each.id}
              onSelect={() => panel.setView(each.id)}
              onClose={() => void browserCloseTab(each.id)}
            />
          ))}
          <button
            type="button"
            aria-label={tr('Pestaña nueva del navegador', 'New browser tab')}
            title={tr('Pestaña nueva del navegador', 'New browser tab')}
            onClick={() =>
              void browserNewTab().then(
                (id) => panel.setView(id),
                () => undefined,
              )
            }
            className={`grid size-6 shrink-0 place-items-center rounded text-fg/60 hover:bg-fg/10 hover:text-fg ${focusRing}`}
          >
            <PixelIcon name="plus" size={1} />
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
      ) : panel.view === 'background' ? (
        <SkynnetView covered={covered} />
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

/** One of the three tabs of the panel. */
function PanelTab(props: {
  label: string;
  selected: boolean;
  onSelect: () => void;
  /** The colour of the agent that browses in the background. */
  colour?: string;
}) {
  return (
    <div
      className={`flex max-w-48 min-w-0 shrink-0 items-center border-r border-fg/10 ${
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
        <span className="truncate">{props.label}</span>
      </button>
    </div>
  );
}

/** A page of the «Browser» tab: the background one, or a tab of the browser. */
function PageChip(props: {
  label: string;
  title: string;
  selected: boolean;
  onSelect: () => void;
  onClose?: () => void;
  /** The colour of the agent driving it. */
  colour?: string;
  busy?: boolean;
}) {
  return (
    <div
      className={`flex max-w-44 min-w-0 shrink-0 items-center rounded text-xs ${
        props.selected ? 'bg-fg/15 text-fg' : 'text-fg/60 hover:bg-fg/10'
      }`}
    >
      <button
        type="button"
        role="tab"
        aria-selected={props.selected}
        onClick={props.onSelect}
        title={props.title}
        className={`flex min-w-0 items-center gap-1.5 rounded px-2 py-0.5 ${focusRing}`}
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
          aria-label={tr(`Cerrar ${props.label}`, `Close ${props.label}`)}
          onClick={props.onClose}
          className={`mr-0.5 grid size-4 shrink-0 place-items-center rounded text-fg/50 hover:bg-fg/15 hover:text-fg ${focusRing}`}
        >
          <PixelIcon name="close" size={0.8} />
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
        <BarButton
          label={tr('Atrás', 'Back')}
          onClick={() => void browserStep(tab.id, -1)}
          icon="back"
        />
        <BarButton
          label={tr('Adelante', 'Forward')}
          onClick={() => void browserStep(tab.id, 1)}
          icon="forward"
        />
        <BarButton
          label={tr('Volver a cargar', 'Reload')}
          onClick={() => void browserStep(tab.id, 0)}
          icon="reload"
        />
        <input
          aria-label={tr('Dirección o búsqueda', 'Address or search')}
          value={address}
          placeholder={tr(
            'Escribe una dirección o lo que quieras buscar',
            'Type an address or what you want to search',
          )}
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
              <>
                {tr(
                  `Detuviste a ${agent.name}. La pestaña es tuya.`,
                  `You stopped ${agent.name}. The tab is yours.`,
                )}
              </>
            ) : (
              <>
                <b className="font-semibold">{agent.name}</b>{' '}
                {tr('usa el navegador', 'uses the browser')}
                {agent.doing && <> · {agent.doing}</>}
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => void browserStopAgent(tab.id, !tab.taken)}
            className={`shrink-0 rounded border border-fg/20 px-2 py-0.5 hover:bg-fg/10 ${focusRing}`}
          >
            {tab.taken ? tr('Dejar que siga', 'Let it go on') : tr('Detener', 'Stop')}
          </button>
        </div>
      )}
      <div ref={room} className="min-h-0 flex-1 bg-white/90" />
    </div>
  );
}

function BarButton({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: PixelIconName;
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
      <PixelIcon name={icon} size={1} />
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
    <div className="flex min-h-0 flex-1 flex-col bg-editor">
      <div className="shrink-0 border-b border-fg/10 bg-editor-bar px-3 py-2 text-xs text-fg/60">
        {folder ? (
          <>
            {tr('Cambios en', 'Changes in')}{' '}
            <span className="text-fg/80 select-text">{folder}</span>
          </>
        ) : (
          tr(
            'La terminal en uso no está en una carpeta de este equipo.',
            'The terminal in use is not in a folder of this computer.',
          )
        )}
      </div>
      {files.length > 0 && (
        <ul
          aria-label={tr('Archivos que cambiaron', 'Files that changed')}
          className="max-h-[30%] shrink-0 overflow-y-auto border-b border-fg/10 py-1"
        >
          {files.map((file) => {
            const [dir, name] = splitPath(file.path);
            return (
              <li key={file.id}>
                <button
                  type="button"
                  aria-current={file.id === shown?.id}
                  onClick={() => pick(file.id === picked ? null : file.id)}
                  title={file.path}
                  className={`block w-full truncate px-3 py-0.5 text-left text-sm [direction:rtl] ${
                    file.id === shown?.id
                      ? 'bg-fg/10 text-fg shadow-[inset_2px_0_0_var(--term-accent)]'
                      : 'text-fg/70 hover:bg-fg/5'
                  } ${file.removed ? 'line-through opacity-60' : ''} ${focusRing}`}
                >
                  <bdi>
                    <span className="text-fg/45">{dir}</span>
                    {name}
                  </bdi>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {shown && !shown.removed ? (
        <CodeFileView key={shown.id} file={shown} following={picked === null} />
      ) : (
        <div className="grid flex-1 place-items-center p-6 text-center text-sm text-fg/60">
          <div className="max-w-[44ch] space-y-3">
            <p>
              {shown?.removed
                ? tr('Ese archivo se borró.', 'That file was deleted.')
                : tr(
                    'Aquí aparece el código que el agente de la terminal escribe, con lo que cambió resaltado.',
                    'Here appears the code the agent of the terminal writes, with what changed highlighted.',
                  )}
            </p>
            {windows && !agentBrowser && (
              <p>
                {tr('Con', 'With')} <b className="font-semibold">{tr('Agentes', 'Agents')}</b>{' '}
                {tr(
                  'encendido, Claude Code, Gemini CLI, OpenCode y Copilot CLI pueden abrir páginas en pestañas de este panel y verás su puntero.',
                  'on, Claude Code, Gemini CLI, OpenCode and Copilot CLI can open pages in tabs of this panel and you will see their pointer.',
                )}
              </p>
            )}
            {!windows && (
              <p>
                {tr(
                  'El navegador del panel funciona solo en Windows por ahora.',
                  'The browser of the panel works only on Windows for now.',
                )}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** The colour of each kind of token of the code. */
const TOKEN_CLASS: Record<TokenKind, string | undefined> = {
  plain: undefined,
  comment: 'italic text-fg/45',
  string: 'text-syn-string',
  number: 'text-syn-number',
  keyword: 'text-syn-keyword',
  type: 'text-syn-type',
  function: 'text-syn-function',
  tag: 'text-syn-tag',
  attr: 'text-syn-type',
  heading: 'font-bold text-accent',
  punct: 'text-fg/60',
};

/** The folder of a path, with its last separator, and the name of the file. */
function splitPath(path: string): [string, string] {
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1;
  return [path.slice(0, cut), path.slice(cut)];
}

/** A button of the bar over the code. */
function CodeTool(props: {
  onClick: () => void;
  title: string;
  pressed?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={props.title}
      aria-pressed={props.pressed}
      onClick={props.onClick}
      className={`shrink-0 rounded px-1.5 py-0.5 ${
        props.pressed ? 'bg-fg/15 text-fg' : 'text-fg/70 hover:bg-fg/10 hover:text-fg'
      } ${focusRing}`}
    >
      {props.children}
    </button>
  );
}

/**
 * One file as in a code editor: on its dark grey, with numbered lines, the
 * colours of its language and the lines that changed last marked in the
 * margin. Long lines scroll sideways, the numbers staying put, or wrap.
 */
function CodeFileView({ file, following }: { file: CodeFile; following: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [changed, setChanged] = useState<{ from: number; to: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const wrap = useSidePanel((state) => state.codeWrap);
  const setWrap = useSidePanel((state) => state.setCodeWrap);
  const before = useRef<string | null>(null);
  const firstChanged = useRef<HTMLDivElement>(null);
  const language = useMemo(() => languageOf(file.path), [file.path]);
  const lines = useMemo(() => (text === null ? [] : highlight(text, language)), [text, language]);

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

  if (problem)
    return (
      <p className="p-4 text-sm text-fg/60">
        {tr('No se puede mostrar:', 'It cannot be shown:')} {problem}
      </p>
    );
  if (text === null) return <div className="flex-1" />;
  const [folder, name] = splitPath(file.path);
  const digits = String(lines.length).length;
  const copy = () => {
    void writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b border-fg/10 bg-editor-bar py-1 pr-1 pl-3 text-xs">
        <span className="min-w-0 flex-1 truncate" title={file.path}>
          <span className="text-fg/45">{folder}</span>
          <span className="text-fg">{name}</span>
        </span>
        <span className="hidden shrink-0 pr-1 text-fg/45 @sm:inline">
          {language.name ?? tr('Texto', 'Text')} ·{' '}
          {tr(`${lines.length} líneas`, `${lines.length} lines`)}
        </span>
        {changed && (
          <CodeTool
            onClick={() => firstChanged.current?.scrollIntoView({ block: 'center' })}
            title={
              changed.from === changed.to
                ? tr(
                    `Ir a la línea ${changed.from}, la que cambió`,
                    `Go to line ${changed.from}, the one that changed`,
                  )
                : tr(
                    `Ir a las líneas ${changed.from} a ${changed.to}, las que cambiaron`,
                    `Go to lines ${changed.from} to ${changed.to}, the ones that changed`,
                  )
            }
          >
            {tr('Ir al cambio', 'Go to change')}
          </CodeTool>
        )}
        <CodeTool
          pressed={wrap}
          onClick={() => setWrap(!wrap)}
          title={tr(
            'Las líneas largas pasan a la línea siguiente en vez de desplazarse a un lado',
            'Long lines go on in the next line instead of scrolling sideways',
          )}
        >
          {tr('Ajustar', 'Wrap')}
        </CodeTool>
        <CodeTool onClick={copy} title={tr('Copia todo el archivo', 'Copies the whole file')}>
          {copied ? tr('Copiado', 'Copied') : tr('Copiar', 'Copy')}
        </CodeTool>
      </div>
      <div className="min-h-0 flex-1 overflow-auto text-[0.85em] leading-normal text-fg/90 select-text [tab-size:4]">
        <pre className={`py-1 font-code ${wrap ? '' : 'min-w-max'}`}>
          {lines.map((tokens, index) => {
            const number = index + 1;
            const marked = changed !== null && number >= changed.from && number <= changed.to;
            return (
              <div
                key={index}
                ref={changed?.from === number ? firstChanged : undefined}
                className={`group/line flex ${marked ? 'bg-accent/15' : 'hover:bg-fg/[0.06]'}`}
              >
                <span
                  aria-hidden="true"
                  className={`sticky left-0 shrink-0 border-r-2 pr-2 pl-2 text-right select-none ${
                    marked
                      ? 'border-accent bg-[color-mix(in_srgb,var(--term-accent)_15%,var(--color-editor))] text-accent'
                      : 'border-fg/10 bg-editor text-fg/30 group-hover/line:text-fg/60'
                  }`}
                  style={{ width: `${digits + 2}ch` }}
                >
                  {number}
                </span>
                <span
                  className={`pr-4 pl-3 ${
                    wrap ? 'min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]' : 'whitespace-pre'
                  }`}
                >
                  {tokens.length === 0
                    ? ' '
                    : tokens.map((token, at) => (
                        <span key={at} className={TOKEN_CLASS[token.kind]}>
                          {token.text}
                        </span>
                      ))}
                </span>
              </div>
            );
          })}
        </pre>
      </div>
    </div>
  );
}

/**
 * What each agent said when «Agents» changed. With `headline`, what it
 * means first (a new set turned it on).
 */
export function AgentReports(props: {
  reports: AgentReport[];
  headline?: string;
  onDone: () => void;
  className?: string;
}) {
  return (
    <div role="status" className={`select-text ${props.className ?? ''}`}>
      {props.headline && <p className="mb-1 font-semibold">{props.headline}</p>}
      <ul className="space-y-1">
        {props.reports.map((report, index) => (
          <li key={index} className={report.done ? 'text-fg/80' : 'text-fg'}>
            {report.done ? '✓' : '!'} <b className="font-semibold">{report.agent}</b>: {report.note}
          </li>
        ))}
      </ul>
      <button type="button" onClick={props.onDone} className={`mt-1 underline ${focusRing}`}>
        {tr('Entendido', 'Got it')}
      </button>
    </div>
  );
}
