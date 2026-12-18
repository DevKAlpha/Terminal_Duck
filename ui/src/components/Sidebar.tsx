import { useState, type KeyboardEvent } from 'react';
import type { AppFolder, ShellProfile, Template } from '../ipc';
import type { MenuGroup, MenuItem } from '../stores/menu';
import { panelTextSize } from '../stores/settings';
import {
  defaultPlace,
  tabsOf,
  type Project,
  type SetPlace,
  type Tab,
  type TerminalSet,
} from '../stores/tabs';
import { countWaiting, groupDuck, waitingLabel, type Duck } from '../stores/attention';
import { AGENT_NAMES } from '../stores/permissions';
import type { DuckLook } from '../stores/banner';
import { WaitingBadge } from './AttentionMarks';
import { DuckMark } from './DuckMark';
import { NameInput } from './NameInput';
import { TINT, tintStyle } from '../stores/agentTint';
import { NewTabMenu } from './NewTabMenu';
import { PopupMenu, type PopupItem } from './PopupMenu';
import { SidebarIcon, type SidebarIconName } from './SidebarIcon';
import { TemplateMenu } from './TemplateMenu';
import { useShortcutKeys } from '../stores/keys';

interface SidebarProps {
  projects: Project[];
  /** Terminals grouped by hand, from several folders. */
  sets: TerminalSet[];
  /** Where the next terminal of each set starts, when the user chose. */
  setPlaces: Record<string, SetPlace>;
  tabs: Tab[];
  activeProjectId: string | null;
  activeId: number | null;
  /** Shows a group: a project, a set, or `null` for the general group. */
  onSelectProject: (id: string | null) => void;
  /** Asks the user for a folder and creates a project for it. */
  onAddProject: () => void;
  onRenameProject: (id: string, name: string) => void;
  onRemoveProject: (id: string) => void;
  /** Creates an empty set and returns its id. */
  onAddSet: () => string;
  onRenameSet: (id: string, name: string) => void;
  onRemoveSet: (id: string) => void;
  /** Puts a terminal in a set, or back in its project with `null`. */
  onMoveToSet: (tabId: number, setId: string | null) => void;
  /** Where the next terminal of a set starts. */
  onSetPlace: (setId: string, place: SetPlace) => void;
  /** Asks the user for a folder for a set. Resolves with whether they chose one. */
  onAddSetFolder: (setId: string) => Promise<boolean>;
  /** What a new terminal can be: shells, agents, installs. */
  menu: MenuGroup[];
  /** Opens a new terminal of the chosen kind in the given group. */
  onPickIn: (projectId: string | null, item: MenuItem) => void;
  onActivateTab: (id: number) => void;
  onRenameTab: (id: number, title: string) => void;
  onCloseTab: (id: number) => void;
  onOpenConfig: () => void;
  /** Shows one of the folders of the app in the file manager. */
  onOpenAppFolder: (which: AppFolder) => void;
  /** Shows the list of keyboard shortcuts. */
  onShowShortcuts: () => void;
  /** Width in pixels, chosen by the user with the divider next to it. */
  width: number;
  /** Font of the look in use: the sidebar is written with it too. */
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
  /** A menu of the sidebar closed: the keyboard goes back to the terminal. */
  onMenuDone: () => void;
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
  'flex w-full items-center gap-[0.7em] rounded-xl px-[0.7em] py-[0.5em] text-left transition-colors';
const quietRow = `${row} text-fg/60 hover:bg-fg/[0.07] hover:text-fg`;
const note = 'px-[0.7em] text-[0.85em] text-fg/55';

/** What is being renamed in place: `project:<id>`, `set:<id>` or `tab:<id>`. */
type Editing = string | null;

/** A group of terminals in the sidebar. */
type Group =
  { kind: 'general' } | { kind: 'project'; project: Project } | { kind: 'set'; set: TerminalSet };

const groupId = (group: Group) =>
  group.kind === 'general' ? null : group.kind === 'project' ? group.project.id : group.set.id;
const groupName = (group: Group) =>
  group.kind === 'general'
    ? 'General'
    : group.kind === 'project'
      ? group.project.name
      : group.set.name;

/** The last part of a path: `C:\web\docs` is `docs`. */
const folderName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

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
    <div className="flex items-center justify-between px-[0.5em] pt-[0.7em] pb-[0.2em]">
      <span className="text-[0.8em] font-bold tracking-[0.14em] text-fg/45 uppercase">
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

/**
 * Projects on the left, each with its terminals, like folders of chats, the
 * sets of terminals the user groups by hand, and the options of the app
 * under them. Terminals outside any project live in the "General" group.
 * Presentational: the only state here is which name is being edited, which
 * group is being removed and which groups are folded.
 */
export function Sidebar(props: SidebarProps) {
  const keysOf = useShortcutKeys();
  const { projects, sets, tabs, activeProjectId, activeId } = props;
  const [editing, setEditing] = useState<Editing>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  // Groups whose terminals are folded away. `general` is the group without project.
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const toggleFold = (key: string) =>
    setFolded((before) => {
      const next = new Set(before);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  /** Where a terminal of a set starts, in a few words, for its tooltip. */
  const origin = (tab: Tab) => {
    if (tab.folder) return tab.folder;
    const project = projects.find((candidate) => candidate.id === tab.projectId);
    return project ? `Proyecto ${project.name}` : 'Carpeta de usuario';
  };

  /** The choices of the menu that puts a terminal in a set, or takes it out. */
  const setChoices = (tab: Tab): PopupItem[] => [
    ...sets
      .filter((item) => item.id !== tab.setId)
      .map((item) => ({ key: `to:${item.id}`, label: `Llevar a «${item.name}»` })),
    { key: 'new', label: 'Llevar a un conjunto nuevo' },
    ...(tab.setId
      ? [
          {
            key: 'out',
            label: tab.projectId
              ? `Devolver a su proyecto (${projects.find((p) => p.id === tab.projectId)?.name ?? ''})`
              : 'Devolver a General',
          },
        ]
      : []),
  ];
  const pickSet = (tab: Tab, key: string) => {
    if (key === 'out') return props.onMoveToSet(tab.id, null);
    if (key === 'new') {
      const id = props.onAddSet();
      props.onMoveToSet(tab.id, id);
      setEditing(`set:${id}`);
      return;
    }
    props.onMoveToSet(tab.id, key.slice('to:'.length));
  };

  /**
   * The terminals of one group, hanging from a line under its heading, each
   * one a card of its own with a gap between them. The terminals of a set
   * (`combined`) are the parts of one card instead: they work together.
   * Each card, or part, takes the colour of the agent open in it.
   */
  const terminals = (id: string | null, combined = false) => {
    const own = tabsOf(tabs, id);
    if (own.length === 0 || folded.has(id ?? 'general')) return null;
    return (
      <ul
        className={
          combined
            ? 'mt-[0.3em] ml-[1.3em] divide-y divide-fg/15 overflow-hidden rounded-xl border border-fg/20'
            : 'mt-[0.3em] ml-[1.3em] flex flex-col gap-[0.4em] border-l border-fg/15 pl-[0.6em]'
        }
      >
        {own.map((tab) => {
          const current = tab.id === activeId;
          const duck = props.ducks[tab.id];
          // An AI agent open in it: the row takes the agent's colour.
          const agent = props.agents[tab.id];
          const tint = tintStyle(agent);
          return (
            <li
              key={tab.id}
              style={tint}
              className={`group relative flex items-center gap-1 pr-[0.3em] pl-[0.7em] transition-colors ${
                combined
                  ? ''
                  : 'rounded-xl before:absolute before:top-1/2 before:-left-[0.6em] before:w-[0.6em] before:border-t before:border-fg/15'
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
                  initial={tab.title}
                  label={`Nombre de la terminal ${tab.title}`}
                  onDone={(title) => {
                    if (title) props.onRenameTab(tab.id, title);
                    setEditing(null);
                  }}
                />
              ) : (
                <button
                  type="button"
                  aria-current={current ? 'true' : undefined}
                  data-renames
                  title={`${tab.setId ? `${origin(tab)}. ` : ''}${agent ? `${AGENT_NAMES[agent] ?? agent} abierto. ` : ''}Doble clic o F2 para cambiar el nombre`}
                  onClick={() => props.onActivateTab(tab.id)}
                  onDoubleClick={() => setEditing(`tab:${tab.id}`)}
                  onKeyDown={onF2(() => setEditing(`tab:${tab.id}`))}
                  // A terminal that has not been started yet reads as dimmer.
                  className={`min-w-0 flex-1 truncate rounded-lg py-[0.45em] text-left hover:text-fg ${
                    current ? 'text-fg' : tab.started ? 'text-fg/65' : 'text-fg/40'
                  } ${focusRing}`}
                >
                  {tab.title}
                </button>
              )}
              {duck && <DuckMark duck={duck} look={props.look} />}
              {props.badges && tab.id in props.waiting && (
                <WaitingBadge count={1} label="Un agente espera tu respuesta" />
              )}
              {current && (
                <span className="text-fg/70 group-focus-within:hidden group-hover:hidden">
                  <SidebarIcon name="right" size={1} />
                </span>
              )}
              <button
                type="button"
                aria-label={`Cambiar el nombre de ${tab.title}`}
                title={`Cambiar el nombre (${keysOf('rename-tab')} en la terminal en uso)`}
                onClick={() => setEditing(`tab:${tab.id}`)}
                className={`${smallButton} ${onHover}`}
              >
                <SidebarIcon name="rename" size={0.9} />
              </button>
              <PopupMenu
                groups={[{ items: setChoices(tab) }]}
                onPick={(key) => {
                  pickSet(tab, key);
                  // A new set's name is being typed: the keyboard stays there.
                  if (key !== 'new') props.onMenuDone();
                }}
                onDone={props.onMenuDone}
                label={`Conjunto de ${tab.title}`}
                title={tab.setId ? 'Llevar a otro conjunto o devolver' : 'Llevar a un conjunto'}
                className={`${smallButton} ${onHover}`}
              >
                <SidebarIcon name="set" size={0.9} />
              </PopupMenu>
              <button
                type="button"
                aria-label={`Cerrar ${tab.title}`}
                onClick={() => props.onCloseTab(tab.id)}
                className={`${smallButton} ${onHover}`}
              >
                <SidebarIcon name="close" size={0.9} />
              </button>
            </li>
          );
        })}
      </ul>
    );
  };

  /**
   * The menu of a set's +: where the new terminal starts (it stays open
   * while the user picks), then what it is.
   */
  const setMenu = (item: TerminalSet) => {
    const place = defaultPlace({ tabs, setPlaces: props.setPlaces }, item.id);
    const menuName = `set-new-${item.id}`;
    const places: PopupItem[] = [
      ...projects.map((project) => ({
        key: `project:${project.id}`,
        label: `Proyecto ${project.name}`,
        checked: !place.folder && place.projectId === project.id,
        stay: true,
      })),
      ...item.folders.map((folder, index) => ({
        key: `folder:${index}`,
        label: folderName(folder),
        checked: place.folder === folder,
        stay: true,
      })),
      {
        key: 'home',
        label: 'Carpeta de usuario',
        checked: !place.folder && place.projectId === null,
        stay: true,
      },
      { key: 'pick', label: 'Otra carpeta…' },
    ];
    const kinds = props.menu.flatMap((group) => group.items);
    return (
      <PopupMenu
        groups={[
          { label: 'Dónde empieza', items: places },
          ...props.menu.map((group) => ({
            label: group.label,
            items: group.items.map((kind) => ({ key: `kind:${kind.key}`, label: kind.label })),
          })),
        ]}
        onPick={(key) => {
          if (key.startsWith('project:')) {
            props.onSetPlace(item.id, { projectId: key.slice('project:'.length) });
          } else if (key.startsWith('folder:')) {
            const folder = item.folders[Number(key.slice('folder:'.length))];
            if (folder) props.onSetPlace(item.id, { projectId: null, folder });
          } else if (key === 'home') {
            props.onSetPlace(item.id, { projectId: null });
          } else if (key === 'pick') {
            // The menu comes back once the folder is chosen, to say what opens there.
            void props.onAddSetFolder(item.id).then((chosen) => {
              if (!chosen) return props.onMenuDone();
              requestAnimationFrame(() =>
                document.querySelector<HTMLElement>(`[data-menu="${menuName}"]`)?.click(),
              );
            });
          } else {
            const kind = kinds.find((candidate) => `kind:${candidate.key}` === key);
            if (kind) props.onPickIn(item.id, kind);
          }
        }}
        onDone={props.onMenuDone}
        name={menuName}
        label={`Nueva terminal en ${item.name}`}
        title="Nueva terminal en este conjunto: elige dónde empieza y qué es"
        className={`${smallButton} border border-fg/20`}
      >
        <SidebarIcon name="plus" size={0.9} />
      </PopupMenu>
    );
  };

  /** The heading row of a group: its icon, its name and its actions. */
  const heading = (group: Group) => {
    const id = groupId(group);
    const name = groupName(group);
    const current = id === activeProjectId;
    const key = id ?? 'general';
    const own = tabsOf(tabs, id);
    const count = own.length;
    const waiting = props.badges
      ? countWaiting(
          props.waiting,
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
        ? group.project.path
        : group.kind === 'set'
          ? 'Conjunto de terminales de varias carpetas'
          : 'Terminales fuera de un proyecto';
    // A set's + is always there: its × comes in before it, so the + stays
    // put under the pointer going to it.
    const remove = id !== null && (
      <button
        type="button"
        aria-label={`Quitar ${group.kind === 'set' ? 'el conjunto' : 'el proyecto'} ${name}`}
        title={group.kind === 'set' ? 'Quitar conjunto' : 'Quitar proyecto'}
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
            label={`Nombre ${group.kind === 'set' ? 'del conjunto' : 'del proyecto'} ${name}`}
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
        {group.kind === 'set' && remove}
        {group.kind === 'set' ? (
          // Always in sight: a set is made of what the user puts in it.
          setMenu(group.set)
        ) : (
          <NewTabMenu
            menu={props.menu}
            onPick={(item) => props.onPickIn(id, item)}
            onDone={props.onMenuDone}
            label={`Nueva terminal en ${name}`}
            title="Nueva terminal aquí: elige un shell o un agente de IA"
            className={`${smallButton} border border-fg/20 ${onHover}`}
          >
            <SidebarIcon name="plus" size={0.9} />
          </NewTabMenu>
        )}
        {group.kind === 'project' && remove}
        {duck && <DuckMark duck={duck} look={props.look} />}
        {waiting > 0 && <WaitingBadge count={waiting} label={waitingLabel(waiting)} />}
        {count > 0 && (
          <span
            title={count === 1 ? '1 terminal' : `${count} terminales`}
            className="grid min-w-[1.6em] place-items-center rounded-md bg-accent px-[0.35em] text-[0.85em] font-bold text-bg"
          >
            {count}
          </span>
        )}
        {count > 0 && (
          <button
            type="button"
            aria-expanded={!folded.has(key)}
            aria-label={`${folded.has(key) ? 'Mostrar' : 'Ocultar'} las terminales de ${name}`}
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
  const confirmRemove = (id: string, name: string, kind: 'project' | 'set') =>
    removing === id && (
      <div
        role="alertdialog"
        aria-label={kind === 'set' ? 'Quitar conjunto' : 'Quitar proyecto'}
        className="my-1 rounded-xl bg-fg/10 p-[0.7em] text-[0.85em]"
      >
        <p>
          {kind === 'set'
            ? `¿Quitar «${name}»? Sus terminales siguen abiertas y vuelven a su proyecto o a General.`
            : `¿Quitar «${name}»? Se cierran sus terminales, también las que estén en un conjunto. La carpeta no se borra.`}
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
            Quitar
          </button>
          <button
            type="button"
            onClick={() => setRemoving(null)}
            className={`rounded-lg px-2 py-0.5 hover:bg-fg/10 ${focusRing}`}
          >
            Cancelar
          </button>
        </div>
      </div>
    );

  /** A new set, on screen, with its name ready to be typed. */
  const addSet = () => setEditing(`set:${props.onAddSet()}`);

  return (
    <nav
      aria-label="Proyectos"
      style={{
        width: props.width,
        fontFamily: props.fontFamily,
        fontSize: panelTextSize(props.fontSize),
      }}
      className="flex shrink-0 flex-col bg-fg/[0.04]"
    >
      <div className="min-h-0 flex-1 space-y-[0.3em] overflow-y-auto px-[0.6em] py-[0.3em]">
        <section className="pt-[0.4em]">
          {heading({ kind: 'general' })}
          {terminals(null)}
        </section>

        <SectionTitle
          title="Conjuntos"
          add="Nuevo conjunto"
          addTitle="Nuevo conjunto: junta terminales de varios proyectos o carpetas"
          onAdd={addSet}
        />
        {sets.length === 0 && (
          <p className={note}>
            Junta terminales de varios proyectos, por ejemplo un agente en cada uno. Créalo con el
            botón +.
          </p>
        )}
        {sets.map((item) => (
          <section key={item.id}>
            {heading({ kind: 'set', set: item })}
            {confirmRemove(item.id, item.name, 'set')}
            {terminals(item.id, true)}
          </section>
        ))}

        <SectionTitle
          title="Proyectos"
          add="Nuevo proyecto"
          addTitle="Nuevo proyecto: elige su carpeta"
          onAdd={props.onAddProject}
        />
        {projects.map((project) => (
          <section key={project.id}>
            {heading({ kind: 'project', project })}
            {confirmRemove(project.id, project.name, 'project')}
            {terminals(project.id)}
          </section>
        ))}

        {/* A hint for the start: gone with the first project, or a second terminal. */}
        {projects.length === 0 && tabs.length <= 1 && (
          <p className={note}>
            Un proyecto es una carpeta con sus terminales. Créalo con el botón + de arriba.
          </p>
        )}
      </div>

      <div className="shrink-0 space-y-[0.15em] border-t border-fg/10 px-[0.6em] py-[0.6em]">
        {props.templates.length > 0 && (
          <TemplateMenu
            templates={props.templates}
            current={props.currentTemplate}
            onPick={props.onApplyTemplate}
            onDone={props.onMenuDone}
            rowClass={`${quietRow} ${focusRing}`}
          />
        )}
        {props.shells.length > 1 && (
          <Menu
            icon="terminal"
            label="Shell por defecto"
            menu="default-shell"
            title={`Shell por defecto: ${props.shells.find((shell) => shell.id === props.defaultShell)?.name ?? 'ninguno'}. Es el que abren las pestañas nuevas.`}
            items={props.shells.map((shell) => ({
              key: shell.id,
              label: shell.name,
              checked: shell.id === props.defaultShell,
            }))}
            onPick={props.onSetDefaultShell}
            onDone={props.onMenuDone}
          />
        )}
        <button
          type="button"
          title={`Abre el archivo de configuración: colores, fuente, fondo, agentes (${keysOf('open-config')})`}
          onClick={props.onOpenConfig}
          className={`${quietRow} ${focusRing}`}
        >
          <SidebarIcon name="customise" />
          <span className="min-w-0 flex-1 truncate">Personalizar</span>
        </button>
        {/* Where the app keeps its files, one click away. */}
        <Menu
          icon="folders"
          label="Carpetas"
          menu="folders"
          title={`Carpetas de la terminal. (${keysOf('folders-menu')}) Abre en el explorador de archivos una de las carpetas de la terminal. El archivo LEEME.txt de la carpeta del programa explica qué hay en cada una.`}
          items={[
            { key: 'program', label: 'Programa: la aplicación y LEEME.txt' },
            { key: 'config', label: 'Configuración: config.toml y tus proyectos' },
            { key: 'data', label: 'Datos: comandos recordados e imágenes pegadas' },
          ]}
          onPick={(which) => props.onOpenAppFolder(which as AppFolder)}
          onDone={props.onMenuDone}
        />
        <button
          type="button"
          title={`Muestra todos los atajos de teclado y los cambia (${keysOf('help')})`}
          onClick={props.onShowShortcuts}
          className={`${quietRow} ${focusRing}`}
        >
          <SidebarIcon name="shortcuts" />
          <span className="min-w-0 flex-1 truncate">Atajos de teclado</span>
          <kbd className="rounded-md border border-fg/20 px-[0.4em] text-[0.8em] text-fg/55">
            {keysOf('help', true)}
          </kbd>
        </button>
      </div>
    </nav>
  );
}
