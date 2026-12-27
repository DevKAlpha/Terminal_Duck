import { useState, type CSSProperties, type ReactNode } from 'react';
import type { Place, SshHost } from '../ipc';
import { sshCommand } from '../stores/remote';
import { AutopilotMark } from './AttentionMarks';
import { PopupMenu } from './PopupMenu';
import { useShortcutKeys } from '../stores/keys';
import { tr } from '../i18n';

interface StatusBarProps {
  /** The letter of the look and its size, like the sidebar. */
  font?: CSSProperties;
  /** The help line: what the command being typed does, or the duck while a command runs. */
  help?: ReactNode;
  /** Where the terminal is. `null` until its shell has started. */
  place: Place | null;
  /** Something the user should know about the last action, for example a folder that is gone. */
  notice: string | null;
  /** Whether this machine has `ssh`, the program remote control uses. */
  remoteAvailable: boolean;
  /** Machines of the user's SSH configuration, offered by name. */
  hosts: SshHost[];
  /** Shows the folder in the file manager of the system. */
  onOpenFolder: () => void;
  /** Opens a terminal on another machine: `machine` or `user@machine`. */
  onConnect: (target: string) => void;
  /** The user left the bar without choosing: the keyboard goes back to the terminal. */
  onCancel: () => void;
  /** The autopilot of this terminal: on or off, and how many rules it follows. */
  autopilot: { on: boolean; rules: number | null; onToggle: () => void; onShowLog: () => void };
}

const action =
  'flex shrink-0 items-center gap-1 rounded px-1 py-px outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-40';

/**
 * The words of a button, as many as the bar has room for: none in a narrow
 * bar (half of a split), where the icon stays alone; a short name in a
 * middle one; the whole name in a wide one. The whole name is always in
 * the title and for screen readers.
 */
function Label({ full, short = full }: { full: string; short?: string }) {
  return (
    <>
      <span className="sr-only">{full}</span>
      <span aria-hidden className="hidden @min-[40rem]:inline @min-[64rem]:hidden">
        {short}
      </span>
      <span aria-hidden className="hidden @min-[64rem]:inline">
        {full}
      </span>
    </>
  );
}

/** Value of the menu entry that asks for a machine by hand. No host can be named like this. */
const OTHER = ' other';

/** Small line drawings in the colour of the text around them. */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const FolderIcon = () => (
  <Icon>
    <path d="M1.5 4.5v8h13v-6.5h-6l-1.5-1.5z" />
  </Icon>
);

const BranchIcon = () => (
  <Icon>
    <circle cx="4.5" cy="3.5" r="1.5" />
    <circle cx="4.5" cy="12.5" r="1.5" />
    <circle cx="11.5" cy="5.5" r="1.5" />
    <path d="M4.5 5v6M11.5 7c0 2.5-7 1.5-7 4" />
  </Icon>
);

const OpenIcon = () => (
  <Icon>
    <path d="M1.5 12.5v-8h4.5l1.5 1.5h5v2M1.5 12.5l2-4.5h11l-2 4.5z" />
  </Icon>
);

/** A cinema: the big curved screen, and the heads of the audience in front of it. */
const CinemaIcon = () => (
  <Icon>
    <path d="M1.5 2.5q6.5-1.6 13 0v6.5q-6.5-1.6-13 0z" />
    <g fill="currentColor" stroke="none">
      <circle cx="3.5" cy="13.5" r="1.5" />
      <circle cx="8" cy="13.5" r="1.5" />
      <circle cx="12.5" cy="13.5" r="1.5" />
    </g>
  </Icon>
);

interface RemoteControlProps {
  available: boolean;
  hosts: SshHost[];
  onConnect: (target: string) => void;
  onCancel: () => void;
}

/**
 * Cinema Duck: opens a terminal on another machine over SSH. The connection
 * always goes out from here, through the `ssh` program of the system; nothing in the
 * app listens for connections.
 */
function RemoteControl({ available, hosts, onConnect, onCancel }: RemoteControlProps) {
  const keysOf = useShortcutKeys();
  // `null` while the menu is shown; the text being typed while asking for a machine.
  const [typed, setTyped] = useState<string | null>(null);

  if (!available) {
    return (
      <button
        type="button"
        disabled
        title={tr(
          'No se encontró el programa ssh en este equipo',
          'The ssh program was not found on this computer',
        )}
        className={action}
      >
        <CinemaIcon />
        <Label full="Cinema Duck" short="Cinema" />
      </button>
    );
  }

  if (typed !== null) {
    const valid = sshCommand(typed) !== null;
    return (
      <form
        className="flex shrink-0 items-center gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          onConnect(typed.trim());
          setTyped(null);
        }}
      >
        <CinemaIcon />
        <input
          autoFocus
          aria-label={tr('Equipo al que conectar por SSH', 'Computer to connect to by SSH')}
          aria-invalid={typed.trim() !== '' && !valid}
          placeholder="usuario@equipo"
          title={tr(
            'Nombre o dirección del equipo, con el usuario delante si hace falta. Enter conecta, Esc cancela.',
            'Name or address of the computer, with the user in front if needed. Enter connects, Esc cancels.',
          )}
          spellCheck={false}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            setTyped(null);
            onCancel();
          }}
          onBlur={() => setTyped(null)}
          className="w-44 rounded border border-fg/25 bg-transparent px-1.5 py-0.5 text-fg outline-none select-text focus-visible:ring-2 focus-visible:ring-accent aria-[invalid=true]:border-dashed"
        />
        <button
          type="submit"
          disabled={!valid}
          // Without this the field would lose the focus, and close, before the click lands.
          onMouseDown={(event) => event.preventDefault()}
          className={action}
        >
          {tr('Conectar', 'Connect')}
        </button>
      </form>
    );
  }

  return (
    // Above the bar, lined up with its right end: the bar is at the bottom.
    <PopupMenu
      groups={[
        {
          label: tr('Tus equipos (configuración de SSH)', 'Your computers (SSH settings)'),
          items: hosts.map((host) => ({
            key: host.name,
            label: host.address ? `${host.name} (${host.address})` : host.name,
          })),
        },
        { items: [{ key: OTHER, label: tr('Otro equipo…', 'Another computer…') }] },
      ]}
      onPick={(key) => {
        if (key === OTHER) setTyped('');
        else onConnect(key);
      }}
      onDone={onCancel}
      label={tr(
        'Cinema Duck: conectar a otro equipo por SSH',
        'Cinema Duck: connect to another computer by SSH',
      )}
      title={tr(
        `Abre una terminal en otro equipo por SSH (${keysOf('remote-menu')})`,
        `Opens a terminal on another computer by SSH (${keysOf('remote-menu')})`,
      )}
      name="remote"
      side="above"
      align="end"
      className={action}
    >
      <CinemaIcon />
      <Label full="Cinema Duck" short="Cinema" />
    </PopupMenu>
  );
}

/**
 * The bar at the bottom of a terminal: the folder its shell is in, the Git
 * branch of that folder and what can be done from there. It follows the
 * shell: after every command the place is asked again.
 */
export function StatusBar(props: StatusBarProps) {
  const keysOf = useShortcutKeys();
  const { help, place, notice, remoteAvailable, hosts, onOpenFolder, onConnect, onCancel } = props;
  const branch = place?.branch;
  const rules =
    props.autopilot.on && props.autopilot.rules !== null ? ` · ${props.autopilot.rules}` : '';

  return (
    <footer
      aria-label={tr(
        'Carpeta, rama y acciones de esta terminal',
        'Folder, branch and actions of this terminal',
      )}
      style={props.font}
      className="@container flex h-6 shrink-0 items-center gap-2 border-t border-fg/10 text-xs text-fg/70"
    >
      {place && (
        <span
          className="flex max-w-[40%] min-w-0 items-center gap-1"
          title={tr(`Carpeta: ${place.path}`, `Folder: ${place.path}`)}
        >
          <FolderIcon />
          {/* Right to left only to cut a long path at its start: the end,
              the folder the user is in, is the part worth keeping. */}
          <span dir="rtl" className="min-w-0 truncate select-text">
            <bdi>{place.label}</bdi>
          </span>
        </span>
      )}

      {branch && (
        <span
          className="flex max-w-[30%] min-w-0 shrink-0 items-center gap-1"
          title={
            branch.detached
              ? tr(
                  `Sin rama: la carpeta está en el commit ${branch.name}`,
                  `No branch: the folder is at commit ${branch.name}`,
                )
              : tr(`Rama de Git: ${branch.name}`, `Git branch: ${branch.name}`)
          }
        >
          <BranchIcon />
          <span className="truncate select-text">{branch.name}</span>
        </span>
      )}

      {notice && (
        <span role="alert" className="min-w-0 truncate select-text" title={notice}>
          {notice}
        </span>
      )}

      {help}

      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          aria-pressed={props.autopilot.on}
          title={
            props.autopilot.on
              ? tr(
                  `Piloto automático encendido: responde a los agentes de IA según tus reglas. Clic para apagarlo (${keysOf('autopilot')})`,
                  `Autopilot on: it answers the AI agents by your rules. Click to turn it off (${keysOf('autopilot')})`,
                )
              : tr(
                  `Piloto automático: responde por ti a los agentes de IA según tus reglas de un archivo .md (${keysOf('autopilot')})`,
                  `Autopilot: it answers the AI agents for you by your rules in a .md file (${keysOf('autopilot')})`,
                )
          }
          onMouseDown={(event) => event.preventDefault()}
          onClick={props.autopilot.onToggle}
          className={`${action} ${props.autopilot.on ? 'text-accent' : ''}`}
        >
          <AutopilotMark on={props.autopilot.on} className="size-3.5" />
          <Label
            full={tr(`Piloto automático${rules}`, `Autopilot${rules}`)}
            short={tr(`Piloto${rules}`, `Pilot${rules}`)}
          />
        </button>
        {props.autopilot.on && (
          <button
            type="button"
            title={tr(
              'Lo que el piloto automático decidió en esta terminal',
              'What the autopilot decided in this terminal',
            )}
            onMouseDown={(event) => event.preventDefault()}
            onClick={props.autopilot.onShowLog}
            className={action}
          >
            <Label full={tr('Registro', 'Log')} />
            <span aria-hidden className="@min-[40rem]:hidden">
              ≡
            </span>
          </button>
        )}
        <RemoteControl
          available={remoteAvailable}
          hosts={hosts}
          onConnect={onConnect}
          onCancel={onCancel}
        />
        <button
          type="button"
          data-action="open-folder"
          disabled={!place?.can_open}
          title={
            place?.can_open
              ? tr(
                  `Abre esta carpeta en el explorador de archivos del sistema (${keysOf('open-folder')})`,
                  `Opens this folder in the file explorer of the system (${keysOf('open-folder')})`,
                )
              : tr(
                  'Esta carpeta no se puede abrir desde aquí',
                  'This folder cannot be opened from here',
                )
          }
          // Keeps the keyboard in the terminal: the user goes on typing.
          onMouseDown={(event) => event.preventDefault()}
          onClick={onOpenFolder}
          className={action}
        >
          <OpenIcon />
          <Label
            full={tr('Explorador de archivos', 'File explorer')}
            short={tr('Explorador', 'Explorer')}
          />
        </button>
      </div>
    </footer>
  );
}
