/**
 * Typed bridge to the Rust side. This is the only file that knows command and
 * event names; the rest of the UI calls these functions.
 *
 * The types mirror the Rust structs in `crates/`.
 */
import { Channel, invoke as tauriInvoke, type InvokeArgs } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { openUrl } from '@tauri-apps/plugin-opener';
import type { Lang } from './i18n';
import type { TeamAsk } from './stores/team';
import { callNote, type DiagEvent } from './ipcWatch';
import { tr } from './i18n';

/**
 * Every command goes through here. A call that fails when failing is not
 * a normal answer, or that is slow when it should not be, is written to
 * the log of the app (see `ipcWatch`).
 */
function invoke<T>(command: string, args?: InvokeArgs): Promise<T> {
  const started = performance.now();
  return tauriInvoke<T>(command, args).then(
    (value) => {
      noteCall(command, performance.now() - started);
      return value;
    },
    (error: unknown) => {
      noteCall(command, performance.now() - started, error ?? tr('sin detalle', 'no detail'));
      throw error;
    },
  );
}

function noteCall(command: string, ms: number, error?: unknown) {
  const event = callNote(command, ms, error);
  if (event) diagRecord(event);
}

/** A shell the terminal can open in a tab. */
export interface ShellProfile {
  /** Stable key, also used as `default_shell` in the configuration file. */
  id: string;
  name: string;
  program: string;
  args: string[];
}

/** The user's configuration file, with defaults filled in. */
export interface Config {
  version: number;
  /** The language the user picked; `null` until the first start asks. */
  language: Lang | null;
  default_shell: string | null;
  /** Folder the terminals outside projects start in; `null` is the home folder. */
  start_folder: string | null;
  scrollback: number;
  /** Space between the text and the edge of the window, in pixels. */
  padding: number;
  /** On Windows, Linux commands also in PowerShell and cmd. */
  linux_commands: boolean;
  font: { family: string; size: number; line_height: number };
  cursor: { style: 'block' | 'bar' | 'underline'; blink: boolean };
  theme: {
    preset: string;
    background: string;
    foreground: string;
    cursor: string;
    selection: string;
    accent: string;
    /** The duck of the banner: its top hat, the band of the hat, and the letters of the name. */
    hat: string;
    hat_band: string;
    title: string;
    /** The 16 numbered colours: black to white, then the bright ones. */
    ansi: string[];
  };
  /** `image` is a path, empty for none. `dim` goes from 0 (image) to 1 (colour). */
  background: { image: string; dim: number };
  /** Help while typing a command. */
  input: {
    /** Suggest an earlier command that starts like the one being typed. */
    suggestions: boolean;
    /** Explain the command being typed in a line under the terminal. */
    hints: boolean;
    history_size: number;
    /** Key that, held down, selects text of the command with the arrows. */
    select_with: 'ctrl' | 'shift';
  };
  /** Agents or tools the user added to the new-tab menu. */
  agents: { name: string; command: string }[];
  /** Looks for new versions on GitHub (see `updates.rs`). */
  updates: { check: boolean };
  /** How the user is told that an AI agent waits for their permission. */
  notifications: {
    sound: boolean;
    volume: number;
    badge: boolean;
    system: boolean;
    /** Also when an agent finishes its work, with a «:D» instead of a number. */
    done: boolean;
    /** Also when a command or the work of an agent ends in an error, with «:(». */
    failed: boolean;
  };
  /** While the user plans with an agent, offer to prepare the autopilot's rules. */
  autopilot: { suggest_on_plan: boolean };
  /** What comes back of the last run (see stores/session). */
  session: {
    /** The text each shell had on screen, shown dimmed above the new one. */
    restore_screen: boolean;
  };
  /** The folder each terminal works in, after the name of its tab. */
  /** `title`: the name of the tabs not named by the user, with gaps (see stores/tabNames). */
  tabs: { show_folder: boolean; title: string };
  /** A new set turns on the tools of the agents (see `useSidePanel.readyForSet`). */
  sets?: { agent_tools: boolean };
  /**
   * Claude Code in its classic view, which leaves the conversation in the
   * history of the terminal (read when a terminal starts, on the other side).
   */
  claude_code: { classic_view: boolean };
  /** The least an event must matter to go to the log of the app. */
  log: { level: string };
  /** Shortcuts the user changed: action (`new-tab`, `paste`…) to its keys (`Ctrl+Alt+T`). */
  shortcuts: Record<string, string>;
}

/** A known AI agent (Claude Code, Codex...) and whether this machine has it. */
export interface AgentStatus {
  id: string;
  name: string;
  /** What to type in a shell to start it. */
  command: string;
  installed: boolean;
  /** Command that installs it, or `null` when npm is missing. */
  install_command: string | null;
  website: string;
}

/** A developer tool (Git, Node.js, Docker…) and whether this machine has it. */
export interface ToolStatus {
  id: string;
  name: string;
  /** The commands the user gains, for example "node, npm, npx". */
  provides: string;
  /** What it is for, in a few words. */
  about: string;
  group: 'basic' | 'language' | 'utility';
  /** What the user types to use it, in lower case. */
  commands: string[];
  installed: boolean;
  /** Command that installs it here, or `null` when only `website` can help. */
  install_command: string | null;
  website: string;
  /** Why the AI agents the terminal opens need it here, or `null`. */
  for_agents: string | null;
}

/** A tool the project around a folder calls for, and the file that says so. */
export interface Need {
  /** Id of the tool. */
  tool: string;
  /** The name of the file, as on disk: `Cargo.toml`. */
  because: string;
}

/** A terminal kept for the next run, as the Rust side stores it. */
export interface SavedTerminal {
  title: string;
  shell_id: string;
  command: string | null;
  /** Folder it starts in, kept by the user on closing the app. */
  folder?: string | null;
  /** Whether `title` is a name the user chose; missing in files of earlier versions. */
  named?: boolean | null;
}

/** A board of DuckBord linked to a project. */
export interface BoardLink {
  board: string;
  /** Its name when it was linked. */
  name: string;
  /** It is in DuckBord on the web, in the user's browser. */
  web?: boolean;
  /** Agents that work in the project keep it up to date by themselves. */
  track?: boolean;
}

/** The saved projects, each with its sets, as the Rust side stores them. */
export interface Workspace {
  projects: {
    id: string;
    name: string;
    path: string;
    /** Folder its new terminals start in, when the user chose one other than `path`. */
    start?: string | null;
    /** The board of DuckBord the user linked to it. */
    duckbord?: BoardLink | null;
    /** Terminals of the project outside its sets. */
    terminals: SavedTerminal[];
    /** Terminals of the project the user grouped. */
    sets: { id: string; name: string; terminals: SavedTerminal[] }[];
  }[];
  /**
   * The sets of the general group, by id and name: their terminals come back
   * from the session. Left out when there are none.
   */
  general_sets?: { id: string; name: string }[];
}

/** A machine named in the user's SSH configuration. */
export interface SshHost {
  /** The short name the user gave it. `ssh <name>` connects to it. */
  name: string;
  /** Who and where it connects to (`user@address`), or `null` when not written down. */
  address: string | null;
}

/** What is needed to offer SSH connections to other machines. */
export interface SshStatus {
  /** Whether this machine has the `ssh` program. */
  available: boolean;
  hosts: SshHost[];
}

export const listShells = () => invoke<ShellProfile[]>('list_shells');

/** Checks the machine again on every call. Reads host names only, never keys. */
export const sshStatus = () => invoke<SshStatus>('ssh_status');

/** Checks the machine again on every call. */
export const listTools = () => invoke<ToolStatus[]>('list_tools');

/** Checks the machine again on every call. */
export const listAgents = () => invoke<AgentStatus[]>('list_agents');

/**
 * The programs a tab of the shell `shellId` can run, as the user types them.
 * Resolves with `null` when they cannot be known from here (WSL keeps its
 * programs inside Linux). Checks the machine again on every call.
 */
export const listPrograms = (shellId: string) =>
  invoke<string[] | null>('list_programs', { shellId });

export const getConfig = () => invoke<Config>('get_config');

/** Whether the app opens for the first time on this machine, not after an update. */
export const firstRun = () => invoke<boolean>('first_run');

/** A ready-made look the user can apply: colours, font and cursor. */
export interface Template {
  id: string;
  name: string;
  /** One line about what it looks like. */
  about: string;
  /** Whether it writes every colour, or only a few lines. */
  detailed: boolean;
  /** What it looks like once applied: its colours (the duck's included) and its letter. */
  look: { theme: Config['theme']; font_family: string } | null;
}

export const listTemplates = () => invoke<Template[]>('list_templates');

/**
 * Gives the configuration file the look of a template. The file it replaces
 * is kept next to it as `config.backup.toml`. The new look arrives through
 * `onConfigChanged`, like any other edit of the file.
 */
export const applyTemplate = (id: string) => invoke<void>('apply_template', { id });

/** What a paste puts into the terminal. */
export interface Pasted {
  /** Text on the clipboard, or `null` when it holds files or a picture. */
  text: string | null;
  /** Files on the clipboard, or the file a picture was just saved to. */
  paths: string[];
  /** Whether the clipboard held a picture, now saved to the file in `paths`. */
  picture: boolean;
}

/**
 * Reads the clipboard for a paste. A picture has no path of its own, so the
 * Rust side saves it to a file and answers with that path.
 */
export const clipboardPaste = () => invoke<Pasted>('clipboard_paste');

/**
 * The bytes of a picture named in the terminal of session `id` (pasted, or
 * printed by a program), for a thumbnail. The Rust side applies the rules
 * of links: only a picture file of this machine that exists.
 */
export const imagePreview = (id: number, shellId: string, text: string) =>
  invoke<ArrayBuffer>('image_preview', { id, shellId, text });

/** Runs `handler` with the paths of the files the user drops on the window. */
export const onFilesDropped = (handler: (paths: string[]) => void): Promise<UnlistenFn> =>
  getCurrentWebview().onDragDropEvent((event) => {
    if (event.payload.type === 'drop') handler(event.payload.paths);
  });

/** Opens the configuration file in the user's editor. */
export const openConfigFile = () => invoke<void>('open_config_file');

/** Makes the window fill the screen, or takes it back to its size. */
export async function toggleFullscreen(): Promise<void> {
  const window = getCurrentWindow();
  await window.setFullscreen(!(await window.isFullscreen()));
}

/** The background picture named in the configuration, as raw bytes. */
export const readBackground = () => invoke<ArrayBuffer>('read_background');

export const loadWorkspace = () => invoke<Workspace>('load_workspace');

export const saveWorkspace = (workspace: Workspace) =>
  invoke<void>('save_workspace', { workspace });

/** An AI agent that was running in a tab. */
export interface SessionAgent {
  /** Its program: `claude`, `codex`… */
  program: string;
  /** Its conversation, when the agent names it (Claude Code). */
  conversation: string | null;
}

/** One tab as the last run left it (see Rust `term_config::SessionTab`). */
export interface SessionTab {
  title: string;
  /** Whether `title` is a name the user chose. */
  named?: boolean | null;
  shell_id: string;
  project_id: string | null;
  set_id: string | null;
  /** The command it was opened with (an agent, a connection). */
  command: string | null;
  transient: boolean;
  /** The folder the user kept for it in its project. */
  kept: string | null;
  /** The folder its shell was last in, as the shell reported it. */
  folder: string | null;
  /** The command that was running. Offered again, never run by itself. */
  running: string | null;
  agent: SessionAgent | null;
  /** The text of its screen, oldest line first. */
  screen: string | null;
}

/** What was open when the app last closed. */
export interface Session {
  /** When it was written, as `Date.now()`. */
  saved_at: number;
  tabs: SessionTab[];
  /** The group on screen: a project or set id, `null` outside projects. */
  group: string | null;
  /** The tab on screen, by its place in `tabs`. */
  active: number | null;
  split: [number, number] | null;
  /** The tab each group showed last, by group id (`""` outside projects). */
  last_active: Record<string, number>;
}

/**
 * A tab to save, with the session of its shell when it runs: the folder is
 * read on the other side from what the shell reported.
 */
export type SessionTabIn = SessionTab & { pty: number | null };

/** What is open, to be saved. */
export interface SessionIn {
  tabs: SessionTabIn[];
  group: string | null;
  active: number | null;
  split: [number, number] | null;
  last_active: Record<string, number>;
}

/** The session of the last run, or `null` when there is none to bring back. */
export const loadSession = () => invoke<Session | null>('load_session');

/** Saves what is open, for the next run. */
export const saveSession = (session: SessionIn) => invoke<void>('save_session', { session });

/**
 * Says which AI agent runs in a session now (`null`: none). The file
 * manager and the bar under the terminal then follow where it works.
 */
export const setAgent = (id: number, agent: SessionAgent | null) =>
  invoke<void>('set_agent', { id, agent });

/**
 * The conversation of the Claude Code running in a session, found from its
 * files when its command did not name one. `null` while it cannot be told.
 */
export const agentConversation = (id: number) =>
  invoke<string | null>('agent_conversation', { id });

/** Asks the user for a folder. Resolves with `null` when they cancel. */
export const pickFolder = () => invoke<string | null>('pick_folder');

/** The commands the user ran before, oldest first. */
export const historyList = () => invoke<string[]>('history_list');

/** Remembers a command and resolves with the list as it is now. */
export const historyAdd = (command: string) => invoke<string[]>('history_add', { command });

/**
 * Opens a link printed in the terminal in the system browser. Program output
 * is not trusted: only web links are opened, never files or other schemes.
 */
export async function openExternal(url: string): Promise<void> {
  const scheme = url.slice(0, url.indexOf(':')).toLowerCase();
  if (scheme === 'http' || scheme === 'https') await openUrl(url);
}

/** A new version of the app, downloaded and its signature checked. */
export interface UpdateInfo {
  /** As the release numbers it, for example `0.1.2` (see `displayVersion`). */
  version: string;
  /** What the release says about itself. Plain text, from GitHub. */
  notes: string | null;
}

/** What is known of the next version of the app (see `updates.rs`). */
export interface UpdateStatus {
  /** `ready`: downloaded and checked, it installs when the app closes. */
  stage: 'idle' | 'looking' | 'downloading' | 'ready';
  /** The new version, from the moment it is known. */
  new: UpdateInfo | null;
  /** Of the download, from 0 to 100. */
  percent: number;
  /** When GitHub last answered, in milliseconds since 1970. */
  looked_at: number | null;
  /** Why the last look, download or installation failed. */
  error: string | null;
}

export const updateStatus = () => invoke<UpdateStatus>('update_status');

/** Looks for new versions now. Ends when everything is known and downloaded. */
export const lookForUpdates = () => invoke<void>('update_look');

/** Whether the app looks for new versions by itself (`[updates] check`). */
export const setUpdateCheck = (on: boolean) => invoke<void>('set_update_check', { on });

/**
 * Installs the waiting version now and starts the app again. Every terminal
 * closes; on Windows the installer takes over at once.
 */
export const installUpdateNow = () => invoke<void>('update_install_now');

/** Runs `handler` with each change of what is known of the next version. */
export const onUpdateChanged = (handler: (status: UpdateStatus) => void): Promise<UnlistenFn> =>
  listen<UpdateStatus>('update-changed', (event) => handler(event.payload));

/** The new version of BrowserSkynnet the user can install, or `null`. */
export const skynnetUpdateStatus = () => invoke<UpdateInfo | null>('skynnet_update_status');

/** Installs it: terminals and agents go on, and no window opens. */
export const installSkynnetUpdate = () => invoke<void>('skynnet_update_install');

/** Runs `handler` when BrowserSkynnet has a new version, or no longer has. */
export const onSkynnetUpdate = (
  handler: (update: UpdateInfo | null) => void,
): Promise<UnlistenFn> =>
  listen<UpdateInfo | null>('skynnet-update', (event) => handler(event.payload));

/**
 * Shows `count` AI agents waiting for the user outside the window: in its
 * title and on the taskbar. With none waiting, `done` shows a «:D» there
 * instead: an agent finished. `ask` also asks for attention when the
 * window is in the background (the taskbar button flashes once).
 */
export const setAttention = (count: number, done: boolean, ask: boolean) =>
  invoke<void>('set_attention', { count, done, ask });

/** A notification of the system, shown only while the window is not the one in use. */
export const notifyUser = (title: string, body: string) =>
  invoke<void>('notify_user', { title, body });

/**
 * Whether the window is the one in use: in front and not minimized, as the
 * system says. `document.hasFocus()` stays true after the window is
 * minimized.
 */
export const windowInUse = () => invoke<boolean>('window_in_use');

/**
 * Whether the computer reaches the internet, as Windows knows it: `null`
 * where the system does not say (not yet, or not on Windows).
 */
export const internetOnline = () => invoke<boolean | null>('internet_online');

/** Runs `handler` when the internet comes (`true`) or goes, as Windows knows it. */
export const onInternet = (handler: (online: boolean) => void): Promise<UnlistenFn> =>
  listen<boolean>('internet-changed', (event) => handler(event.payload));

/** The rules file of the autopilot of a project (`null`: the general group). */
export interface RulesFile {
  /** Where it is, to show the user. */
  path: string;
  text: string;
}

/** The rules of a project, read again from its file. `null` when it has none yet. */
export const autopilotRules = (projectId: string | null) =>
  invoke<RulesFile | null>('autopilot_rules', { projectId });

/** Asks the user for a Markdown file with rules. `null` when they cancel. */
export const autopilotChoose = (projectId: string | null) =>
  invoke<RulesFile | null>('autopilot_choose', { projectId });

/** Writes a rules file for a project and uses it: the example, or empty sections for a plan. */
export const autopilotCreate = (projectId: string | null, kind: 'example' | 'plan' = 'example') =>
  invoke<RulesFile>('autopilot_create', { projectId, kind });

/**
 * The plan Claude Code asks to approve, by the end of its file name as the
 * agent shows it. `null` when there is no such plan.
 */
export const autopilotPlan = (tail: string) => invoke<string | null>('autopilot_plan', { tail });

/** Whether the terminal offers to prepare the autopilot's rules while the user plans. */
export const setPlanSuggestion = (on: boolean) => invoke<void>('set_plan_suggestion', { on });

/** Opens the rules file of a project in the editor of the system. */
export const autopilotOpen = (projectId: string | null) =>
  invoke<void>('autopilot_open', { projectId });

/** Adds a rule the user approved (`acción: patrón`) to a section of the project's file. */
export const autopilotAddRule = (
  projectId: string | null,
  section: 'allow' | 'deny' | 'ask',
  line: string,
) => invoke<RulesFile>('autopilot_add_rule', { projectId, section, line });

/**
 * Makes `path` the folder the terminals outside projects start in, in the
 * configuration file, or the home folder again with `null`.
 */
export const setStartFolder = (path: string | null) => invoke<void>('set_start_folder', { path });

/** Makes `id` the shell new tabs open with, in the configuration file. */
export const setDefaultShell = (id: string) => invoke<void>('set_default_shell', { id });

/** Makes `code` the language of the app, in the configuration file and on the native side. */
export const setLanguage = (code: Lang) => invoke<void>('set_language', { code });

/** The language of the system: the one spoken until the user picks one. */
export const systemLanguage = () => invoke<Lang>('system_language');

/** Sets the keys of a shortcut (`Ctrl+Alt+B`), or gives back its factory keys with `null`. */
export const setShortcut = (action: string, keys: string | null) =>
  invoke<void>('set_shortcut', { action, keys });

/** Runs `handler` with the new configuration after each valid edit of the file. */
export const onConfigChanged = (handler: (config: Config) => void): Promise<UnlistenFn> =>
  listen<Config>('config-changed', (event) => handler(event.payload));

/** Runs `handler` with a message when the edited file has an error. */
export const onConfigError = (handler: (message: string) => void): Promise<UnlistenFn> =>
  listen<string>('config-error', (event) => handler(event.payload));

export interface SpawnPtyOptions {
  shellId: string;
  /**
   * Project whose start folder the shell starts in. `null` means the start
   * folder of the configuration, or the home folder.
   */
  projectId: string | null;
  /** A folder kept for this terminal on closing the app: it wins over the project's. */
  folder?: string | null;
  /** Session whose folder it starts in, without one kept for it: that of the agent that opened it. */
  beside?: number | null;
  cols: number;
  rows: number;
  /** Raw output. A chunk can end in the middle of a character. */
  onData: (bytes: Uint8Array) => void;
  /** Exit code, or `null` if it could not be read. */
  onExit: (code: number | null) => void;
}

/** Starts a shell and resolves with the id of its session. */
export function spawnPty({
  shellId,
  projectId,
  folder,
  beside,
  cols,
  rows,
  onData,
  onExit,
}: SpawnPtyOptions) {
  // Output arrives as binary; small chunks may come as a plain number array.
  const dataChannel = new Channel<ArrayBuffer | number[]>((chunk) => onData(new Uint8Array(chunk)));
  const exitChannel = new Channel<number | null>(onExit);
  return invoke<number>('pty_spawn', {
    shellId,
    startIn: { projectId, folder: folder ?? null, beside: beside ?? null },
    cols,
    rows,
    onData: dataChannel,
    onExit: exitChannel,
  });
}

export const writePty = (id: number, data: string) => invoke<void>('pty_write', { id, data });

export const resizePty = (id: number, cols: number, rows: number) =>
  invoke<void>('pty_resize', { id, cols, rows });

/** Where a terminal is: the folder of its shell and the Git branch there. */
export interface Place {
  /** The folder, written in full. */
  path: string;
  /** The same folder made short for display: the home folder is `~`. */
  label: string;
  /** `null` when the folder is not inside a Git repository. */
  branch: {
    /** Branch name, or the start of the commit when `detached`. */
    name: string;
    /** No branch is checked out: the folder sits on a commit. */
    detached: boolean;
  } | null;
  /** Whether `openFolder` can show the folder (not one inside WSL). */
  can_open: boolean;
  /** The tools the project around the folder calls for, the nearest file first. */
  needs: Need[];
}

/**
 * Where the shell of a session is right now. Resolves with `null` when
 * nothing is known. Cheap: meant to be asked after every command.
 */
export const sessionPlace = (id: number) => invoke<Place | null>('session_place', { id });

/**
 * Shows the folder of a session in the file manager of the system. The
 * session is named by id: this side never sends a path to open.
 */
export const openFolder = (id: number) => invoke<void>('open_folder', { id });

/**
 * Which of `texts`, pieces of a line printed in the terminal of a session,
 * are paths of this machine that exist. A relative path is looked for in the
 * folder the shell is in.
 */
export const pathsExist = (id: number, shellId: string, texts: string[]) =>
  invoke<boolean[]>('paths_exist', { id, shellId, texts });

/**
 * Shows a path printed in a terminal in the file manager of the system: a
 * folder is opened, a file is shown selected in its folder. It never opens
 * a file with its program. Rejects when the path is not local or is gone.
 */
export const revealPath = (id: number, shellId: string, text: string) =>
  invoke<void>('reveal_path', { id, shellId, text });

/** Ends a session and frees it. Safe to call after the shell exited. */
export const killPty = (id: number) => invoke<void>('pty_kill', { id });

/** Whether the app runs on Windows: the browser of the side panel needs its web view. */
export const onWindows = () => navigator.userAgent.includes('Windows');

/** An agent at work in a tab of the browser. */
export interface AgentMark {
  name: string;
  colour: string;
  /** What it is doing, in a few words. */
  doing: string;
  /** The terminal it runs in. */
  session: number | null;
}

/** A tab of the browser in the side panel. */
export interface BrowserTab {
  id: number;
  url: string;
  title: string;
  loading: boolean;
  agent: AgentMark | null;
  /** The user stopped the agent that had it. */
  taken: boolean;
}

export interface BrowserTabs {
  tabs: BrowserTab[];
  active: number | null;
}

/** Where the panel leaves room for the browser, in pixels of the window. */
export interface BrowserArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Asks for the tabs: they come through `onBrowserTabs`. */
export const browserTabs = () => invoke<void>('browser_tabs');

/** A new tab, empty or at what the user typed (an address, or words to search). */
export const browserNewTab = (text?: string) => invoke<number>('browser_new_tab', { text });

/** What the user typed in the address bar of tab `id`. */
export const browserGo = (id: number, text: string) => invoke<void>('browser_go', { id, text });

/** Back (-1), forward (1) or the same page again (0). */
export const browserStep = (id: number, step: -1 | 0 | 1) =>
  invoke<void>('browser_step', { id, step });

export const browserCloseTab = (id: number) => invoke<void>('browser_close_tab', { id });

/** Whether the panel shows the browser, and which tab. */
export const browserView = (shown: boolean, id: number | null) =>
  invoke<void>('browser_view', { shown, id });

export const browserPlace = (area: BrowserArea) => invoke<void>('browser_place', { area });

/** Stops the agent driving tab `id`, or lets it go on. */
export const browserStopAgent = (id: number, stop: boolean) =>
  invoke<void>('browser_stop_agent', { id, stop });

export const onBrowserTabs = (handler: (tabs: BrowserTabs) => void): Promise<UnlistenFn> =>
  listen<BrowserTabs>('browser-tabs', (event) => handler(event.payload));

/** An agent opened tab `id`: the panel shows it. */
export const onBrowserReveal = (handler: (id: number) => void): Promise<UnlistenFn> =>
  listen<number>('browser-reveal', (event) => handler(event.payload));

/** What an agent does in its page: a word the UI knows, and on what. */
export interface SkynnetDoing {
  what: string;
  on?: string;
}

/** A page an agent has open in the background (BrowserSkynnet). */
export interface SkynnetTab {
  id: number;
  url: string;
  title: string;
  loading: boolean;
  agent: {
    name: string;
    colour: string;
    /** The process it speaks through: two agents never share one. */
    process: number;
    /** It ended: its page closes on its own in a moment. */
    left: boolean;
    /** The terminal it runs in, if in one of this app. */
    session: number | null;
  };
  doing: SkynnetDoing | null;
  /** It is at it right now. */
  busy: boolean;
  /** The user stopped the agent. */
  stopped: boolean;
  /** Where its pointer is, in pixels of the page. */
  pointer: { x: number; y: number } | null;
}

/** Something an agent did in the background. */
export interface SkynnetStep {
  number: number;
  /** When, in milliseconds since 1970. */
  at: number;
  tab: number;
  agent: { name: string; colour: string; process: number; session: number | null };
  doing: SkynnetDoing;
}

/** The pointer of an agent moved, in pixels of the page. */
export interface SkynnetPointer {
  tab: number;
  x: number;
  y: number;
  /** It presses there now. */
  click: boolean;
  /** How long it takes to get there. Earlier versions do not say. */
  ms?: number;
}

/** Asks for the pages open in the background: they come through `onSkynnetTabs`. */
export const skynnetTabs = () => invoke<void>('skynnet_tabs');

/** Has the frames of page `id` made and sent, until what it returns is called. */
export function skynnetWatch(
  id: number,
  onFrame: (bytes: Uint8Array<ArrayBuffer>) => void,
): () => void {
  const channel = new Channel<ArrayBuffer | number[]>((frame) => onFrame(new Uint8Array(frame)));
  void invoke<void>('skynnet_watch', { id, onFrame: channel });
  return () => void invoke<void>('skynnet_unwatch', { channel: channel.id });
}

/** Stops the agent of page `id`, or lets it go on. */
export const skynnetStopAgent = (id: number, stop: boolean) =>
  invoke<void>('skynnet_stop_agent', { id, stop });

export const skynnetCloseTab = (id: number) => invoke<void>('skynnet_close_tab', { id });

export const onSkynnetTabs = (handler: (tabs: SkynnetTab[]) => void): Promise<UnlistenFn> =>
  listen<SkynnetTab[]>('skynnet-tabs', (event) => handler(event.payload));

/** What the agents did: the last steps when that browser is found, then each new one. */
export const onSkynnetSteps = (handler: (steps: SkynnetStep[]) => void): Promise<UnlistenFn> =>
  listen<SkynnetStep[]>('skynnet-steps', (event) => handler(event.payload));

export const onSkynnetPointer = (handler: (pointer: SkynnetPointer) => void): Promise<UnlistenFn> =>
  listen<SkynnetPointer>('skynnet-pointer', (event) => handler(event.payload));

/** What happened with one agent when the browser for agents was turned on or off. */
export interface AgentReport {
  agent: string;
  done: boolean;
  note: string;
}

/**
 * Turns the browser for agents on or off. With `tellAgents`, the installed
 * agents get it among their MCP servers, or lose it.
 */
export const agentBrowserSet = (on: boolean, tellAgents: boolean) =>
  invoke<AgentReport[]>('agent_browser_set', { on, tellAgents });

/** What the agent of a terminal asks about the others (see stores/team). */
export const onTeamAsk = (handler: (ask: TeamAsk) => void): Promise<UnlistenFn> =>
  listen<TeamAsk>('team-ask', (event) => handler(event.payload));

/** The window's answer to the request `ask`: a value, or why it cannot be done. */
export const teamAnswer = (ask: number, ok: boolean, value: unknown) =>
  invoke<void>('team_answer', { ask, ok, value });

/** A file that changed in the folder of the terminal in front. */
export interface CodeChange {
  id: number;
  /** Its path inside that folder, to show. */
  path: string;
  removed: boolean;
}

/** Watches the folder of terminal `id`; resolves with that folder, short, or `null`. */
export const codeWatch = (id: number) => invoke<string | null>('code_watch', { id });

export const codeUnwatch = () => invoke<void>('code_unwatch');

/** The text of file `id`, one of those that changed. */
export const codeRead = (id: number) => invoke<string>('code_read', { id });

export const onCodeChanged = (handler: (change: CodeChange) => void): Promise<UnlistenFn> =>
  listen<CodeChange>('code-changed', (event) => handler(event.payload));

/** A card of DuckBord, as the side panel shows it. */
export interface BoardCard {
  id: string;
  number: number | null;
  title: string;
  /** The day it is due, `2026-05-01`. */
  due: string | null;
  late: boolean;
  labels: { name: string; color: string }[];
}

export interface BoardColumn {
  title: string;
  /** The most cards it should have, or `null`. */
  limit: number | null;
  count: number;
  /** The first ones: `count` says how many there are. */
  cards: BoardCard[];
}

/** The boards of DuckBord, and one of them as it is now. */
export interface DuckbordState {
  boards: { id: string; name: string }[];
  board: { id: string; name: string; columns: BoardColumn[] } | null;
  /** The board linked to the GitHub repository of the folder asked for, if only one is. */
  ours: string | null;
}

/**
 * The boards of DuckBord and, with `board`, its columns and cards. `web` asks
 * the one in the user's browser. `null` when DuckBord is closed, unless
 * `start` says to open it. `folder` is the one `ours` is about.
 */
export const duckbordView = (
  board: string | null,
  web: boolean,
  start: boolean,
  folder: string | null,
) => invoke<DuckbordState | null>('duckbord_view', { board, web, start, folder });

/**
 * Brings DuckBord to the front, the app or its page in the browser (`web`):
 * at `board`, else at the one with the GitHub repository of `folder`, else at
 * its main screen.
 */
export const duckbordShow = (board: string | null, web: boolean, folder: string | null) =>
  invoke<void>('duckbord_show', { board, web, folder });

/** Which of `folders` has the GitHub repository of `board`, if only one does, and the board's name. */
export const duckbordFolderOf = (board: string, web: boolean, folders: string[]) =>
  invoke<{ folder: number; name: string } | null>('duckbord_folder_of', { board, web, folders });

/** Gives the boards to the installed agents and to every terminal, or takes them back. */
export const duckbordAgentsSet = (on: boolean) =>
  invoke<AgentReport[]>('duckbord_agents_set', { on });

/** Whether the boards of the browser may be used. */
export const duckbordWeb = () => invoke<boolean>('duckbord_web');

/**
 * Allows the boards of the browser, or stops allowing them. DuckBord opens
 * there and asks: it resolves once the user accepts.
 */
export const duckbordWebSet = (on: boolean) => invoke<void>('duckbord_web_set', { on });

/**
 * Shows DuckBord itself over `area`, at `board` or at its list of boards. It
 * must be open. Only on Windows.
 */
export const duckbordPageShow = (board: string | null, area: BrowserArea) =>
  invoke<void>('duckbord_page_show', { board, area });

export const duckbordPageHide = () => invoke<void>('duckbord_page_hide');

/** The board the page is at (`null`: the list of boards), or `null` when nothing says which. */
export const duckbordPageAt = () => invoke<{ board: string | null } | null>('duckbord_page_at');

/** What happened with the page: DuckBord closed, did not give it (and why), or it saved a file. */
export type DuckbordPageNews = 'closed' | { refused: string } | { saved: string };

export const onDuckbordPage = (handler: (news: DuckbordPageNews) => void): Promise<UnlistenFn> =>
  listen<DuckbordPageNews>('duckbord-page', (event) => handler(event.payload));

/** A card DuckBord asked to work on here: its number or id, and its board's id. */
export interface CardLink {
  board: string;
  card: string;
  /** The board is the one of the browser: the same can be in the app too. */
  web: boolean;
}

/** The card DuckBord asked for, once; `null` when there is none. */
export const duckbordCard = () => invoke<CardLink | null>('duckbord_card');

/** Runs `handler` when DuckBord asks to work on a card: `duckbordCard` says which. */
export const onDuckbordCard = (handler: () => void): Promise<UnlistenFn> =>
  listen('duckbord://card', () => handler());

/** How much a finding about something installed matters. */
export type Level = 'info' | 'warning' | 'danger';

/** Something that deserves a look; `code` names it, `detail` what it is about (never a secret). */
export interface Finding {
  level: Level;
  code: string;
  detail?: string;
}

/** Something the user added from third parties: an MCP server, a plugin, a skill… */
export interface Installed {
  /** Names it in later requests; means nothing after the next scan. */
  id: string;
  kind:
    | 'mcp'
    | 'plugin'
    | 'marketplace'
    | 'skill'
    | 'command'
    | 'hook'
    | 'extension'
    | 'agent'
    | 'program'
    | 'background'
    | 'rules';
  name: string;
  agent: 'claude' | 'codex' | 'gemini' | 'opencode' | 'copilot' | null;
  scope: 'user' | 'project' | 'local' | 'managed' | 'plugin' | 'extension' | 'app';
  /** The plugin or extension it comes with. */
  via: string | null;
  /** What it runs or reaches, keys masked; or what it is for. */
  detail: string | null;
  source: string | null;
  version: string | null;
  enabled: boolean | null;
  /** The file that declares it, short. */
  file: string | null;
  warnings: Finding[];
  can_probe: boolean;
  /** What the user types in its agent to call it (`/review`, `$pdf`). */
  invoke: string | null;
}

/** A library a manifest of the project names. */
export interface Dependency {
  name: string;
  declared: string | null;
  version: string | null;
  dev: boolean;
  warnings: Finding[];
}

export type Ecosystem = 'npm' | 'crates.io' | 'PyPI' | 'Packagist' | 'Go';

/** The libraries of one manifest of the project. */
export interface Library {
  id: string;
  file: string;
  ecosystem: Ecosystem;
  direct: Dependency[];
  /** Every package of its lock file, the ones the others bring included. */
  total: number;
  warnings: Finding[];
}

/** What a scan of the installed found. */
export interface InstalledReport {
  project: string | null;
  mcp: Installed[];
  plugins: Installed[];
  app: Installed[];
  libraries: Library[];
  unreadable: { file: string; reason: string }[];
}

/** What trying an MCP server found. */
export interface Probe {
  ok: boolean;
  code:
    | 'answers'
    | 'streams'
    | 'needs_login'
    | 'no_answer'
    | 'exited'
    | 'not_started'
    | 'refused'
    | 'http_error'
    | 'unreachable';
  server: string | null;
  tools: string[];
  detail: string | null;
}

/** A known vulnerability of a package. */
export interface Vuln {
  id: string;
  summary: string | null;
  severity: 'critical' | 'high' | 'moderate' | 'low' | null;
  fixed: string[];
  aliases: string[];
}

export interface VulnReport {
  checked: number;
  /** By the id of a library or an item: its packages with known vulnerabilities. */
  found: Record<string, { name: string; version: string; vulns: Vuln[] }[]>;
  without_details: number;
}

/**
 * Reads what the user added from third parties, for project `projectId` or,
 * without one, for the folder of terminal `id`. Only files are read.
 */
export const extensionsScan = (projectId: string | null, id: number | null) =>
  invoke<InstalledReport>('extensions_scan', { projectId, id });

/** Starts MCP server `itemId` as its agent would (or reaches it), asks for its tools, stops it. */
export const extensionsProbe = (itemId: string) => invoke<Probe>('extensions_probe', { itemId });

/** Asks OSV.dev which packages of the last scan have known vulnerabilities. */
export const extensionsVulns = () => invoke<VulnReport>('extensions_vulns');

/** Shows the file that declares `itemId` selected in its folder. */
export const extensionsReveal = (itemId: string) => invoke<void>('extensions_reveal', { itemId });

/** A warning or an error, as the history of faults keeps it (see `term-diagnostics`). */
export interface Fault {
  /** What part of the app: `config`, `pty`, `ui`, `panic`… */
  area: string;
  /** What went wrong, as a short fixed code: `spawn_failed`. */
  code: string;
  /** Its last message, already clean of keys and of the user's name. */
  message: string;
  level: 'info' | 'warn' | 'error';
  /** The version of its first time, and of its last one. */
  since: string;
  version: string;
  /** In ms since 1970. */
  first_seen: number;
  last_seen: number;
  count: number;
  /** Whether the user looked at the history since it last happened. */
  seen: boolean;
}

/** Everything the history keeps, for «Registro y fallos». */
export interface FaultList {
  /** The one seen last first. */
  faults: Fault[];
  /** Errors the user has not looked at. */
  unseen: number;
  /** The time from start to the window drawn, once measured. */
  startup_ms: number | null;
  /** Whether the log is kept on disk. */
  kept: boolean;
}

/** One line of «Comprobar ahora». */
export interface Check {
  id: string;
  label: string;
  verdict: 'ok' | 'warn' | 'error';
  detail: string;
}

/**
 * Writes something the window met to the log: an error of its own, a call
 * that failed, something slow. Never fails: the log must not get in the way.
 */
export function diagRecord(event: DiagEvent): void {
  void tauriInvoke('diag_record', { ...event }).catch(() => {});
}

/** The window is drawn: the start is measured once. */
export const diagReady = () => tauriInvoke<number | null>('diag_ready');

export const diagFaults = () => tauriInvoke<FaultList>('diag_faults');

/** The user looked at the faults. */
export const diagSeen = () => tauriInvoke<void>('diag_seen');

/** Forgets every fault and empties the log. */
export const diagClear = () => tauriInvoke<void>('diag_clear');

/** «Comprobar ahora». */
export const diagCheck = () => tauriInvoke<Check[]>('diag_check');

/** The report the user may share, in Markdown, clean of keys and of their name. */
export const diagReport = () => tauriInvoke<string>('diag_report');

/**
 * Opens a new issue of Terminal_Duck in the browser, with a summary of
 * `fault` (or of the app) filled in. Copy the report first: the user
 * pastes it there and sends the issue themselves.
 */
export const diagIssue = (fault: Fault | null) =>
  tauriInvoke<void>('diag_issue', {
    fault: fault ? { area: fault.area, code: fault.code, first_seen: fault.first_seen } : null,
  });

/** Shows the log in the file manager. */
export const diagReveal = () => tauriInvoke<void>('diag_reveal');

/** Calls `handler` with each new warning or error, and the errors not looked at. */
export const onDiagFault = (handler: (fault: Fault, unseen: number) => void) =>
  listen<{ fault: Fault; unseen: number }>('diag-fault', (event) =>
    handler(event.payload.fault, event.payload.unseen),
  );
