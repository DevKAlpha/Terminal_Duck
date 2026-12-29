import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { panelTextSize } from '../stores/settings';
import type { MenuGroup, MenuItem } from '../stores/menu';
import type { PickMode, Split, Tab } from '../stores/tabs';
import type { Duck } from '../stores/attention';
import type { DuckLook } from '../stores/banner';
import { DuckMark } from './DuckMark';
import { AutopilotMark, DoneBadge, FailedBadge, WaitingBadge } from './AttentionMarks';
import { NewTabMenu } from './NewTabMenu';
import { NameInput } from './NameInput';
import { ScrollArea } from './ScrollArea';
import { reveal } from './scrollbar';
import { agentColour, TINT, tintStyle } from '../stores/agentTint';
import { pairKey } from '../stores/team';
import { PairMark } from './TeamFlight';
import { AGENT_NAMES } from '../stores/permissions';
import { useShortcutKeys } from '../stores/keys';
import { doneLabel, failedLabel } from '../stores/attention';
import { atWork, useSkynnet } from '../stores/skynnet';
import {
  dropMark,
  tabDensity,
  tabMinEm,
  tabsInSight,
  tabWidth,
  type TabDensity,
} from '../stores/tabLayout';
import { useReorder } from './useReorder';
import { tr } from '../i18n';

interface TabBarProps {
  tabs: Tab[];
  /**
   * The folder each terminal works in, by tab id: `text` after its name,
   * `path` in full for the tip.
   */
  folders: Record<number, { text: string; path: string }>;
  activeId: number | null;
  /** What a new tab can be: shells, agents, installs. */
  menu: MenuGroup[];
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onSelect: (id: number) => void;
  /** Terminals picked with Ctrl+click or Shift+click, to group them in a set. */
  picked: number[];
  onPickTab: (id: number, mode: PickMode) => void;
  /** Puts a tab before another of the row, or at its end with `null`, as the user drags it. */
  onMoveTab: (id: number, beforeId: number | null) => void;
  onClose: (id: number) => void;
  /** Opens a tab with the default shell. */
  onNew: () => void;
  /** Opens the tab the user chose in the menu. */
  onPick: (item: MenuItem) => void;
  /** The two terminals shown side by side, or `null` with one on screen. */
  split: Split | null;
  /** Shows two terminals side by side, or goes back to one. */
  onToggleSplit: () => void;
  /** Something to tell the user, at the right before the split button (a new version). */
  notice?: ReactNode;
  /** Whether the guide of the app is on screen. */
  guideOpen: boolean;
  /** Shows the guide of the app, or hides it. */
  onToggleGuide: () => void;
  /** Errors the app wrote down that the user has not looked at: a red dot on `?`. */
  unseenFaults?: number;
  /** Whether the side panel (code and browser) is open. */
  sidePanelOpen: boolean;
  onToggleSidePanel: () => void;
  /** A menu closed without a choice: the keyboard goes back to the terminal. */
  onMenuDone: () => void;
  /** Tabs whose AI agent waits for the user's permission (shown when `badges`). */
  waiting: Record<number, unknown>;
  /** Tabs whose AI agent finished and waits for the next message (shown when `badges`). */
  done: Record<number, unknown>;
  /** Tabs whose command or agent's work ended in an error (shown when `badges`). */
  failed: Record<number, unknown>;
  badges: boolean;
  /** Tabs with the autopilot on. */
  autopilot: Record<number, boolean>;
  /** The duck of each tab that has one: it swims, asks or sleeps (see `Duck`). */
  ducks: Record<number, Duck>;
  /** The colours of the look in use, for the duck (none until the configuration loads). */
  look?: DuckLook;
  /** The AI agent open in each tab that has one, by tab id: the tab takes its colour. */
  agents: Record<number, string>;
  /** The tab whose name is being edited, or `null`. */
  renaming: number | null;
  /** Starts editing the name of a tab, or stops with `null`. */
  onRenaming: (id: number | null) => void;
  /** A new name for a tab; empty gives it back the one it takes by itself. */
  onRename: (id: number, title: string) => void;
  /** The name each tab shows, by tab id (see stores/tabNames). */
  names: Record<number, string>;
  /** The terminals each tab works with now, newest first (see stores/team). */
  partners?: Record<number, number[]>;
  /** Pairs of terminals whose messages the user stopped (see `pairKey`). */
  paused?: string[];
  /** Stops the messages between two terminals, or lets them go again. */
  onTogglePair?: (a: number, b: number) => void;
  /** The letter of the app (the letter of the look); `undefined` before the configuration is read. */
  fontFamily?: string;
  fontSize?: number;
}

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';

/** The strip of tabs plus the controls that open new ones. Presentational only. */
export function TabBar(props: TabBarProps) {
  const keysOf = useShortcutKeys();
  // The agent that browses in the background: the button of the panel points to it.
  const browsing = useSkynnet((state) => atWork(state.tabs)?.agent.name);
  const browsingColour = useSkynnet((state) => atWork(state.tabs)?.agent.colour);
  const { tabs, activeId, menu, sidebarOpen, onToggleSidebar, onSelect, onClose, onNew, onPick } =
    props;
  const { split, onToggleSplit } = props;
  const items = menu.flatMap((group) => group.items);
  // With more tabs than fit, the row scrolls: the one on screen stays in sight.
  const strip = useRef<HTMLDivElement | null>(null);
  const setStrip = useCallback((element: HTMLDivElement | null) => {
    strip.current = element;
  }, []);
  // The room of the row of tabs: the bar less its buttons, which keep their
  // size whatever the tabs show. It shows 4 tabs at once on a laptop and 5
  // on a desktop screen; with more, those fill it and the row scrolls.
  // Tabs are dragged along the row to change their order.
  const scroller = useCallback(() => strip.current, []);
  const reorder = useReorder('x', props.onMoveTab, scroller);
  const order = tabs.map((tab) => tab.id);
  const header = useRef<HTMLElement | null>(null);
  const [layout, setLayout] = useState<{ density: TabDensity; width: number | null }>({
    density: 'roomy',
    width: null,
  });
  const { density } = layout;
  useEffect(() => {
    const bar = header.current;
    if (!bar) return;
    const measure = () => {
      const frame = strip.current?.parentElement;
      const others = [...bar.children]
        .filter((child) => child !== frame)
        .reduce((sum, child) => sum + child.getBoundingClientRect().width, 0);
      const em = parseFloat(getComputedStyle(bar).fontSize) || 16;
      const room = bar.clientWidth - others;
      const inSight = tabsInSight(window.screen.width);
      // The gap between tabs (gap-1) and the padding of the row (px-1).
      const next = {
        density: tabDensity(room, Math.min(tabs.length, inSight), em),
        width: tabWidth(room, tabs.length, inSight, 4, 8),
      };
      setLayout((now) => (now.density === next.density && now.width === next.width ? now : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    // A window taken to another screen counts its tabs again.
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [tabs.length]);
  // The tab in use stays in sight, also when the tabs change their width.
  useEffect(() => {
    if (activeId === null) return;
    reveal(strip.current, document.getElementById(`tab-${activeId}`)?.parentElement, 'x');
  }, [activeId, tabs.length, layout.width]);

  return (
    <header
      ref={header}
      style={
        props.fontFamily && props.fontSize
          ? { fontFamily: props.fontFamily, fontSize: panelTextSize(props.fontSize) }
          : undefined
      }
      className="flex h-9 shrink-0 items-stretch border-b border-fg/10 text-sm"
    >
      <button
        type="button"
        aria-label={tr('Proyectos', 'Projects')}
        aria-pressed={sidebarOpen}
        title={tr(
          `Mostrar u ocultar los proyectos (${keysOf('toggle-sidebar')})`,
          `Show or hide the projects (${keysOf('toggle-sidebar')})`,
        )}
        onClick={onToggleSidebar}
        className={`w-9 border-r border-fg/10 text-fg/60 hover:bg-fg/10 hover:text-fg ${focusRing}`}
      >
        ☰
      </button>

      <ScrollArea
        axis="x"
        role="tablist"
        aria-label={tr('Pestañas', 'Tabs')}
        scrollerRef={setStrip}
        frameClassName="min-w-0"
        className="flex items-stretch gap-1 px-1 pt-1"
      >
        {tabs.map((tab) => {
          const selected = tab.id === activeId;
          // The other half of a split: on screen, without the keyboard.
          const beside = !selected && (tab.id === split?.left || tab.id === split?.right);
          // An AI agent open in it: the tab takes the agent's colour.
          const agent = props.agents[tab.id];
          const tint = tintStyle(agent);
          const startRename = () => props.onRenaming(tab.id);
          const folder = props.folders[tab.id];
          const name = props.names[tab.id] ?? tab.title;
          const picked = props.picked.includes(tab.id);
          // With many tabs the folder shows on the tab in use only, one
          // mark of work together is enough, and with very many the ×
          // of the other tabs waits for the pointer.
          const showFolder = folder && (density === 'roomy' || selected);
          const partners = (props.partners?.[tab.id] ?? []).slice(0, density === 'roomy' ? 2 : 1);
          const closeShown = density !== 'tight' || selected;
          const badge =
            props.badges &&
            (tab.id in props.waiting || tab.id in props.failed || tab.id in props.done);
          const minEm = tabMinEm({
            duck: Boolean(props.look && props.ducks[tab.id]),
            autopilot: Boolean(props.autopilot[tab.id]),
            badge,
            pairs: partners.length,
            folder: Boolean(showFolder),
          });
          const mark = dropMark(reorder.dragging, 'tabbar', order, tab.id);
          return (
            <div
              key={tab.id}
              data-tab={tab.id}
              {...reorder.itemProps(tab.id, 'tabbar')}
              style={{
                ...tint,
                minWidth: `${minEm}em`,
                // More tabs than in sight: those in sight fill the row.
                ...(layout.width === null
                  ? {}
                  : { width: layout.width, flexShrink: 0, maxWidth: 'none' }),
              }}
              className={`group relative flex ${showFolder ? 'max-w-[24em]' : 'max-w-[16em]'} items-center gap-0.5 rounded-t-lg ${
                picked ? 'outline-2 -outline-offset-2 outline-accent' : ''
              } ${reorder.dragging?.id === tab.id ? 'opacity-50' : ''} ${
                tint
                  ? selected
                    ? TINT.selectedTab
                    : `${TINT.rest} ${beside ? '' : 'text-fg/75'}`
                  : selected
                    ? 'bg-fg/10 shadow-[inset_0_-2px_0_var(--term-accent)]'
                    : beside
                      ? 'bg-fg/5 shadow-[inset_0_-2px_0_color-mix(in_srgb,var(--term-fg)_35%,transparent)]'
                      : 'bg-fg/[0.04] text-fg/60 hover:bg-fg/[0.07]'
              }`}
            >
              {props.renaming === tab.id ? (
                <span className="flex h-full min-w-[8em] items-center pr-1 pl-2">
                  <NameInput
                    initial={name}
                    label={tr(`Nombre de la terminal ${name}`, `Name of the terminal ${name}`)}
                    allowEmpty
                    onDone={(title) => {
                      if (title !== null) props.onRename(tab.id, title);
                      props.onRenaming(null);
                      props.onMenuDone();
                    }}
                  />
                </span>
              ) : (
                <button
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  data-renames
                  data-drag-handle
                  title={tr(
                    `${folder ? `Carpeta: ${folder.path}. ` : ''}${picked ? 'Elegida. ' : ''}${agent ? `${AGENT_NAMES[agent] ?? agent} abierto. ` : ''}Doble clic o ${keysOf('rename-tab')} para cambiar el nombre. Ctrl+clic o Mayús+clic para elegir varias. Arrástrala para cambiarla de sitio.`,
                    `${folder ? `Folder: ${folder.path}. ` : ''}${picked ? 'Chosen. ' : ''}${agent ? `${AGENT_NAMES[agent] ?? agent} open. ` : ''}Double click or ${keysOf('rename-tab')} to change the name. Ctrl+click or Shift+click to choose several. Drag it to move it.`,
                  )}
                  // Ctrl or Shift pick terminals, as in a file manager, to group them.
                  onMouseDown={(event) => {
                    if (event.shiftKey) event.preventDefault();
                  }}
                  onClick={(event) => {
                    if (event.ctrlKey || event.metaKey) props.onPickTab(tab.id, 'toggle');
                    else if (event.shiftKey) props.onPickTab(tab.id, 'range');
                    else onSelect(tab.id);
                  }}
                  onDoubleClick={startRename}
                  onKeyDown={(event) => {
                    if (event.key === 'F2') startRename();
                  }}
                  className={`flex h-full min-w-0 flex-1 items-center gap-1.5 pr-1 pl-3 hover:text-fg ${focusRing}`}
                >
                  <span className="min-w-0 truncate">{name}</span>
                  {showFolder && (
                    <>
                      <span aria-hidden className="shrink-0 opacity-50">
                        ·
                      </span>
                      {/* Right to left only to cut a long path at its start:
                          the end, the folder it works in, is worth keeping.
                          It gives way before the name, down to a few
                          letters; a short one such as ~ is never cut. */}
                      <span
                        dir="rtl"
                        className={`max-w-[12em] ${
                          folder.text.length <= 4 ? 'shrink-0' : 'min-w-[3em] shrink-[4]'
                        } truncate opacity-70`}
                      >
                        <bdi>{folder.text}</bdi>
                      </span>
                    </>
                  )}
                  {/* The marks never shrink: the name and the folder make room. */}
                  <span className="ml-auto flex shrink-0 items-center gap-1 empty:hidden">
                    {props.look && props.ducks[tab.id] && (
                      <DuckMark duck={props.ducks[tab.id]!} look={props.look} />
                    )}
                    {props.autopilot[tab.id] && (
                      <AutopilotMark
                        on
                        className="size-3.5 shrink-0 text-accent"
                        title={tr('Piloto automático encendido', 'Autopilot on')}
                      />
                    )}
                    {props.badges &&
                      (tab.id in props.waiting ? (
                        <WaitingBadge
                          count={1}
                          label={tr(
                            'Un agente espera tu respuesta',
                            'An agent waits for your answer',
                          )}
                        />
                      ) : tab.id in props.failed ? (
                        <FailedBadge label={failedLabel(1)} />
                      ) : (
                        tab.id in props.done && <DoneBadge label={doneLabel(1)} />
                      ))}
                  </span>
                </button>
              )}
              {partners.map((other) => {
                const partnerAgent = props.agents[other];
                const partnerName = [props.names[other] ?? `#${other}`]
                  .concat(partnerAgent ? [AGENT_NAMES[partnerAgent] ?? partnerAgent] : [])
                  .join(' · ');
                return (
                  <PairMark
                    key={other}
                    colour={agentColour(partnerAgent) ?? 'var(--term-accent)'}
                    name={partnerName}
                    paused={props.paused?.includes(pairKey(tab.id, other)) ?? false}
                    onToggle={() => props.onTogglePair?.(tab.id, other)}
                  />
                );
              })}
              <button
                type="button"
                aria-label={tr(`Cerrar ${name}`, `Close ${name}`)}
                title={tr(
                  `Cerrar pestaña (${keysOf('close-tab')})`,
                  `Close tab (${keysOf('close-tab')})`,
                )}
                onClick={() => onClose(tab.id)}
                className={`mr-1 size-5 shrink-0 place-items-center rounded text-fg/50 hover:bg-fg/15 hover:text-fg ${
                  closeShown ? 'grid' : 'hidden group-focus-within:grid group-hover:grid'
                } ${focusRing}`}
              >
                ×
              </button>
              {mark && (
                // Where the dragged tab lands.
                <span
                  aria-hidden
                  className={`pointer-events-none absolute inset-y-1 w-0.5 rounded bg-accent ${
                    mark === 'before' ? '-left-[3px]' : '-right-[3px]'
                  }`}
                />
              )}
            </div>
          );
        })}
      </ScrollArea>

      {items.length > 1 ? (
        <NewTabMenu
          menu={menu}
          onPick={onPick}
          onDone={props.onMenuDone}
          name="new-tab"
          label={tr(
            'Nueva pestaña: elige un shell o un agente',
            'New tab: choose a shell or an agent',
          )}
          title={tr(
            `Nueva pestaña: elige un shell o un agente de IA (${keysOf('new-tab-menu')}). ${keysOf('new-tab')} abre el shell predeterminado.`,
            `New tab: choose a shell or an AI agent (${keysOf('new-tab-menu')}). ${keysOf('new-tab')} opens the default shell.`,
          )}
          className="grid w-9 place-items-center text-lg text-fg/60 hover:bg-fg/10 hover:text-fg"
        >
          <span aria-hidden>+</span>
        </NewTabMenu>
      ) : (
        <button
          type="button"
          aria-label={tr('Nueva pestaña', 'New tab')}
          title={tr(`Nueva pestaña (${keysOf('new-tab')})`, `New tab (${keysOf('new-tab')})`)}
          // Called without the click: onNew takes an optional shell.
          onClick={() => onNew()}
          className={`w-9 text-lg text-fg/60 hover:bg-fg/10 hover:text-fg ${focusRing}`}
        >
          +
        </button>
      )}

      <div className="ml-auto flex">
        {props.notice}
        <button
          type="button"
          aria-label={
            props.unseenFaults
              ? tr(
                  `Ayuda: ${props.unseenFaults} ${props.unseenFaults === 1 ? 'fallo nuevo' : 'fallos nuevos'} en el registro`,
                  `Help: ${props.unseenFaults} new ${props.unseenFaults === 1 ? 'fault' : 'faults'} in the log`,
                )
              : tr('Ayuda', 'Help')
          }
          aria-pressed={props.guideOpen}
          title={
            props.unseenFaults
              ? tr(
                  'Ayuda: hay fallos nuevos en «Registro y fallos»',
                  'Help: there are new faults in «Log and faults»',
                )
              : tr(
                  'Ayuda: qué hace la terminal, sus herramientas y su alcance',
                  'Help: what the terminal does, its tools and its reach',
                )
          }
          onClick={props.onToggleGuide}
          className={`relative grid w-9 place-items-center border-l border-fg/10 hover:bg-fg/10 hover:text-fg ${
            props.guideOpen ? 'text-accent' : 'text-fg/60'
          } ${focusRing}`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          >
            <circle cx="8" cy="8" r="6.5" />
            <path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.75c-.5.22-.8.6-.8 1.15v.4" />
            <path d="M8 11.6h.01" strokeWidth="2" />
          </svg>
          {!!props.unseenFaults && (
            <span
              aria-hidden
              className="absolute top-1.5 right-1.5 size-2 rounded-full bg-danger ring-2 ring-bg"
            />
          )}
        </button>
        <button
          type="button"
          aria-label={tr('Vista dividida', 'Split view')}
          aria-pressed={split !== null}
          title={
            split
              ? tr(
                  `Volver a una sola terminal (${keysOf('toggle-split')})`,
                  `Back to a single terminal (${keysOf('toggle-split')})`,
                )
              : tr(
                  `Ver dos terminales lado a lado (${keysOf('toggle-split')})`,
                  `See two terminals side by side (${keysOf('toggle-split')})`,
                )
          }
          onClick={onToggleSplit}
          className={`grid w-9 place-items-center border-l border-fg/10 hover:bg-fg/10 hover:text-fg ${
            split ? 'text-accent' : 'text-fg/60'
          } ${focusRing}`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <rect x="1.5" y="2.5" width="13" height="11" rx="1" />
            <path d="M8 2.5v11" />
          </svg>
        </button>
        <button
          type="button"
          aria-label={tr('Panel lateral', 'Side panel')}
          aria-pressed={props.sidePanelOpen}
          title={
            browsing && !props.sidePanelOpen
              ? tr(
                  `${browsing} navega en segundo plano: ábrelo para verlo (${keysOf('toggle-side-panel')})`,
                  `${browsing} browses in the background: open it to watch (${keysOf('toggle-side-panel')})`,
                )
              : tr(
                  `Panel lateral: código y navegador (${keysOf('toggle-side-panel')})`,
                  `Side panel: code and browser (${keysOf('toggle-side-panel')})`,
                )
          }
          onClick={props.onToggleSidePanel}
          className={`relative grid w-9 place-items-center border-l border-fg/10 hover:bg-fg/10 hover:text-fg ${
            props.sidePanelOpen ? 'text-accent' : 'text-fg/60'
          } ${focusRing}`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <rect x="1.5" y="2.5" width="13" height="11" rx="1" />
            <path d="M9.5 2.5v11" />
            <path d="M11 5.5h2M11 8h2" strokeWidth="1.2" />
          </svg>
          {browsing && !props.sidePanelOpen && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 size-2.5 rounded-full"
              style={{ backgroundColor: browsingColour }}
            />
          )}
        </button>
      </div>
    </header>
  );
}
