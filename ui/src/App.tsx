import { useEffect, useMemo, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { CloseDialog } from './components/CloseDialog';
import { Divider } from './components/Divider';
import { HelpPanel } from './components/HelpPanel';
import { LanguagePicker } from './components/LanguagePicker';
import { NewsPanel } from './components/NewsPanel';
import { ShortcutsPanel } from './components/ShortcutsPanel';
import { ExtensionsPanel } from './components/ExtensionsPanel';
import { AgentReports, SidePanel } from './components/SidePanel';
import { TeamFlight } from './components/TeamFlight';
import { useClock } from './components/duckClock';
import { Sidebar } from './components/Sidebar';
import { PickedBar } from './components/PickedBar';
import { TabBar } from './components/TabBar';
import { TerminalPane } from './components/TerminalPane';
import { Welcome } from './components/Welcome';
import { ToolsBar } from './components/ToolsBar';
import { UpdateButton } from './components/UpdateButton';
import {
  duckbordCard,
  duckbordFolderOf,
  loadSession,
  loadWorkspace,
  onDuckbordCard,
  onTeamAsk,
  onWindows,
  openConfigFile,
  pickFolder,
  saveSession,
  saveWorkspace,
  sessionPlace,
  setDefaultShell,
  setLanguage,
  setStartFolder,
  teamAnswer,
  toggleFullscreen,
  type Config,
  type Place,
  type ShellProfile,
  type Template,
} from './ipc';
import {
  agentOfProject,
  connectAtStart,
  isCardLink,
  isLinkedTo,
  taskCommand,
  useDuckbord,
} from './stores/duckbord';
import { useHistory } from './stores/history';
import { sshCommand, useRemote } from './stores/remote';
import { matchShortcut, type ShortcutHit } from './stores/shortcuts';
import { currentBindings } from './stores/keys';
import { buildNewTabMenu, type MenuItem } from './stores/menu';
import {
  SIDEBAR_WIDTH,
  SPLIT_RATIO,
  effectiveFontSize,
  needsShellChoice,
  panelTextSize,
  pickDefaultShell,
  useSettings,
} from './stores/settings';
import { ShellPicker } from './components/ShellPicker';
import { SAVE_EVERY_MS, fromSession, snapshots, toSessionIn } from './stores/session';
import { tabFolder, usePlaces } from './stores/places';
import { chosenName, DEFAULT_TITLE, tabName, useActivity } from './stores/tabNames';
import {
  groupOf,
  newTabId,
  nextSetName,
  persistWorkspace,
  setsOf,
  tabsOf,
  toWorkspace,
  useTabs,
  type TabOptions,
} from './stores/tabs';
import { runPaneAction } from './stores/paneActions';
import { installTool } from './stores/install';
import { needsOf, useTools } from './stores/tools';
import { displayVersion, useUpdate } from './stores/update';
import { useDiagnostics } from './stores/diagnostics';
import { useNews } from './stores/news';
import { watchInternet } from './stores/network';
import { followPixelRatio } from './stores/pixelIcons';
import { releases } from './stores/releaseNotes';
import { useLang, useLangNow, type Lang, tr } from './i18n';
import { busyDuck, useAttention } from './stores/attention';
import { setAttention } from './ipc';
import {
  PANEL_STEP,
  PANEL_WIDTH,
  readyForSet,
  turnOnByDefault,
  useSidePanel,
} from './stores/sidePanel';
import { agentName, answerAsk, partnersOf, rosterOf, useTeam, type TeamWorld } from './stores/team';
import type { Folder } from './stores/places';
import { closingChoices, useClosing } from './stores/closing';
import { useSessions } from './stores/sessions';
import { programOf } from './stores/working';

/**
 * Opens a terminal in the project on screen, with `shell` or with the
 * default shell when omitted.
 */
function openTab(shell?: ShellProfile, options?: TabOptions) {
  const { config, shells } = useSettings.getState();
  const target = shell ?? (config && pickDefaultShell(config, shells));
  if (target) useTabs.getState().open(target, options);
}

/** Opens a terminal of the kind chosen in the menu, in the given project or set. */
function openTabIn(groupId: string | null, item: MenuItem) {
  useTabs.getState().selectProject(groupId);
  openTab(item.shell, item.options);
}

/**
 * A set was made: its agents get their tools, if the configuration lets a
 * set turn them on (see `readyForSet`).
 */
function setMade() {
  const allowed = useSettings.getState().config?.sets?.agent_tools ?? true;
  readyForSet(allowed, onWindows());
}

/**
 * A new set in the project `projectId` (`null`: General), with one terminal
 * of the default shell.
 */
function addEmptySet(projectId: string | null) {
  const { config, shells } = useSettings.getState();
  const shell = config && pickDefaultShell(config, shells);
  if (!shell) return;
  const tabs = useTabs.getState();
  if (tabs.addEmptySet(projectId, nextSetName(tabs.sets, projectId), shell)) setMade();
}

/**
 * Opens a terminal next to `caller`, in its project, set and folder, with the
 * AI agent `program` (its own when `null`), for `terminal_open`. The
 * command is the one of the installed agent, never one from the request.
 * Its id, or why not, for the agent.
 */
function openForAgent(
  caller: number,
  program: string | null,
  name: string | null,
): number | string {
  const tabs = useTabs.getState();
  const from = tabs.tabs.find((tab) => tab.id === caller);
  if (!from) return 'Your terminal is gone.';
  const installed = useTools.getState().agents.filter((agent) => agent.installed);
  const wanted = program ?? 'claude';
  const agent = installed.find((each) => each.id === wanted);
  if (!agent) {
    const others = installed.map((each) => each.id).join(', ') || 'none';
    return `${agentName(wanted)} is not installed on this machine. Installed: ${others}.`;
  }
  const { config, shells } = useSettings.getState();
  const shell = config && pickDefaultShell(config, shells);
  if (!shell) return 'The window cannot open a terminal yet. Try again in a moment.';
  const id = tabs.openBeside(groupOf(from), shell, {
    title: name ?? agent.name,
    named: name !== null,
    initialCommand: agent.command,
    beside: useSessions.getState().byTab[caller],
  });
  return id ?? 'The set of your terminal is gone.';
}

/** The window as the requests of the agents see it (see `stores/team`). */
function teamWorld(view: {
  names: Record<number, string>;
  places: Record<number, Folder>;
}): TeamWorld {
  return {
    tabOfSession: (session) => {
      const hit = Object.entries(useSessions.getState().byTab).find(([, id]) => id === session);
      return hit ? Number(hit[0]) : null;
    },
    roster: (caller) => {
      const { tabs, projects, sets } = useTabs.getState();
      const { agents, ducks } = useAttention.getState();
      const folders = Object.fromEntries(
        Object.entries(view.places).map(([id, folder]) => [id, folder.path]),
      );
      return rosterOf({ tabs, projects, sets, names: view.names, agents, ducks, folders }, caller);
    },
    open: openForAgent,
    now: () => Date.now(),
  };
}

/**
 * The app is about to close. When the user wants to be asked and some
 * terminals are in another folder than the one they would start in next
 * time, the dialog comes up and the window stays open: resolves `true`.
 * A second request to close while it is up keeps it up.
 */
async function askOnClose(): Promise<boolean> {
  const closing = useClosing.getState();
  if (closing.choices) return true;
  if (!closing.ask) return false;
  const tabs = useTabs.getState();
  const sessions = useSessions.getState().byTab;
  const places: Record<number, Place | null> = {};
  await Promise.all(
    tabs.tabs.map(async (tab) => {
      const session = sessions[tab.id];
      if (session !== undefined) places[tab.id] = await sessionPlace(session).catch(() => null);
    }),
  );
  const choices = closingChoices(tabs, places, useSettings.getState().config?.start_folder ?? null);
  if (choices.terminals.length === 0 && !choices.general) return false;
  closing.setChoices(choices);
  return true;
}

/**
 * Closes the app keeping the folders the user marked: those of the
 * terminals `tabIds` for next time, and with `general` the folder of the
 * General terminal as the start folder. The workspace is written before the
 * window goes.
 */
async function keepAndClose(tabIds: number[], general: boolean, askAgain: boolean) {
  const { choices, setAsk } = useClosing.getState();
  setAsk(askAgain);
  if (choices) {
    const folders = Object.fromEntries(
      choices.terminals
        .filter((choice) => tabIds.includes(choice.tabId))
        .map((choice) => [choice.tabId, choice.folder]),
    );
    await saveWorkspace(toWorkspace(useTabs.getState(), folders)).catch(() => {});
    if (general && choices.general) {
      await setStartFolder(choices.general.folder).catch(() => {});
    }
  }
  await getCurrentWindow().destroy();
}

/**
 * Saves what is open, for the next run (see stores/session). Resolves
 * `true` once it is written.
 */
async function saveRun(): Promise<boolean> {
  const state = useTabs.getState();
  try {
    await saveSession(toSessionIn(state, (id) => snapshots.get(id)?.() ?? null));
    return true;
  } catch {
    return false;
  }
}

/**
 * Keeps the next run up to date: every `SAVE_EVERY_MS`, so a sudden power
 * cut loses little, and soon after a tab opens, closes or moves. A closed
 * terminal takes its text with it.
 */
function keepSavingRun() {
  window.setInterval(() => void saveRun(), SAVE_EVERY_MS);
  let timer = 0;
  useTabs.subscribe((state, before) => {
    const same =
      state.tabs === before.tabs &&
      state.activeId === before.activeId &&
      state.activeProjectId === before.activeProjectId &&
      state.split === before.split;
    if (same) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void saveRun(), 2000);
  });
}

/**
 * Brings back the last run: the projects of `workspace` with the tabs of
 * the session, as they were. Without a session, the projects with the
 * terminals kept in them. Resolves `true` when some tab came back.
 */
async function bringBack(): Promise<boolean> {
  const [workspace, session] = await Promise.all([
    loadWorkspace(),
    loadSession().catch(() => null),
  ]);
  if (!session || session.tabs.length === 0) {
    useTabs.getState().restore(workspace);
    return false;
  }
  const { config, shells } = useSettings.getState();
  const fallback = (config && pickDefaultShell(config, shells)?.id) ?? null;
  useTabs.getState().restoreRun(workspace, ({ projects, sets }) =>
    fromSession(
      session,
      projects,
      sets,
      shells.map((shell) => shell.id),
      fallback,
      newTabId,
    ),
  );
  return useTabs.getState().activeId !== null;
}

/** Closes the app keeping no folder. */
async function closeWithoutKeeping(askAgain: boolean) {
  useClosing.getState().setAsk(askAgain);
  await getCurrentWindow().destroy();
}

/** Asks the user for the folder the terminals of General start in. */
async function pickStartFolder() {
  const path = await pickFolder();
  if (path) await setStartFolder(path).catch(() => {});
}

/** Asks the user for the folder the new terminals of project `id` start in. */
async function pickProjectStart(id: string) {
  const path = await pickFolder();
  if (path) useTabs.getState().setProjectStart(id, path);
}

/** Creates a project for a folder the user picks, with a first terminal. */
async function addProject() {
  const path = await pickFolder();
  if (!path) return;
  // The folder's own name is the obvious first name; the user can change it.
  const name = path.split(/[\\/]/).filter(Boolean).pop() ?? path;
  useTabs.getState().addProject(name, path);
  openTab();
}

const pickFromMenu = (item: MenuItem) => openTab(item.shell, item.options);

/**
 * Remote control: a terminal on another machine. It is a tab of the default
 * shell that runs `ssh`, like an agent tab: the user sees the command, and
 * when the connection ends the local shell is still there.
 */
function connectTo(target: string) {
  const command = sshCommand(target);
  if (command) openTab(undefined, { title: target.trim(), named: true, initialCommand: command });
}

/**
 * The project of a board: the one linked to it, else the only one with its
 * GitHub repository, which is linked from then on.
 */
async function projectOfBoard(board: string, web: boolean) {
  const { projects, setProjectBoard } = useTabs.getState();
  const linked = projects.find((item) => isLinkedTo(item, board, web));
  if (linked) return linked;
  const free = projects.filter((item) => !item.duckbord);
  const found = await duckbordFolderOf(
    board,
    web,
    free.map((item) => item.path),
  ).catch(() => null);
  const project = found && free[found.folder];
  if (!project) return null;
  setProjectBoard(project.id, { board, name: found.name, ...(web ? { web } : {}) });
  return project;
}

/**
 * Opens a terminal in the project of `board` with its agent typed and
 * the card as its task. It waits for the user's Enter: a card can be sent
 * here by a link, and anyone can write a link.
 */
async function workOnCard(board: string, card: string, web: boolean) {
  const tell = useDuckbord.getState().setNotice;
  const show = (notice: string) => {
    tell(notice);
    useSidePanel.getState().setView('duckbord');
    useSidePanel.getState().setOpen(true);
  };
  const project = await projectOfBoard(board, web);
  if (!project)
    return show(
      tr(
        `Ningún proyecto está enlazado al tablero de esa tarjeta${web ? ' en la web' : ''}. Abre el suyo y enlázalo aquí.`,
        `No project is linked to the board of that card${web ? ' on the web' : ''}. Open its project and link it here.`,
      ),
    );
  const { tabs, selectProject } = useTabs.getState();
  const agent = agentOfProject(tabs, useTools.getState().agents, project.id);
  const typed = agent && taskCommand(programOf(agent.command), card);
  if (!agent || !typed)
    return show(
      tr(
        'No hay ningún agente de IA instalado para esa tarjeta.',
        'There is no AI agent installed for that card.',
      ),
    );
  tell(null);
  selectProject(project.id);
  openTab(undefined, {
    // The number first: a narrow tab cuts the end.
    title: `${/^\d+$/.test(card) ? `#${card}` : tr('Tarjeta', 'Card')} · ${agent.name}`,
    // The card says more than what the agent calls its task.
    named: true,
    typed,
  });
}

/** Works on the card DuckBord asked for, if there is one. */
async function takeCard() {
  const link = await duckbordCard().catch(() => null);
  if (!link || !isCardLink(link)) return;
  if (useTools.getState().agents.length === 0) await useTools.getState().refresh();
  await workOnCard(link.board, link.card, link.web);
}

/** What this machine has can change while the window is in the background. */
const refreshMachine = () => {
  refreshTools();
  void useRemote.getState().refresh();
};

const refreshTools = () => void useTools.getState().refresh();

// React runs effects twice in development; the app must still start once.
let started = false;

async function start() {
  if (started) return;
  started = true;
  await useSettings.getState().load();
  let broughtBack = false;
  try {
    broughtBack = await bringBack();
  } catch {
    // Without saved projects the terminal still opens.
  }
  // From here on, every change of projects or their terminals is saved,
  // and what is open is kept for the next run.
  persistWorkspace((workspace) => void saveWorkspace(workspace));
  keepSavingRun();
  // Closing the app keeps what is open: next time everything is back where
  // it was. Only when that cannot be written does it ask which folders to
  // keep.
  void getCurrentWindow().onCloseRequested(async (event) => {
    if (await saveRun()) return;
    // Whatever goes wrong while asking, the window still closes.
    if (await askOnClose().catch(() => false)) event.preventDefault();
  });
  void useHistory.getState().load();
  void useUpdate.getState().load();
  void useDiagnostics.getState().load();
  // The first time, the user says which language the app speaks: what
  // comes next (the shell to open, the news) waits for the answer.
  if (!useLang.getState().picked) await askLanguage();
  // The first time, the user says which shell opens by default.
  const { config, shells } = useSettings.getState();
  if (needsShellChoice(config, shells)) useSettings.getState().setShellChoice(true);
  else if (!broughtBack) openTab();
  refreshMachine();
  // The tools of the agents are on from the start, unless the user chose.
  turnOnByDefault(onWindows());
  // With no internet, the ducks look for the connection.
  watchInternet();
  // The icons keep every dot a whole number of pixels of the screen.
  followPixelRatio();
  void onDuckbordCard(() => void takeCard());
  void takeCard();
  void connectAtStart();
  // What the version brings, the first time it opens after an update.
  void useNews.getState().load();
}

/** Ends the wait of the first start for the language, once answered. */
let languageAnswered: (() => void) | null = null;

/** Asks the language over the window, and waits for the answer. */
function askLanguage(): Promise<void> {
  useSettings.getState().setLanguageChoice(true);
  return new Promise((resolve) => {
    languageAnswered = resolve;
  });
}

/**
 * Makes `lang` the language of the app: the window speaks it at once, and
 * the configuration file keeps it (the native side too). Answers the
 * question of the first start, if it was up.
 */
function chooseLanguage(lang: Lang) {
  useLang.getState().follow(lang);
  useSettings.getState().setLanguageChoice(false);
  void setLanguage(lang).catch(() => {});
  languageAnswered?.();
  languageAnswered = null;
}

/** The shell chosen in the first start: it becomes the default and opens. */
function chooseDefaultShell(shell: ShellProfile | null) {
  useSettings.getState().setShellChoice(false);
  // «Ahora no» opens the first one and asks again next time.
  if (shell) void setDefaultShell(shell.id).catch(() => {});
  openTab(shell ?? undefined);
}

/**
 * Two terminals side by side, or back to one. With a single terminal there
 * is nothing to put next to it, so a second one is opened: asking for a
 * split and getting nothing would look broken.
 */
function toggleSplit() {
  const tabs = useTabs.getState();
  const alone = tabsOf(tabs.tabs, tabs.activeProjectId).length < 2;
  if (tabs.split || !alone) return tabs.toggleSplit();
  const first = tabs.activeId;
  openTab();
  const second = useTabs.getState().activeId;
  if (first !== null && second !== null) useTabs.getState().setSplit(first, second);
}

/** How far one press of an arrow key moves a divider. */
const SIDEBAR_STEP = 16;
const SPLIT_STEP = 0.02;

/**
 * The template the configuration looks like now: the same letter, background,
 * hat and name colour. `null` when it was changed by hand.
 */
function currentTemplate(templates: Template[], config: Config | null): string | null {
  if (!config) return null;
  const same = templates.find(
    ({ look }) =>
      look !== null &&
      look.font_family === config.font.family &&
      look.theme.background === config.theme.background &&
      look.theme.hat === config.theme.hat &&
      look.theme.title === config.theme.title,
  );
  return same?.id ?? null;
}

/** Gives the keyboard back to the terminal on screen. */
function focusTerminal() {
  const id = useTabs.getState().activeId;
  document.querySelector<HTMLElement>(`#panel-${id} textarea`)?.focus();
}

/**
 * Gives the keyboard back to the terminal once the key that ended a name
 * comes up. The Enter that keeps a name is still being typed: given the
 * keyboard at once, the terminal would get it too, and an agent would take
 * it as sending what is written in its box. A name kept by leaving the box
 * has no key down, and the terminal gets the keyboard a moment later.
 */
function focusTerminalAfterKey() {
  const done = () => {
    window.removeEventListener('keyup', done, true);
    clearTimeout(timer);
    focusTerminal();
  };
  const timer = setTimeout(done, 400);
  window.addEventListener('keyup', done, true);
}

/**
 * Takes the keyboard to one of the menus of the window and opens it, so
 * that every option can be reached without the mouse. Escape goes back to
 * the terminal.
 */
function openMenu(name: 'new-tab' | 'templates' | 'remote') {
  const settings = useSettings.getState();
  const inSidebar = name === 'templates';
  if (inSidebar && !settings.sidebarOpen) settings.toggleSidebar();
  // The sidebar may have to be drawn first.
  requestAnimationFrame(() => {
    // Each terminal has its own remote control menu: the one on screen.
    const scope =
      name === 'remote'
        ? document.getElementById(`panel-${useTabs.getState().activeId}`)
        : document;
    // Every menu is the app's own: its button opens it, it takes the
    // keyboard, and it gives the keyboard back when it closes.
    const find = () => scope?.querySelector<HTMLElement>(`[data-menu="${name}"]`);
    if (find() || !inSidebar) {
      find()?.click();
      return;
    }
    // The templates live in the card of «Settings»: it opens first.
    document.querySelector<HTMLElement>('[data-menu="settings"]')?.click();
    requestAnimationFrame(() => find()?.click());
  });
}

/**
 * Shows the group after (`1`) or before (`-1`) the one on screen, in the
 * order of the sidebar: general group, then each project followed by its sets.
 */
function stepProject(step: 1 | -1) {
  const tabs = useTabs.getState();
  const order: (string | null)[] = [
    null,
    ...tabs.projects.flatMap((project) => [
      project.id,
      ...setsOf(tabs.sets, project.id).map((item) => item.id),
    ]),
  ];
  const index = order.indexOf(tabs.activeProjectId);
  tabs.selectProject(order[(index + step + order.length) % order.length] ?? null);
}

/** Does what a shortcut asks. Returns `false` when there was nothing to do. */
function runShortcut({ id, index }: ShortcutHit): boolean {
  const tabs = useTabs.getState();
  const settings = useSettings.getState();
  switch (id) {
    case 'new-tab':
      openTab();
      break;
    case 'close-tab':
      if (tabs.activeId === null) return false;
      tabs.close(tabs.activeId);
      break;
    case 'rename-tab':
      // A name of the sidebar that has the keyboard renames itself.
      if (tabs.activeId === null || document.activeElement?.closest('[data-renames]')) {
        return false;
      }
      tabs.setRenaming(tabs.activeId);
      break;
    case 'next-tab':
      tabs.cycle(1);
      break;
    case 'previous-tab':
      tabs.cycle(-1);
      break;
    case 'move-tab-left':
    case 'move-tab-right':
      if (tabs.activeId === null) return false;
      tabs.nudgeTab(tabs.activeId, id === 'move-tab-left' ? -1 : 1);
      break;
    case 'go-to-tab': {
      const target = tabsOf(tabs.tabs, tabs.activeProjectId)[index ?? 0];
      // No such terminal: the key goes to the shell, as if it were not ours.
      if (!target) return false;
      tabs.activate(target.id);
      break;
    }
    case 'new-tab-menu':
      openMenu('new-tab');
      break;
    case 'next-project':
      stepProject(1);
      break;
    case 'previous-project':
      stepProject(-1);
      break;
    case 'new-project':
      void addProject();
      break;
    case 'toggle-sidebar':
      settings.toggleSidebar();
      break;
    case 'toggle-split':
      toggleSplit();
      break;
    case 'toggle-side-panel':
      useSidePanel.getState().toggle();
      break;
    case 'other-half': {
      if (!tabs.split) return false;
      tabs.activate(tabs.activeId === tabs.split.left ? tabs.split.right : tabs.split.left);
      break;
    }
    case 'grow-left':
    case 'grow-right':
      if (!tabs.split) return false;
      settings.setSplitRatio(settings.splitRatio + (id === 'grow-left' ? SPLIT_STEP : -SPLIT_STEP));
      break;
    case 'fullscreen':
      void toggleFullscreen();
      break;
    case 'zoom-in':
      settings.zoomBy(1);
      break;
    case 'zoom-out':
      settings.zoomBy(-1);
      break;
    case 'zoom-reset':
      settings.resetZoom();
      break;
    case 'templates-menu':
      openMenu('templates');
      break;
    case 'open-config':
      void openConfigFile();
      break;
    case 'open-folder':
      // The button of the terminal on screen knows whether it can open it.
      document
        .getElementById(`panel-${tabs.activeId}`)
        ?.querySelector<HTMLButtonElement>('button[data-action="open-folder"]')
        ?.click();
      break;
    case 'autopilot': {
      const active = useTabs.getState().activeId;
      if (active === null) return false;
      useAttention.getState().toggleAutopilot(active);
      break;
    }
    case 'show-folded':
      // Nothing folded on screen: the keys go on to the program.
      return runPaneAction(tabs.activeId, 'show-folded');
    case 'remote-menu':
      openMenu('remote');
      break;
    case 'help':
      settings.toggleHelp();
      // Closing it gives the keyboard back to the terminal.
      if (settings.helpOpen) focusTerminal();
      break;
  }
  return true;
}

/**
 * App-wide shortcuts. Registered in the capture phase: the terminal has the
 * focus almost always and would send these keys to the shell. Which keys
 * are shortcuts is decided in `stores/shortcuts`.
 */
function handleShortcut(event: KeyboardEvent) {
  // The list of shortcuts is taking new keys: they are not shortcuts yet.
  if (useSettings.getState().shortcutCapture) return;
  const hit = matchShortcut(event, currentBindings());
  if (!hit || !runShortcut(hit)) return;
  event.preventDefault();
  event.stopPropagation();
}

export function App() {
  // Everything is drawn again in the language chosen, at once.
  const language = useLangNow();
  const languageChoice = useSettings((state) => state.languageChoice);
  const systemLang = useLang((state) => state.system);
  const config = useSettings((state) => state.config);
  const shells = useSettings((state) => state.shells);
  const shellChoice = useSettings((state) => state.shellChoice);
  const zoom = useSettings((state) => state.zoom);
  const configError = useSettings((state) => state.configError);
  const dismissConfigError = useSettings((state) => state.dismissConfigError);
  const backgroundUrl = useSettings((state) => state.backgroundUrl);
  const sidebarOpen = useSettings((state) => state.sidebarOpen);
  const templates = useSettings((state) => state.templates);
  const applyTemplate = useSettings((state) => state.applyTemplate);
  const toggleSidebar = useSettings((state) => state.toggleSidebar);
  const sidebarWidth = useSettings((state) => state.sidebarWidth);
  const setSidebarWidth = useSettings((state) => state.setSidebarWidth);
  const splitRatio = useSettings((state) => state.splitRatio);
  const setSplitRatio = useSettings((state) => state.setSplitRatio);
  const split = useTabs((state) => state.split);
  const helpOpen = useSettings((state) => state.helpOpen);
  const toggleHelp = useSettings((state) => state.toggleHelp);
  const guideOpen = useSettings((state) => state.guideOpen);
  const sidePanelOpen = useSidePanel((state) => state.open);
  const sidePanelWidth = useSidePanel((state) => state.width);
  const setSidePanelWidth = useSidePanel((state) => state.setWidth);
  const toggleSidePanel = useSidePanel((state) => state.toggle);
  const toggleGuide = useSettings((state) => state.toggleGuide);
  const news = useNews((state) => state.shown);
  // The topic the guide opens on, when the news sends there.
  const guideTopic = useSettings((state) => state.guideTopic);
  // The work area, to turn a pointer position into a share of its width.
  const workRef = useRef<HTMLElement>(null);
  const leftShare = `${splitRatio * 100}%`;
  /** Where a terminal is drawn: all the work area, one half of a split, or nowhere. */
  const frameOf = (id: number) => {
    if (!split) return id === activeId ? { left: '0', width: '100%' } : null;
    if (id === split.left) return { left: '0', width: leftShare };
    if (id === split.right) return { left: leftShare, width: `${(1 - splitRatio) * 100}%` };
    return null;
  };
  const tabs = useTabs((state) => state.tabs);
  const projects = useTabs((state) => state.projects);
  const sets = useTabs((state) => state.sets);
  const picked = useTabs((state) => state.picked);
  const closing = useClosing((state) => state.choices);
  const askOnCloseOn = useClosing((state) => state.ask);
  const activeProjectId = useTabs((state) => state.activeProjectId);
  const activeId = useTabs((state) => state.activeId);
  const store = useTabs.getState();
  const tools = useTools((state) => state.tools);
  const agents = useTools((state) => state.agents);
  const toolsHidden = useTools((state) => state.hidden);
  const toolNeeds = useTools((state) => state.needs);
  const skippedTools = useTools((state) => state.skipped);
  const skipTools = useTools((state) => state.skip);
  const update = useUpdate((state) => state.ready);
  const browserUpdate = useUpdate((state) => state.browser);
  // AI agents that wait for the user, and terminals with the autopilot on.
  const waiting = useAttention((state) => state.waiting);
  const done = useAttention((state) => state.done);
  const failed = useAttention((state) => state.failed);
  const autopilot = useAttention((state) => state.autopilot);
  const ducks = useAttention((state) => state.ducks);
  const agentsOpen = useAttention((state) => state.agents);
  const renaming = useTabs((state) => state.renaming);
  const renamingSet = useTabs((state) => state.renamingSet);
  const badges = config?.notifications.badge ?? true;
  const waitingCount = badges ? Object.keys(waiting).length : 0;
  const doneCount = badges ? Object.keys(done).length : 0;
  const failedCount = badges ? Object.keys(failed).length : 0;
  const shownCount = useRef({ waiting: 0, done: 0, failed: 0 });
  useEffect(() => {
    // One more than before asks for attention: the taskbar button flashes
    // if the window is in the background. Work that failed has no mark of
    // its own there: the button only flashes.
    const shown = shownCount.current;
    const more =
      waitingCount > shown.waiting || doneCount > shown.done || failedCount > shown.failed;
    void setAttention(waitingCount, doneCount > 0, more).catch(() => {});
    shownCount.current = { waiting: waitingCount, done: doneCount, failed: failedCount };
  }, [waitingCount, doneCount, failedCount]);
  const updateError = useUpdate((state) => state.error);
  const unseenFaults = useDiagnostics((state) => state.unseen);
  const hideTools = useTools((state) => state.hide);

  const menu = useMemo(
    () => buildNewTabMenu(shells, agents, config?.agents ?? []),
    [shells, agents, config],
  );
  // The tab bar shows one project at a time; the sidebar shows all of them.
  const visibleTabs = useMemo(() => tabsOf(tabs, activeProjectId), [tabs, activeProjectId]);
  // One letter for the whole app: the letter of the look, as in the terminal.
  const uiFont = config?.font.family;
  // The folder each tab works in, after its name: where its shell or its
  // agent is, or, until it starts, where the last run left it.
  const places = usePlaces((state) => state.byTab);
  const showFolder = config?.tabs?.show_folder ?? true;
  const folders = useMemo(() => {
    const byTab: Record<number, { text: string; path: string }> = {};
    if (!showFolder) return byTab;
    for (const tab of visibleTabs) {
      const left = tab.restore?.folder;
      const folder = places[tab.id] ?? (left ? { path: left, label: left } : null);
      const project = projects.find((item) => item.id === tab.projectId)?.path ?? null;
      const text = tabFolder(folder, project);
      if (folder && text) byTab[tab.id] = { text, path: folder.path };
    }
    return byTab;
  }, [showFolder, visibleTabs, places, projects]);
  // The name each tab shows: the user's, or what it does (see stores/tabNames).
  const activity = useActivity((state) => state.byTab);
  const titleTemplate = config?.tabs?.title ?? DEFAULT_TITLE;
  const shellNames = useMemo(
    () => Object.fromEntries(shells.map((shell) => [shell.id, shell.name])),
    [shells],
  );
  const names = useMemo(() => {
    const byTab: Record<number, string> = {};
    for (const tab of tabs) {
      byTab[tab.id] = tabName(tab, {
        template: titleTemplate,
        shellName: shellNames[tab.shellId] ?? null,
        agent: agentsOpen[tab.id] ?? null,
        activity: activity[tab.id],
      });
    }
    return byTab;
  }, [tabs, titleTemplate, shellNames, agentsOpen, activity]);
  // A name typed by the user wins. The same name the tab already showed by
  // itself changes nothing, and an empty one gives it back what it does.
  // What the agents of the terminals ask about the others: the window
  // answers with what it knows now.
  const teamView = useRef({ names, places });
  useEffect(() => {
    teamView.current = { names, places };
  }, [names, places]);
  useEffect(() => {
    const stop = onTeamAsk((ask) => {
      const reply = answerAsk(ask, teamWorld(teamView.current));
      void teamAnswer(ask.ask, reply.ok, reply.value).catch(() => {});
    });
    return () => void stop.then((unlisten) => unlisten()).catch(() => {});
  }, []);
  // The terminals that work together, for the marks of their tabs.
  const teamPairs = useTeam((state) => state.pairs);
  const teamPaused = useTeam((state) => state.paused);
  const teamClock = useClock(15_000);
  const partners = useMemo(() => {
    const busy = (id: number) => busyDuck(ducks[id]);
    const byTab: Record<number, number[]> = {};
    for (const tab of visibleTabs) {
      const found = partnersOf(teamPairs, teamPaused, tab.id, teamClock, busy);
      if (found.length > 0) byTab[tab.id] = found;
    }
    return byTab;
  }, [visibleTabs, teamPairs, teamPaused, teamClock, ducks]);
  const reportsFor = useSidePanel((state) => state.reportsFor);
  const agentReports = useSidePanel((state) => state.agentReports);
  // The extensions of the agents, over the window, for the terminal in front.
  const [extensionsOpen, setExtensionsOpen] = useState(false);
  const activeSession = useSessions((state) =>
    activeId === null ? null : (state.byTab[activeId] ?? null),
  );
  const renameTab = (id: number, name: string) => {
    const tab = tabs.find((item) => item.id === id);
    if (!tab) return;
    const base = shellNames[tab.shellId];
    if (name.trim() === names[id] && !chosenName(tab, base ?? null)) return;
    store.rename(id, name, base);
  };
  const activeProject = projects.find((project) => project.id === activeProjectId);
  const activeSet = sets.find((item) => item.id === activeProjectId);
  // The project of the picked terminals, which a new set would belong to.
  const pickedProjectId = tabs.find((tab) => tab.id === picked[0])?.projectId ?? null;
  const pickedProject = projects.find((project) => project.id === pickedProjectId);

  useEffect(() => {
    void start();
    window.addEventListener('keydown', handleShortcut, true);
    // Installers take the focus (administrator prompt, setup window). When it
    // comes back, the tool may be there.
    window.addEventListener('focus', refreshMachine);
    return () => {
      window.removeEventListener('keydown', handleShortcut, true);
      window.removeEventListener('focus', refreshMachine);
    };
  }, []);

  // Closing the install tab is the other moment an install has just finished.
  useEffect(() => {
    if (useSettings.getState().config) refreshTools();
  }, [tabs.length]);

  // The window chrome follows the same theme as the terminal.
  useEffect(() => {
    if (!config) return;
    const { style } = document.documentElement;
    style.setProperty('--term-bg', config.theme.background);
    style.setProperty('--term-fg', config.theme.foreground);
    style.setProperty('--term-accent', config.theme.accent);
    // Red and yellow of the theme, made for its background: what deserves a look.
    style.setProperty('--term-red', config.theme.ansi[1] ?? '#ff5f56');
    style.setProperty('--term-yellow', config.theme.ansi[3] ?? '#f2c744');
    // The other colours of the theme, for the code of the side panel.
    style.setProperty('--term-green', config.theme.ansi[2] ?? '#3ecf5a');
    style.setProperty('--term-blue', config.theme.ansi[4] ?? '#4d8dff');
    style.setProperty('--term-magenta', config.theme.ansi[5] ?? '#c678dd');
    style.setProperty('--term-cyan', config.theme.ansi[6] ?? '#33c9dc');
    // One letter for the whole app: the letter of the look, as in the terminal.
    style.setProperty('--ui-font', config.font.family);
  }, [config]);

  return (
    <div className="flex h-full bg-bg text-fg">
      {guideOpen && (
        <HelpPanel
          version={displayVersion(__APP_VERSION__)}
          onClose={() => {
            toggleGuide();
            focusTerminal();
          }}
          onShowShortcuts={() => {
            toggleGuide();
            if (!helpOpen) toggleHelp();
          }}
          activeId={activeId}
          onOpenExtensions={() => {
            toggleGuide();
            setExtensionsOpen(true);
          }}
          onShowNews={() => {
            toggleGuide();
            useNews.getState().openAll();
          }}
          initialTopic={guideTopic}
        />
      )}
      {languageChoice && (
        <LanguagePicker
          system={systemLang}
          onPick={(lang) => {
            chooseLanguage(lang);
            setTimeout(focusTerminal, 0);
          }}
          font={
            config
              ? {
                  fontFamily: config.font.family,
                  fontSize: panelTextSize(effectiveFontSize(config.font.size, zoom)),
                }
              : undefined
          }
        />
      )}
      {news && !languageChoice && (
        <NewsPanel
          releases={releases().filter((release) => news.includes(release.version))}
          onClose={() => {
            useNews.getState().close();
            // Once the window is gone: while it is up, it keeps the keyboard.
            setTimeout(focusTerminal, 0);
          }}
          onOpenTopic={(topicId) => {
            useNews.getState().close();
            useSettings.getState().openGuideAt(topicId);
          }}
          fontFamily={uiFont}
          fontSize={config?.font.size}
        />
      )}
      {closing && (
        <CloseDialog
          choices={closing}
          onKeep={(tabIds, general, askAgain) => void keepAndClose(tabIds, general, askAgain)}
          onDiscard={(askAgain) => void closeWithoutKeeping(askAgain)}
          onCancel={() => {
            useClosing.getState().setChoices(null);
            focusTerminal();
          }}
          fontFamily={uiFont}
          fontSize={config?.font.size}
        />
      )}
      {extensionsOpen && (
        <ExtensionsPanel
          projectId={
            // With no terminal open, the project on screen.
            tabs.find((tab) => tab.id === activeId)?.projectId ??
            (activeSet ? activeSet.projectId : activeProjectId)
          }
          session={activeSession}
          onClose={() => {
            setExtensionsOpen(false);
            focusTerminal();
          }}
        />
      )}
      {helpOpen && (
        <ShortcutsPanel
          onClose={() => {
            toggleHelp();
            focusTerminal();
          }}
        />
      )}
      {sidebarOpen && config && (
        <>
          <Sidebar
            projects={projects}
            sets={sets}
            tabs={tabs}
            picked={picked}
            onPick={store.pick}
            activeProjectId={activeProjectId}
            activeId={activeId}
            onSelectProject={store.selectProject}
            onAddProject={() => void addProject()}
            onRenameProject={store.renameProject}
            onRemoveProject={store.removeProject}
            onRenameSet={store.renameSet}
            onAddSet={addEmptySet}
            renamingSet={renamingSet}
            onRenamingSetTaken={store.clearRenamingSet}
            onRemoveSet={store.removeSet}
            onMoveToSet={store.moveToSet}
            startFolder={config.start_folder}
            onPickStartFolder={() => void pickStartFolder()}
            onClearStartFolder={() => void setStartFolder(null).catch(() => {})}
            askOnClose={askOnCloseOn}
            onAskOnClose={useClosing.getState().setAsk}
            onPickProjectStart={(id) => void pickProjectStart(id)}
            onClearProjectStart={(id) => store.setProjectStart(id, null)}
            menu={menu}
            onPickIn={openTabIn}
            onActivateTab={store.activate}
            onMoveTab={store.moveTab}
            onRenameTab={renameTab}
            names={names}
            onCloseTab={store.close}
            onShowShortcuts={toggleHelp}
            onShowExtensions={() => setExtensionsOpen(true)}
            width={sidebarWidth}
            fontFamily={config.font.family}
            fontSize={config.font.size}
            templates={templates}
            currentTemplate={currentTemplate(templates, config)}
            shells={shells}
            defaultShell={pickDefaultShell(config, shells)?.id ?? null}
            onSetDefaultShell={(id) => void setDefaultShell(id).catch(() => {})}
            language={language}
            onSetLanguage={chooseLanguage}
            onMenuDone={focusTerminal}
            waiting={waiting}
            done={done}
            failed={failed}
            badges={badges}
            ducks={ducks}
            look={config.theme}
            agents={agentsOpen}
            onApplyTemplate={(id) => void applyTemplate(id)}
          />
          <Divider
            label={tr('Ancho de la barra de proyectos', 'Width of the projects bar')}
            now={sidebarWidth}
            min={SIDEBAR_WIDTH.min}
            max={SIDEBAR_WIDTH.max}
            // The sidebar starts at the left edge of the window, and the
            // pointer holds the divider by its middle, 3px further right.
            onDrag={(clientX) => setSidebarWidth(clientX - 3)}
            onStep={(direction) => setSidebarWidth(sidebarWidth + direction * SIDEBAR_STEP)}
          />
        </>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <TabBar
          tabs={visibleTabs}
          fontFamily={uiFont}
          fontSize={config?.font.size}
          activeId={activeId}
          menu={menu}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={toggleSidebar}
          onSelect={store.activate}
          picked={picked}
          onPickTab={store.pick}
          onMoveTab={store.moveTab}
          onClose={store.close}
          onNew={openTab}
          onPick={pickFromMenu}
          split={split}
          guideOpen={guideOpen}
          onToggleGuide={toggleGuide}
          unseenFaults={unseenFaults}
          sidePanelOpen={sidePanelOpen}
          onToggleSidePanel={toggleSidePanel}
          onMenuDone={focusTerminal}
          waiting={waiting}
          done={done}
          failed={failed}
          badges={badges}
          autopilot={autopilot}
          ducks={ducks}
          look={config?.theme}
          agents={agentsOpen}
          folders={folders}
          names={names}
          renaming={renaming}
          onRenaming={store.setRenaming}
          onRename={renameTab}
          partners={partners}
          paused={teamPaused}
          onTogglePair={useTeam.getState().togglePause}
          notice={
            (update || browserUpdate.ready || browserUpdate.done) && (
              <UpdateButton
                update={update}
                browser={browserUpdate}
                onInstallBrowser={() => void useUpdate.getState().installBrowser()}
                error={updateError}
                onInstallNow={() => void useUpdate.getState().installNow()}
                onDone={focusTerminal}
              />
            )
          }
        />

        {picked.length > 0 && (
          <PickedBar
            count={picked.length}
            project={pickedProject?.name ?? tr('General', 'General')}
            defaultName={nextSetName(sets, pickedProjectId)}
            onCreate={(name) => {
              if (store.addSet(name)) setMade();
              focusTerminalAfterKey();
            }}
            onCancel={() => {
              store.clearPicked();
              focusTerminal();
            }}
            fontFamily={uiFont}
            fontSize={config?.font.size}
          />
        )}

        {/* Extensions shows what the agents said about its own switch. */}
        {reportsFor && agentReports && !(extensionsOpen && reportsFor === 'switch') && (
          <AgentReports
            headline={
              reportsFor === 'set'
                ? tr(
                    'Conjunto listo: sus agentes tienen sus herramientas desde su próxima sesión.',
                    'Set ready: its agents have their tools from their next session.',
                  )
                : reportsFor === 'start'
                  ? tr(
                      'Tus agentes ya tienen el navegador, las demás terminales, BrowserSkynnet (si está instalado) y DuckBord, desde su próxima sesión. Puedes apagarlos en Configuración › Extensiones y en la pestaña DuckBord del panel.',
                      'Your agents now have the browser, the other terminals, BrowserSkynnet (if installed) and DuckBord, from their next session. You can turn them off in Settings › Extensions and in the DuckBord tab of the panel.',
                    )
                  : undefined
            }
            reports={agentReports}
            onDone={() => {
              useSidePanel.getState().clearAgentReports();
              focusTerminal();
            }}
            className="border-b border-fg/10 bg-fg/[0.04] px-3 py-2 text-xs"
          />
        )}

        <ToolsBar
          tools={tools}
          needs={needsOf(toolNeeds, activeId)}
          skipped={skippedTools}
          hidden={toolsHidden}
          fontFamily={uiFont}
          fontSize={config?.font.size}
          onInstall={installTool}
          onSkip={skipTools}
          onHide={hideTools}
        />

        {configError && (
          <div
            role="alert"
            className="flex items-start gap-3 bg-fg/10 px-3 py-2 text-sm select-text"
          >
            <p className="min-w-0 flex-1">
              {tr(
                'El archivo de configuración tiene un error y se mantiene la configuración anterior:',
                'The settings file has an error, and the previous settings stay:',
              )}{' '}
              {configError}
            </p>
            <button
              type="button"
              onClick={dismissConfigError}
              className="shrink-0 underline outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {tr('Cerrar', 'Close')}
            </button>
          </div>
        )}

        {config && (
          <Welcome
            fontFamily={config.font.family}
            fontSize={config.font.size}
            look={config.theme}
            padding={config.padding}
          />
        )}

        <main
          ref={workRef}
          className="relative min-h-0 flex-1 bg-cover bg-center"
          style={backgroundUrl ? { backgroundImage: `url("${backgroundUrl}")` } : undefined}
        >
          {/* Every started terminal stays mounted, also those of other
              projects: switching project must not stop what runs in them. */}
          {tabs
            .filter((tab) => tab.started)
            .map((tab) => (
              <TerminalPane
                key={tab.id}
                tab={tab}
                active={tab.id === activeId}
                frame={frameOf(tab.id)}
                marked={split !== null && tab.id === activeId}
                onConnect={connectTo}
              />
            ))}

          {split && (
            <Divider
              label={tr('Reparto entre las dos terminales', 'Share between the two terminals')}
              now={splitRatio * 100}
              min={SPLIT_RATIO.min * 100}
              max={SPLIT_RATIO.max * 100}
              onDrag={(clientX) => {
                const area = workRef.current?.getBoundingClientRect();
                if (area) setSplitRatio((clientX - area.left) / area.width);
              }}
              onStep={(direction) => setSplitRatio(splitRatio + direction * SPLIT_STEP)}
              className="absolute inset-y-0 -translate-x-1/2"
              style={{ left: leftShare }}
            />
          )}

          {config && visibleTabs.length === 0 && (
            <div className="grid h-full place-items-center text-sm text-fg/60">
              {shellChoice && shells.length > 1 ? (
                <ShellPicker
                  shells={shells}
                  onPick={chooseDefaultShell}
                  onSkip={() => chooseDefaultShell(null)}
                  font={{
                    fontFamily: config.font.family,
                    fontSize: panelTextSize(effectiveFontSize(config.font.size, zoom)),
                  }}
                />
              ) : shells.length > 0 ? (
                <div className="text-center">
                  {activeProject && <p className="mb-3 select-text">{activeProject.path}</p>}
                  {activeSet && (
                    <p className="mb-3 max-w-[40ch]">
                      {(() => {
                        const from =
                          activeSet.projectId === null
                            ? tr('General', 'General')
                            : (projects.find((project) => project.id === activeSet.projectId)
                                ?.name ?? tr('su proyecto', 'its project'));
                        return tr(
                          `«${activeSet.name}» no tiene terminales. Abre una aquí, o trae otras de ${from} con el botón de conjunto de su fila en la barra lateral.`,
                          `«${activeSet.name}» has no terminals. Open one here, or bring others from ${from} with the set button of its row in the sidebar.`,
                        );
                      })()}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => openTab()}
                    className="rounded border border-fg/20 px-4 py-2 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {tr('Nueva terminal', 'New terminal')}
                  </button>
                </div>
              ) : (
                <p>
                  {tr(
                    'No se encontró ningún shell instalado en este equipo.',
                    'No shell was found installed on this computer.',
                  )}
                </p>
              )}
            </div>
          )}
        </main>
      </div>

      {sidePanelOpen && (
        <Divider
          label={tr('Ancho del panel lateral', 'Width of the side panel')}
          now={sidePanelWidth}
          min={PANEL_WIDTH.min}
          max={PANEL_WIDTH.max}
          // The panel ends at the right edge of the window, and the pointer
          // holds the divider by its middle.
          onDrag={(clientX) => setSidePanelWidth(window.innerWidth - clientX - 3)}
          onStep={(direction) => setSidePanelWidth(sidePanelWidth - direction * PANEL_STEP)}
        />
      )}
      <SidePanel
        onWork={workOnCard}
        activeId={activeId}
        covered={
          guideOpen ||
          helpOpen ||
          extensionsOpen ||
          news !== null ||
          closing !== null ||
          languageChoice
        }
        fontFamily={uiFont}
        fontSize={config?.font.size}
      />
      <TeamFlight look={config?.theme} />
    </div>
  );
}
