import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { ShellProfile, Template } from '../ipc';
import type { MenuGroup, MenuItem } from '../stores/menu';
import { plainFamily, sidebarTextSize } from '../stores/settings';
import {
  projectOrder,
  setsOf,
  tabsOf,
  type PickMode,
  type Project,
  type Tab,
  type TerminalSet,
} from '../stores/tabs';
import {
  countWaiting,
  doneLabel,
  failedLabel,
  groupDuck,
  waitingLabel,
  type Duck,
} from '../stores/attention';
import { AGENT_NAMES } from '../stores/permissions';
import type { DuckLook } from '../stores/banner';
import { DoneBadge, FailedBadge, WaitingBadge } from './AttentionMarks';
import { DuckMark } from './DuckMark';
import { NameInput } from './NameInput';
import { TINT, tintStyle } from '../stores/agentTint';
import { NewTabMenu } from './NewTabMenu';
import { PopupMenu, type PopupItem } from './PopupMenu';
import { LANG_NAMES, LANGS, tr, type Lang } from '../i18n';
import { ScrollArea } from './ScrollArea';
import { reveal } from './scrollbar';
import { SidebarIcon, type SidebarIconName } from './SidebarIcon';
import { TemplateMenu } from './TemplateMenu';
import { useShortcutKeys } from '../stores/keys';
import { dropMark } from '../stores/tabLayout';
import { useReorder } from './useReorder';

interface SidebarProps {
  projects: Project[];
  /** Terminals of a project the user grouped, listed under it. */
  sets: TerminalSet[];
  tabs: Tab[];
  /** Terminals picked with Ctrl+click or Shift+click, to group them in a set. */
  picked: number[];
  onPick: (id: number, mode: PickMode) => void;
  activeProjectId: string | null;
  activeId: number | null;
  /** Shows a group: a project, a set, or `null` for the general group. */
  onSelectProject: (id: string | null) => void;
  /** Asks the user for a folder and creates a project for it. */
  onAddProject: () => void;
  onRenameProject: (id: string, name: string) => void;
  onRemoveProject: (id: string) => void;
  onRenameSet: (id: string, name: string) => void;
  onRemoveSet: (id: string) => void;
  /** Makes a new set in a project (`null`: General), with one terminal, straight away. */
  onAddSet: (projectId: string | null) => void;
  /** A set just made, whose name goes up for editing, or `null`. */
  renamingSet: string | null;
  /** The sidebar took `renamingSet`. */
  onRenamingSetTaken: () => void;
  /** Puts a terminal in a set of its project, or back with the rest of its project with `null`. */
  onMoveToSet: (tabId: number, setId: string | null) => void;
  /** Folder the terminals of General start in; `null` is the home folder. */
  startFolder: string | null;
  /** Asks the user for the start folder of General. */
  onPickStartFolder: () => void;
  /** Gives General the home folder back. */
  onClearStartFolder: () => void;
  /** Whether closing the app asks which folders to keep for next time. */
  askOnClose: boolean;
  onAskOnClose: (ask: boolean) => void;
  /** Asks the user for the folder the new terminals of a project start in. */
  onPickProjectStart: (projectId: string) => void;
  /** The new terminals of a project start in its own folder again. */
  onClearProjectStart: (projectId: string) => void;
  /** What a new terminal can be: shells, agents, installs. */
  menu: MenuGroup[];
  /** Opens a new terminal of the chosen kind in the given group. */
  onPickIn: (projectId: string | null, item: MenuItem) => void;
  onActivateTab: (id: number) => void;
  /** Puts a terminal before another of its group, or at its end with `null`, as the user drags it. */
  onMoveTab: (id: number, beforeId: number | null) => void;
  /** A new name for a terminal; empty gives it back the one it takes by itself. */
  onRenameTab: (id: number, title: string) => void;
  /** The name each terminal shows, by tab id (see stores/tabNames). */
  names: Record<number, string>;
  onCloseTab: (id: number) => void;
  onOpenConfig: () => void;
  /** Shows the list of keyboard shortcuts. */
  onShowShortcuts: () => void;
  /** Shows the extensions of the agents. */
  onShowExtensions: () => void;
  /**
   * Whether the agents have the browsers and the other terminals («Agents»),
   * or `null` where there is no such switch (only Windows has it).
   */
  agentTools: boolean | null;
  /** The switch is being turned: the agents are being told. */
  agentToolsBusy: boolean;
  onAgentTools: (on: boolean) => void;
  /** Width in pixels, chosen by the user with the divider next to it. */
  width: number;
  /** Font of the look in use: the sidebar writes with it, without its pixel fonts. */
  fontFamily: string;
  fontSize: number;
  /** Ready-made looks: colours, font and cursor. */
  templates: Template[];
  /** Id of the template the configuration looks like now, if any. */
  currentTemplate: string | null;
  onApplyTemplate: (id: string) => void;
  /** The shells of this machine, and the one new terminals open with. */
  shells: ShellProfile[];
  defaultShell: string | null;
  onSetDefaultShell: (id: string) => void;
  /** The language the app speaks, and the one the user picks. */
  language: Lang;
  onSetLanguage: (lang: Lang) => void;
  /** A menu of the sidebar closed: the keyboard goes back to the terminal. */
  onMenuDone: () => void;
  /** Terminals whose AI agent finished and waits for the next message (shown when `badges`). */
  done: Record<number, unknown>;
  /** Terminals whose command or agent's work ended in an error (shown when `badges`). */
  failed: Record<number, unknown>;
  /** Terminals whose AI agent waits for the user's permission (shown when `badges`). */
  waiting: Record<number, unknown>;
  badges: boolean;
  /** The duck of each terminal that has one: it swims, asks or sleeps (see `Duck`). */
  ducks: Record<number, Duck>;
  /** The colours of the look in use, for the duck. */
  look: DuckLook;
  /** The AI agent open in each terminal that has one, by tab id: its row takes its colour. */
  agents: Record<number, string>;
}

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';
const smallButton = `grid size-[1.6em] shrink-0 place-items-center rounded-full text-fg/55 transition-colors hover:bg-fg/15 hover:text-fg ${focusRing}`;
/** Shown only while the pointer or the keyboard is on the row. */
const onHover = 'hidden group-focus-within:grid group-hover:grid';
/** One row of the menu: an icon, a name and what goes at its end. */
const row =
  'flex w-full items-center gap-[0.6em] rounded-lg px-[0.6em] py-[0.32em] text-left transition-colors';
const quietRow = `${row} text-fg/60 hover:bg-fg/[0.07] hover:text-fg`;
const note = 'px-[0.7em] text-[0.85em] text-fg/55';

/** The last part of a path: `C:\web\docs` is `docs`. */
const folderName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

/** What is being renamed in place: `project:<id>`, `set:<id>` or `tab:<id>`. */
type Editing = string | null;

/** A group of terminals in the sidebar. */
type Group =
  { kind: 'general' } | { kind: 'project'; project: Project } | { kind: 'set'; set: TerminalSet };

const groupId = (group: Group) =>
  group.kind === 'general' ? null : group.kind === 'project' ? group.project.id : group.set.id;
const groupName = (group: Group) =>
  group.kind === 'general'
    ? tr('General', 'General')
    : group.kind === 'project'
      ? group.project.name
      : group.set.name;

/**
 * F2 starts a rename, as in a file manager. Double click does the same. The
 * row that has the keyboard renames itself, not the terminal in use (the
 * window's F2 leaves it to the row: see `data-renames`).
 */
const onF2 = (start: () => void) => (event: KeyboardEvent) => {
  if (event.key === 'F2') start();
};

interface MenuProps {
  icon: SidebarIconName;
  label: string;
  /** Name the keyboard shortcuts find this menu by. */
  menu: string;
  title: string;
  items: PopupItem[];
  onPick: (key: string) => void;
  /** The menu closed, chosen or not: the keyboard goes back to the terminal. */
  onDone: () => void;
}

/** A row that opens a list of choices, above it: the row sits at the bottom of the sidebar. */
function Menu({ icon, label, menu, title, items, onPick, onDone }: MenuProps) {
  return (
    <PopupMenu
      groups={[{ items }]}
      onPick={(key) => {
        onPick(key);
        onDone();
      }}
      onDone={onDone}
      label={title.split('.')[0]!}
      title={title}
      name={menu}
      side="above"
      className={`${quietRow} ${focusRing}`}
    >
      <SidebarIcon name={icon} />
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      <SidebarIcon name="down" size={1} />
    </PopupMenu>
  );
}

/** The title of a list of groups, with the button that adds one. */
function SectionTitle(props: { title: string; add: string; addTitle: string; onAdd: () => void }) {
  return (
    <div className="flex items-center justify-between px-[0.5em] pt-[0.5em] pb-[0.1em]">
      <span className="text-[0.75em] font-bold tracking-[0.12em] text-fg/45 uppercase">
        {props.title}
      </span>
      <button
        type="button"
        aria-label={props.add}
        title={props.addTitle}
        onClick={props.onAdd}
        className={`${smallButton} border border-fg/20`}
      >
        <SidebarIcon name="plus" size={0.9} />
      </button>
    </div>
  );
}

interface SettingsCardProps {
  /** A choice closed the card: the keyboard goes back to the terminal. */
  onMenuDone: () => void;
  /**
   * The rows of the card. `done` closes it and gives the keyboard back to
   * the terminal; `hide` only closes it, for a row that opens something else.
   */
  children: (done: () => void, hide: () => void) => ReactNode;
}

/**
 * The options of the app, behind one row at the bottom of the sidebar: a
 * card opens above it with them all. Escape, a click elsewhere or a choice
 * close it. The lists its rows open are drawn apart, over the window, and
 * count as inside.
 */
function SettingsCard({ onMenuDone, children }: SettingsCardProps) {
  const [open, setOpen] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (card.current?.contains(target) || button.current?.contains(target)) return;
      if (target.closest?.('[role="menu"]')) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);
  const hide = () => setOpen(false);
  const done = () => {
    setOpen(false);
    onMenuDone();
  };
  return (
    <div className="relative shrink-0 border-t border-fg/10 px-[0.5em] py-[0.4em]">
      {open && (
        <div
          ref={card}
          role="dialog"
          aria-label={tr('Configuración', 'Settings')}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            setOpen(false);
            button.current?.focus();
          }}
          className="absolute inset-x-[0.5em] bottom-full z-30 mb-[0.2em] space-y-[0.1em] rounded-xl border border-fg/15 bg-bg p-[0.35em] shadow-xl"
        >
          {children(done, hide)}
        </div>
      )}
      <button
        ref={button}
        type="button"
        data-menu="settings"
        aria-haspopup="dialog"
        aria-expanded={open}
        title={tr(
          'Plantillas, shell e idioma por defecto, ruta de inicio, personalizar, atajos, extensiones y agentes',
          'Templates, default shell and language, start folder, customise, shortcuts, extensions and agents',
        )}
        onClick={() => setOpen((was) => !was)}
        className={`${quietRow} ${focusRing} ${open ? 'bg-fg/[0.07] text-fg' : ''}`}
      >
        <SidebarIcon name="settings" />
        <span className="min-w-0 flex-1 truncate">{tr('Configuración', 'Settings')}</span>
        <SidebarIcon name={open ? 'down' : 'up'} size={1} />
      </button>
    </div>
  );
}

/**
 * Projects on the left, each with its terminals, like folders of chats, and
 * under each project the sets in which the user grouped some of them; the
 * options of the app at the bottom. Terminals outside any project live in
 * the "General" group. Presentational: the only state here is which name is
 * being edited, which group is being removed and which groups are folded.
 */
export function Sidebar(props: SidebarProps) {
  const keysOf = useShortcutKeys();
  const { projects, sets, tabs, activeProjectId, activeId } = props;
  const [editing, setEditing] = useState<Editing>(null);
  // A set made with «+ Set» has its name up for editing, as with F2: the
  // store keeps it until the sidebar takes it, while it renders.
  const { renamingSet, onRenamingSetTaken } = props;
  if (renamingSet !== null && editing !== `set:${renamingSet}`) setEditing(`set:${renamingSet}`);
  useEffect(() => {
    if (renamingSet !== null) onRenamingSetTaken();
  }, [renamingSet, onRenamingSetTaken]);
  const [removing, setRemoving] = useState<string | null>(null);
  // Groups whose terminals are folded away. `general` is the group without project.
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  // With more terminals than fit, the list scrolls: the one on screen stays in sight.
  const list = useRef<HTMLDivElement | null>(null);
  const setList = useCallback((element: HTMLDivElement | null) => {
    list.current = element;
  }, []);
  const scroller = useCallback(() => list.current, []);
  const reorder = useReorder('y', props.onMoveTab, scroller);
  useEffect(() => {
    if (activeId === null) return;
    reveal(list.current, list.current?.querySelector(`[data-tab-row="${activeId}"]`), 'y');
  }, [activeId]);
  const toggleFold = (key: string) =>
    setFolded((before) => {
      const next = new Set(before);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  /**
   * The choices of the menu that puts a terminal in another set of its
   * project, or takes it out of its set. A new set is made from several
   * picked terminals (see `PickedBar`).
   */
  const setChoices = (tab: Tab): PopupItem[] => [
    ...setsOf(sets, tab.projectId)
      .filter((item) => item.id !== tab.setId)
      .map((item) => ({
        key: `to:${item.id}`,
        label: tr(`Llevar a «${item.name}»`, `Move to «${item.name}»`),
      })),
    ...(tab.setId ? [{ key: 'out', label: tr('Sacar del conjunto', 'Take out of the set') }] : []),
  ];
  const pickSet = (tab: Tab, key: string) =>
    props.onMoveToSet(tab.id, key === 'out' ? null : key.slice('to:'.length));

  /**
   * The terminals of one group, hanging from a line under its heading, each
   * one a card of its own with a gap between them. The terminals of a set
   * (`combined`) are the parts of one card instead: they work together.
   * Each card, or part, takes the colour of the agent open in it.
   */
  const terminals = (id: string | null, combined = false) => {
    const own = tabsOf(tabs, id);
    if (own.length === 0 || folded.has(id ?? 'general')) return null;
    // Dragged within their group, as in the tab bar, which shows the same order.
    const dragGroup = `side:${id ?? 'general'}`;
    const order = own.map((tab) => tab.id);
    return (
      <ul
        className={
          combined
            ? 'mt-[0.2em] ml-[1.1em] divide-y divide-fg/15 overflow-hidden rounded-lg border border-fg/20'
            : 'mt-[0.2em] ml-[1.1em] flex flex-col gap-[0.2em] border-l border-fg/15 pl-[0.5em]'
        }
      >
        {own.map((tab) => {
          const current = tab.id === activeId;
          const picked = props.picked.includes(tab.id);
          const choices = setChoices(tab);
          const duck = props.ducks[tab.id];
          // An AI agent open in it: the row takes the agent's colour.
          const agent = props.agents[tab.id];
          const name = props.names[tab.id] ?? tab.title;
          const tint = tintStyle(agent);
          const mark = dropMark(reorder.dragging, dragGroup, order, tab.id);
          return (
            <li
              key={tab.id}
              data-tab-row={tab.id}
              {...reorder.itemProps(tab.id, dragGroup)}
              style={tint}
              className={`group relative flex items-center gap-1 pr-[0.3em] pl-[0.7em] transition-colors ${
                picked ? 'outline-2 -outline-offset-2 outline-accent' : ''
              } ${reorder.dragging?.id === tab.id ? 'opacity-50' : ''} ${
                combined
                  ? ''
                  : 'rounded-lg before:absolute before:top-1/2 before:-left-[0.5em] before:w-[0.5em] before:border-t before:border-fg/15'
              } ${
                tint
                  ? combined
                    ? current
                      ? TINT.partCurrent
                      : TINT.part
                    : current
                      ? TINT.current
                      : TINT.rest
                  : current
                    ? 'bg-fg/10'
                    : combined
                      ? 'hover:bg-fg/[0.07]'
                      : 'bg-fg/[0.04] hover:bg-fg/[0.07]'
              }`}
            >
              {editing === `tab:${tab.id}` ? (
                <NameInput
                  initial={name}
                  label={tr(`Nombre de la terminal ${name}`, `Name of the terminal ${name}`)}
                  allowEmpty
                  onDone={(title) => {
                    if (title !== null) props.onRenameTab(tab.id, title);
                    setEditing(null);
                  }}
                />
              ) : (
                <button
                  type="button"
                  aria-current={current ? 'true' : undefined}
                  data-renames
                  data-drag-handle
                  title={tr(
                    `${picked ? 'Elegida. ' : ''}${agent ? `${AGENT_NAMES[agent] ?? agent} abierto. ` : ''}Doble clic o F2 para cambiar el nombre. Ctrl+clic o Mayús+clic para elegir varias y juntarlas en un conjunto. Arrástrala para cambiarla de sitio.`,
                    `${picked ? 'Chosen. ' : ''}${agent ? `${AGENT_NAMES[agent] ?? agent} open. ` : ''}Double click or F2 to change the name. Ctrl+click or Shift+click to choose several and put them together in a set. Drag it to move it.`,
                  )}
                  // Ctrl or Shift pick terminals, as in a file manager, to group them.
                  onMouseDown={(event) => {
                    if (event.shiftKey) event.preventDefault();
                  }}
                  onClick={(event) => {
                    if (event.ctrlKey || event.metaKey) props.onPick(tab.id, 'toggle');
                    else if (event.shiftKey) props.onPick(tab.id, 'range');
                    else props.onActivateTab(tab.id);
                  }}
                  onDoubleClick={() => setEditing(`tab:${tab.id}`)}
                  onKeyDown={onF2(() => setEditing(`tab:${tab.id}`))}
                  // A terminal that has not been started yet reads as dimmer.
                  className={`min-w-0 flex-1 truncate rounded-md py-[0.28em] text-left hover:text-fg ${
                    current ? 'text-fg' : tab.started ? 'text-fg/65' : 'text-fg/40'
                  } ${focusRing}`}
                >
                  {name}
                </button>
              )}
              {duck && <DuckMark duck={duck} look={props.look} />}
              {props.badges &&
                (tab.id in props.waiting ? (
                  <WaitingBadge
                    count={1}
                    label={tr('Un agente espera tu respuesta', 'An agent waits for your answer')}
                  />
                ) : tab.id in props.failed ? (
                  <FailedBadge label={failedLabel(1)} />
                ) : (
                  tab.id in props.done && <DoneBadge label={doneLabel(1)} />
                ))}
              {current && (
                <span className="text-fg/70 group-focus-within:hidden group-hover:hidden">
                  <SidebarIcon name="right" size={1} />
                </span>
              )}
              <button
                type="button"
                aria-label={tr(`Cambiar el nombre de ${name}`, `Change the name of ${name}`)}
                title={tr(
                  `Cambiar el nombre (${keysOf('rename-tab')} en la terminal en uso)`,
                  `Change the name (${keysOf('rename-tab')} in the terminal in use)`,
                )}
                onClick={() => setEditing(`tab:${tab.id}`)}
                className={`${smallButton} ${onHover}`}
              >
                <SidebarIcon name="rename" size={0.9} />
              </button>
              {choices.length > 0 && (
                <PopupMenu
                  groups={[{ items: choices }]}
                  onPick={(key) => {
                    pickSet(tab, key);
                    props.onMenuDone();
                  }}
                  onDone={props.onMenuDone}
                  label={tr(`Conjunto de ${name}`, `Set of ${name}`)}
                  title={
                    tab.setId
                      ? tr(
                          'Llevar a otro conjunto o sacar del conjunto',
                          'Move to another set or take out of the set',
                        )
                      : tr('Llevar a un conjunto', 'Move to a set')
                  }
                  className={`${smallButton} ${onHover}`}
                >
                  <SidebarIcon name="set" size={0.9} />
                </PopupMenu>
              )}
              <button
                type="button"
                aria-label={tr(`Cerrar ${name}`, `Close ${name}`)}
                onClick={() => props.onCloseTab(tab.id)}
                className={`${smallButton} ${onHover}`}
              >
                <SidebarIcon name="close" size={0.9} />
              </button>
              {mark && (
                // Where the dragged terminal lands.
                <span
                  aria-hidden
                  className={`pointer-events-none absolute inset-x-1 h-0.5 rounded bg-accent ${
                    mark === 'before' ? 'top-0' : 'bottom-0'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ul>
    );
  };

  /**
   * The menu of where the new terminals of a project start: its own
   * folder, or another one the user chose (a subfolder, for example).
   */
  const startMenu = (project: Project) => (
    <PopupMenu
      groups={[
        {
          label: tr('Las terminales nuevas arrancan en', 'New terminals start in'),
          items: [
            {
              key: 'own',
              label: tr(
                `La carpeta del proyecto (${folderName(project.path)})`,
                `The folder of the project (${folderName(project.path)})`,
              ),
              checked: !project.start,
            },
            ...(project.start
              ? [{ key: 'start', label: folderName(project.start), checked: true }]
              : []),
            { key: 'pick', label: tr('Otra carpeta…', 'Another folder…') },
          ],
        },
      ]}
      onPick={(key) => {
        if (key === 'own') props.onClearProjectStart(project.id);
        if (key === 'pick') props.onPickProjectStart(project.id);
        props.onMenuDone();
      }}
      onDone={props.onMenuDone}
      label={tr(`Ruta de inicio de ${project.name}`, `Start folder of ${project.name}`)}
      title={tr(
        `Ruta de inicio: ${project.start ?? project.path}`,
        `Start folder: ${project.start ?? project.path}`,
      )}
      className={`${smallButton} ${onHover}`}
    >
      <SidebarIcon name="start" size={0.9} />
    </PopupMenu>
  );

  /** The heading row of a group: its icon, its name and its actions. */
  const heading = (group: Group) => {
    const id = groupId(group);
    const name = groupName(group);
    const current = id === activeProjectId;
    const key = id ?? 'general';
    // A project counts the terminals of its sets too.
    const own = group.kind === 'set' ? tabsOf(tabs, id) : projectOrder({ tabs, sets }, id);
    const count = own.length;
    const waiting = props.badges
      ? countWaiting(
          props.waiting,
          own.map((tab) => tab.id),
        )
      : 0;
    // A request comes first, then work that failed: the «:D» only shows
    // while none waits or failed.
    const failed = props.badges
      ? countWaiting(
          props.failed,
          own.map((tab) => tab.id),
        )
      : 0;
    const finished = props.badges
      ? countWaiting(
          props.done,
          own.map((tab) => tab.id),
        )
      : 0;
    // Folded away, its terminals still show what they are at: one duck for all.
    const duck = folded.has(key)
      ? groupDuck(
          props.ducks,
          own.map((tab) => tab.id),
        )
      : null;
    const icon: SidebarIconName =
      group.kind === 'general' ? 'general' : group.kind === 'project' ? 'project' : 'set';
    const editKey = group.kind === 'general' ? null : `${group.kind}:${id}`;
    const startEditing = () => editKey && setEditing(editKey);
    const title =
      group.kind === 'project'
        ? group.project.start
          ? tr(
              `${group.project.path}\nSus terminales nuevas arrancan en ${group.project.start}`,
              `${group.project.path}\nIts new terminals start in ${group.project.start}`,
            )
          : group.project.path
        : group.kind === 'set'
          ? group.set.projectId === null
            ? tr('Conjunto de terminales de General', 'Set of terminals of General')
            : tr(
                `Conjunto de terminales de ${projects.find((p) => p.id === group.set.projectId)?.name ?? 'un proyecto'}`,
                `Set of terminals of ${projects.find((p) => p.id === group.set.projectId)?.name ?? 'a project'}`,
              )
          : tr('Terminales fuera de un proyecto', 'Terminals outside a project');
    const remove = id !== null && (
      <button
        type="button"
        aria-label={tr(
          `Quitar ${group.kind === 'set' ? 'el conjunto' : 'el proyecto'} ${name}`,
          `Remove ${group.kind === 'set' ? 'the set' : 'the project'} ${name}`,
        )}
        title={
          group.kind === 'set'
            ? tr('Quitar conjunto', 'Remove set')
            : tr('Quitar proyecto', 'Remove project')
        }
        onClick={() => setRemoving(id)}
        className={`${smallButton} ${onHover}`}
      >
        <SidebarIcon name="close" size={0.9} />
      </button>
    );
    return (
      <div
        className={`group ${row} ${current ? 'bg-fg/10 text-fg' : 'text-fg/60 hover:bg-fg/[0.07] hover:text-fg'}`}
      >
        <SidebarIcon name={icon} />
        {editKey && editing === editKey ? (
          <NameInput
            initial={name}
            label={tr(
              `Nombre ${group.kind === 'set' ? 'del conjunto' : 'del proyecto'} ${name}`,
              `Name of the ${group.kind === 'set' ? 'set' : 'project'} ${name}`,
            )}
            onDone={(next) => {
              if (next && group.kind === 'project') props.onRenameProject(group.project.id, next);
              if (next && group.kind === 'set') props.onRenameSet(group.set.id, next);
              setEditing(null);
            }}
          />
        ) : (
          <button
            type="button"
            aria-current={current ? 'true' : undefined}
            title={title}
            onClick={() => props.onSelectProject(id)}
            onDoubleClick={startEditing}
            onKeyDown={onF2(startEditing)}
            data-renames={editKey ? true : undefined}
            className={`min-w-0 flex-1 truncate rounded-md text-left font-medium ${focusRing}`}
          >
            {name}
          </button>
        )}
        {group.kind === 'project' && startMenu(group.project)}
        {group.kind !== 'set' && (
          <button
            type="button"
            aria-label={tr(`Nuevo conjunto en ${name}`, `New set in ${name}`)}
            title={
              group.kind === 'project'
                ? tr(
                    'Nuevo conjunto: un grupo de terminales de este proyecto, con su nombre',
                    'New set: a group of terminals of this project, with its own name',
                  )
                : tr(
                    'Nuevo conjunto: un grupo de terminales de General, con su nombre',
                    'New set: a group of terminals of General, with its own name',
                  )
            }
            onClick={() => props.onAddSet(group.kind === 'project' ? group.project.id : null)}
            className={`${smallButton} ${onHover}`}
          >
            <SidebarIcon name="newSet" size={0.9} />
          </button>
        )}
        <NewTabMenu
          menu={props.menu}
          onPick={(item) => props.onPickIn(id, item)}
          onDone={props.onMenuDone}
          label={tr(`Nueva terminal en ${name}`, `New terminal in ${name}`)}
          title={tr(
            'Nueva terminal aquí: elige un shell o un agente de IA',
            'New terminal here: choose a shell or an AI agent',
          )}
          className={`${smallButton} border border-fg/20 ${onHover}`}
        >
          <SidebarIcon name="plus" size={0.9} />
        </NewTabMenu>
        {remove}
        {duck && <DuckMark duck={duck} look={props.look} />}
        {waiting > 0 ? (
          <WaitingBadge count={waiting} label={waitingLabel(waiting)} />
        ) : failed > 0 ? (
          <FailedBadge label={failedLabel(failed)} />
        ) : (
          finished > 0 && <DoneBadge label={doneLabel(finished)} />
        )}
        {count > 0 && (
          <span
            title={count === 1 ? '1 terminal' : tr(`${count} terminales`, `${count} terminals`)}
            className="grid min-w-[1.6em] place-items-center rounded-md bg-accent px-[0.35em] text-[0.85em] font-bold text-bg"
          >
            {count}
          </span>
        )}
        {count > 0 && (
          <button
            type="button"
            aria-expanded={!folded.has(key)}
            aria-label={
              folded.has(key)
                ? tr(`Mostrar las terminales de ${name}`, `Show the terminals of ${name}`)
                : tr(`Ocultar las terminales de ${name}`, `Hide the terminals of ${name}`)
            }
            onClick={() => toggleFold(key)}
            className={smallButton}
          >
            <SidebarIcon name={folded.has(key) ? 'down' : 'up'} size={1} />
          </button>
        )}
      </div>
    );
  };

  /** Asks before a group goes: what happens to its terminals, in words. */
  const confirmRemove = (id: string, name: string, kind: 'project' | 'set') => {
    const general = kind === 'set' && sets.find((item) => item.id === id)?.projectId === null;
    return (
      removing === id && (
        <div
          role="alertdialog"
          aria-label={
            kind === 'set'
              ? tr('Quitar conjunto', 'Remove set')
              : tr('Quitar proyecto', 'Remove project')
          }
          className="my-1 rounded-xl bg-fg/10 p-[0.7em] text-[0.85em]"
        >
          <p>
            {kind === 'set'
              ? general
                ? tr(
                    `¿Quitar «${name}»? Sus terminales siguen abiertas y vuelven a General.`,
                    `Remove «${name}»? Its terminals stay open and go back to General.`,
                  )
                : tr(
                    `¿Quitar «${name}»? Sus terminales siguen abiertas y vuelven a su proyecto.`,
                    `Remove «${name}»? Its terminals stay open and go back to their project.`,
                  )
              : tr(
                  `¿Quitar «${name}»? Se cierran sus terminales, también las de sus conjuntos. La carpeta no se borra.`,
                  `Remove «${name}»? Its terminals close, also those of its sets. The folder is not deleted.`,
                )}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => {
                if (kind === 'set') props.onRemoveSet(id);
                else props.onRemoveProject(id);
                setRemoving(null);
              }}
              className={`rounded-lg border border-fg/25 px-2 py-0.5 hover:bg-fg/10 ${focusRing}`}
            >
              {tr('Quitar', 'Remove')}
            </button>
            <button
              type="button"
              onClick={() => setRemoving(null)}
              className={`rounded-lg px-2 py-0.5 hover:bg-fg/10 ${focusRing}`}
            >
              {tr('Cancelar', 'Cancel')}
            </button>
          </div>
        </div>
      )
    );
  };

  return (
    <nav
      aria-label={tr('Proyectos', 'Projects')}
      style={{
        width: props.width,
        fontFamily: plainFamily(props.fontFamily),
        fontSize: sidebarTextSize(props.fontSize),
      }}
      className="flex shrink-0 flex-col bg-fg/[0.04]"
    >
      <ScrollArea
        axis="y"
        scrollerRef={setList}
        frameClassName="min-h-0 flex-1"
        className="space-y-[0.2em] px-[0.5em] py-[0.3em]"
      >
        <section className="pt-[0.3em]">
          {heading({ kind: 'general' })}
          {/* Its sets hang from it, before its other terminals, and fold with it. */}
          {!folded.has('general') &&
            setsOf(sets, null).map((item) => (
              <div key={item.id} className="mt-[0.2em] ml-[1.1em]">
                {heading({ kind: 'set', set: item })}
                {confirmRemove(item.id, item.name, 'set')}
                {terminals(item.id, true)}
              </div>
            ))}
          {terminals(null)}
        </section>

        <SectionTitle
          title={tr('Proyectos', 'Projects')}
          add={tr('Nuevo proyecto', 'New project')}
          addTitle={tr('Nuevo proyecto: elige su carpeta', 'New project: choose its folder')}
          onAdd={props.onAddProject}
        />
        {projects.map((project) => (
          <section key={project.id}>
            {heading({ kind: 'project', project })}
            {confirmRemove(project.id, project.name, 'project')}
            {/* Its sets hang from it, before its other terminals, and fold with it. */}
            {!folded.has(project.id) &&
              setsOf(sets, project.id).map((item) => (
                <div key={item.id} className="mt-[0.2em] ml-[1.1em]">
                  {heading({ kind: 'set', set: item })}
                  {confirmRemove(item.id, item.name, 'set')}
                  {terminals(item.id, true)}
                </div>
              ))}
            {terminals(project.id)}
          </section>
        ))}

        {/* How a set is made, until the user makes the first one. */}
        {sets.length === 0 &&
          (tabsOf(tabs, null).length > 1 ||
            projects.some((project) => tabsOf(tabs, project.id).length > 1)) && (
            <p className={note}>
              {tr(
                'Para juntar terminales en un conjunto, elígelas con Ctrl+clic o Mayús+clic y pulsa «Crear conjunto».',
                'To put terminals together in a set, choose them with Ctrl+click or Shift+click and press «Create set».',
              )}
            </p>
          )}

        {/* A hint for the start: gone with the first project, or a second terminal. */}
        {projects.length === 0 && tabs.length <= 1 && (
          <p className={note}>
            {tr(
              'Un proyecto es una carpeta con sus terminales. Créalo con el botón + de arriba.',
              'A project is a folder with its terminals. Create one with the + button above.',
            )}
          </p>
        )}
      </ScrollArea>

      <SettingsCard onMenuDone={props.onMenuDone}>
        {(done, hide) => (
          <>
            {props.templates.length > 0 && (
              <TemplateMenu
                templates={props.templates}
                current={props.currentTemplate}
                onPick={props.onApplyTemplate}
                onDone={done}
                rowClass={`${quietRow} ${focusRing}`}
              />
            )}
            {props.shells.length > 1 && (
              <Menu
                icon="terminal"
                label={tr('Shell por defecto', 'Default shell')}
                menu="default-shell"
                title={tr(
                  `Shell por defecto: ${props.shells.find((shell) => shell.id === props.defaultShell)?.name ?? 'ninguno'}. Es el que abren las pestañas nuevas.`,
                  `Default shell: ${props.shells.find((shell) => shell.id === props.defaultShell)?.name ?? 'none'}. It is the one new tabs open.`,
                )}
                items={props.shells.map((shell) => ({
                  key: shell.id,
                  label: shell.name,
                  checked: shell.id === props.defaultShell,
                }))}
                onPick={props.onSetDefaultShell}
                onDone={done}
              />
            )}
            <Menu
              icon="language"
              label={tr(
                `Idioma: ${LANG_NAMES[props.language]}`,
                `Language: ${LANG_NAMES[props.language]}`,
              )}
              menu="language"
              title={tr(
                'Idioma de la terminal: la ventana, la ayuda, los avisos y los comentarios de la configuración.',
                'Language of the terminal: the window, the help, the notices and the comments of the settings.',
              )}
              items={LANGS.map((lang) => ({
                key: lang,
                label: LANG_NAMES[lang],
                checked: lang === props.language,
              }))}
              onPick={(key) => props.onSetLanguage(key as Lang)}
              onDone={done}
            />
            <Menu
              icon="start"
              label={tr('Ruta por defecto', 'Default folder')}
              menu="start-folder"
              title={tr(
                `Ruta por defecto: ${props.startFolder ?? 'tu carpeta de usuario'}. Es donde arrancan las terminales de General; las de un proyecto arrancan en su ruta.`,
                `Default folder: ${props.startFolder ?? 'your user folder'}. It is where the terminals of General start; those of a project start in its folder.`,
              )}
              items={[
                {
                  key: 'home',
                  label: tr('Carpeta de usuario', 'User folder'),
                  checked: !props.startFolder,
                },
                ...(props.startFolder
                  ? [{ key: 'current', label: folderName(props.startFolder), checked: true }]
                  : []),
                { key: 'pick', label: tr('Elegir carpeta…', 'Choose folder…') },
                {
                  key: 'ask',
                  label: tr(
                    'Al cerrar, preguntar si guardar las rutas',
                    'On closing, ask whether to save the folders',
                  ),
                  checked: props.askOnClose,
                },
              ]}
              onPick={(key) => {
                if (key === 'home') props.onClearStartFolder();
                if (key === 'pick') props.onPickStartFolder();
                if (key === 'ask') props.onAskOnClose(!props.askOnClose);
              }}
              onDone={done}
            />
            <button
              type="button"
              title={tr(
                `Abre el archivo de configuración: colores, fuente, fondo, agentes (${keysOf('open-config')})`,
                `Opens the settings file: colours, font, background, agents (${keysOf('open-config')})`,
              )}
              onClick={() => {
                hide();
                props.onOpenConfig();
              }}
              className={`${quietRow} ${focusRing}`}
            >
              <SidebarIcon name="customise" />
              <span className="min-w-0 flex-1 truncate">{tr('Personalizar', 'Customise')}</span>
            </button>
            <button
              type="button"
              title={tr(
                `Muestra todos los atajos de teclado y los cambia (${keysOf('help')})`,
                `Shows all the keyboard shortcuts and changes them (${keysOf('help')})`,
              )}
              onClick={() => {
                hide();
                props.onShowShortcuts();
              }}
              className={`${quietRow} ${focusRing}`}
            >
              <SidebarIcon name="shortcuts" />
              <span className="min-w-0 flex-1 truncate">
                {tr('Atajos de teclado', 'Keyboard shortcuts')}
              </span>
              <kbd className="rounded-md border border-fg/20 px-[0.4em] text-[0.8em] text-fg/55">
                {keysOf('help', true)}
              </kbd>
            </button>
            <button
              type="button"
              title={tr(
                'Las extensiones de tus agentes: servidores MCP, skills, plugins y hooks, con sus avisos de seguridad.',
                'The extensions of your agents: MCP servers, skills, plugins and hooks, with their security notices.',
              )}
              onClick={() => {
                hide();
                props.onShowExtensions();
              }}
              className={`${quietRow} ${focusRing}`}
            >
              <SidebarIcon name="extensions" />
              <span className="min-w-0 flex-1 truncate">{tr('Extensiones', 'Extensions')}</span>
            </button>
            {props.agentTools !== null && (
              <button
                type="button"
                role="switch"
                aria-checked={props.agentTools}
                disabled={props.agentToolsBusy}
                title={
                  props.agentTools
                    ? tr(
                        'Los agentes de las terminales (Claude Code, Codex, Gemini CLI, OpenCode, Copilot CLI) usan el navegador del panel y el de segundo plano, y hablan con las demás terminales. Pulsa para apagarlo.',
                        'The agents of the terminals (Claude Code, Codex, Gemini CLI, OpenCode, Copilot CLI) use the browser of the panel and the background one, and talk with the other terminals. Press to turn it off.',
                      )
                    : tr(
                        'Deja que los agentes de las terminales (Claude Code, Codex, Gemini CLI, OpenCode, Copilot CLI) usen el navegador del panel y el de segundo plano, y hablen con las demás terminales.',
                        'Lets the agents of the terminals (Claude Code, Codex, Gemini CLI, OpenCode, Copilot CLI) use the browser of the panel and the background one, and talk with the other terminals.',
                      )
                }
                onClick={() => props.onAgentTools(!props.agentTools)}
                className={`${quietRow} ${focusRing} disabled:opacity-60`}
              >
                <SidebarIcon name="agents" />
                <span className="min-w-0 flex-1 truncate">{tr('Agentes', 'Agents')}</span>
                <span
                  aria-hidden="true"
                  className={`relative h-[0.9em] w-[1.6em] shrink-0 rounded-full transition-colors ${
                    props.agentTools ? 'bg-accent' : 'bg-fg/25'
                  }`}
                >
                  <span
                    className={`absolute top-[0.12em] size-[0.66em] rounded-full bg-bg transition-[left] ${
                      props.agentTools ? 'left-[0.82em]' : 'left-[0.12em]'
                    }`}
                  />
                </span>
              </button>
            )}
          </>
        )}
      </SettingsCard>
    </nav>
  );
}
