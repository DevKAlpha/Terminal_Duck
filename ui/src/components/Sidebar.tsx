import { useState, type KeyboardEvent } from 'react';
import type { AppFolder, ShellProfile, Template } from '../ipc';
import type { MenuGroup, MenuItem } from '../stores/menu';
import { panelTextSize } from '../stores/settings';
import { tabsOf, type Project, type Tab } from '../stores/tabs';
import { countWaiting, waitingLabel } from '../stores/attention';
import { WaitingBadge } from './AttentionMarks';
import { NewTabMenu } from './NewTabMenu';
import { PopupMenu, type PopupItem } from './PopupMenu';
import { SidebarIcon, type SidebarIconName } from './SidebarIcon';
import { TemplateMenu } from './TemplateMenu';
import { useShortcutKeys } from '../stores/keys';

interface SidebarProps {
  projects: Project[];
  tabs: Tab[];
  activeProjectId: string | null;
  activeId: number | null;
  onSelectProject: (id: string | null) => void;
  /** Asks the user for a folder and creates a project for it. */
  onAddProject: () => void;
  onRenameProject: (id: string, name: string) => void;
  onRemoveProject: (id: string) => void;
  /** What a new terminal can be: shells, agents, installs. */
  menu: MenuGroup[];
  /** Opens a new terminal of the chosen kind in the given project. */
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
}

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';
const smallButton = `grid size-[1.6em] shrink-0 place-items-center rounded-full text-fg/55 transition-colors hover:bg-fg/15 hover:text-fg ${focusRing}`;
/** One row of the menu: an icon, a name and what goes at its end. */
const row =
  'flex w-full items-center gap-[0.7em] rounded-xl px-[0.7em] py-[0.5em] text-left transition-colors';
const quietRow = `${row} text-fg/60 hover:bg-fg/[0.07] hover:text-fg`;
const note = 'px-[0.7em] text-[0.85em] text-fg/55';

/** What is being renamed in place: `project:<id>` or `tab:<id>`. */
type Editing = string | null;

interface NameInputProps {
  initial: string;
  label: string;
  onDone: (name: string | null) => void;
}

/** A text box that replaces a name while the user edits it. */
function NameInput({ initial, label, onDone }: NameInputProps) {
  const [value, setValue] = useState(initial);
  const commit = () => onDone(value.trim() || null);
  return (
    <input
      autoFocus
      aria-label={label}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onFocus={(event) => event.target.select()}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit();
        if (event.key === 'Escape') onDone(null);
        // Keep app shortcuts and the terminal out of the typing.
        event.stopPropagation();
      }}
      className={`min-w-0 flex-1 rounded-md bg-fg/10 px-1 select-text ${focusRing}`}
    />
  );
}

/** F2 starts a rename, as in a file manager. Double click does the same. */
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

/**
 * Projects on the left, each with its terminals, like folders of chats, and
 * the options of the app under them. Terminals outside any project live in
 * the "General" group. Presentational: the only state here is which name is
 * being edited and which groups are folded.
 */
export function Sidebar(props: SidebarProps) {
  const keysOf = useShortcutKeys();
  const { projects, tabs, activeProjectId, activeId } = props;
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

  /** The terminals of one group, hanging from a line under its heading. */
  const terminals = (projectId: string | null) => {
    const own = tabsOf(tabs, projectId);
    if (own.length === 0 || folded.has(projectId ?? 'general')) return null;
    return (
      <ul className="mt-[0.15em] ml-[1.3em] border-l border-fg/15 pl-[0.6em]">
        {own.map((tab) => {
          const current = tab.id === activeId;
          return (
            <li
              key={tab.id}
              className={`group relative flex items-center gap-1 rounded-xl pr-[0.3em] pl-[0.7em] transition-colors before:absolute before:top-1/2 before:-left-[0.6em] before:w-[0.6em] before:border-t before:border-fg/15 ${
                current ? 'bg-fg/10' : 'hover:bg-fg/[0.07]'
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
                  title="Doble clic o F2 para cambiar el nombre"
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
              {props.badges && tab.id in props.waiting && (
                <WaitingBadge count={1} label="Un agente espera tu permiso" />
              )}
              {current && (
                <span className="text-fg/70 group-focus-within:hidden group-hover:hidden">
                  <SidebarIcon name="right" size={1} />
                </span>
              )}
              <button
                type="button"
                aria-label={`Cerrar ${tab.title}`}
                onClick={() => props.onCloseTab(tab.id)}
                className={`${smallButton} hidden group-focus-within:grid group-hover:grid`}
              >
                <SidebarIcon name="close" size={0.9} />
              </button>
            </li>
          );
        })}
      </ul>
    );
  };

  /** The heading row of a group: its icon, its name and its actions. */
  const heading = (projectId: string | null, name: string, path?: string) => {
    const current = projectId === activeProjectId;
    const key = projectId ?? 'general';
    const own = tabsOf(tabs, projectId);
    const count = own.length;
    const waiting = props.badges
      ? countWaiting(
          props.waiting,
          own.map((tab) => tab.id),
        )
      : 0;
    return (
      <div
        className={`group ${row} ${current ? 'bg-fg/10 text-fg' : 'text-fg/60 hover:bg-fg/[0.07] hover:text-fg'}`}
      >
        <SidebarIcon name={projectId === null ? 'general' : 'project'} />
        {projectId !== null && editing === `project:${projectId}` ? (
          <NameInput
            initial={name}
            label={`Nombre del proyecto ${name}`}
            onDone={(next) => {
              if (next) props.onRenameProject(projectId, next);
              setEditing(null);
            }}
          />
        ) : (
          <button
            type="button"
            aria-current={current ? 'true' : undefined}
            title={path ?? 'Terminales fuera de un proyecto'}
            onClick={() => props.onSelectProject(projectId)}
            onDoubleClick={() => projectId !== null && setEditing(`project:${projectId}`)}
            onKeyDown={onF2(() => projectId !== null && setEditing(`project:${projectId}`))}
            className={`min-w-0 flex-1 truncate rounded-md text-left font-medium ${focusRing}`}
          >
            {name}
          </button>
        )}
        <NewTabMenu
          menu={props.menu}
          onPick={(item) => props.onPickIn(projectId, item)}
          onDone={props.onMenuDone}
          label={`Nueva terminal en ${name}`}
          title="Nueva terminal aquí: elige un shell o un agente de IA"
          className={`${smallButton} hidden border border-fg/20 group-focus-within:grid group-hover:grid`}
        >
          <SidebarIcon name="plus" size={0.9} />
        </NewTabMenu>
        {projectId !== null && (
          <button
            type="button"
            aria-label={`Quitar el proyecto ${name}`}
            title="Quitar proyecto"
            onClick={() => setRemoving(projectId)}
            className={`${smallButton} hidden group-focus-within:grid group-hover:grid`}
          >
            <SidebarIcon name="close" size={0.9} />
          </button>
        )}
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
      <div className="flex shrink-0 items-center justify-between px-[1.1em] pt-[0.9em] pb-[0.4em]">
        <span className="text-[0.8em] font-bold tracking-[0.14em] text-fg/45 uppercase">
          Proyectos
        </span>
        <button
          type="button"
          aria-label="Nuevo proyecto"
          title="Nuevo proyecto: elige su carpeta"
          onClick={props.onAddProject}
          className={`${smallButton} border border-fg/20`}
        >
          <SidebarIcon name="plus" size={0.9} />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-[0.3em] overflow-y-auto px-[0.6em] py-[0.3em]">
        <section>
          {heading(null, 'General')}
          {terminals(null)}
        </section>

        {projects.map((project) => (
          <section key={project.id}>
            {heading(project.id, project.name, project.path)}
            {removing === project.id && (
              <div
                role="alertdialog"
                aria-label="Quitar proyecto"
                className="my-1 rounded-xl bg-fg/10 p-[0.7em] text-[0.85em]"
              >
                <p>¿Quitar «{project.name}»? Se cierran sus terminales. La carpeta no se borra.</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    autoFocus
                    onClick={() => {
                      props.onRemoveProject(project.id);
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
            )}
            {terminals(project.id)}
          </section>
        ))}

        {/* A hint for the start: gone with the first project, or a second terminal. */}
        {projects.length === 0 && tabs.length <= 1 && (
          <p className={`${note} pt-[0.4em]`}>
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
