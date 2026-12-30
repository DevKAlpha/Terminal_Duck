import { useCallback, useEffect, useRef, useState } from 'react';
import { readText, writeText } from '@tauri-apps/plugin-clipboard-manager';
import { FitAddon } from '@xterm/addon-fit';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { WebglAddon } from '@xterm/addon-webgl';
import { Terminal, type ITerminalOptions } from '@xterm/xterm';
import {
  agentConversation,
  autopilotAddRule,
  autopilotChoose,
  autopilotCreate,
  autopilotOpen,
  autopilotPlan,
  autopilotRules,
  clipboardPaste,
  imagePreview,
  killPty,
  onFilesDropped,
  openExternal,
  notifyUser,
  setPlanSuggestion,
  openFolder,
  pathsExist,
  resizePty,
  revealPath,
  sessionPlace,
  setAgent as tellAgent,
  spawnPty,
  windowInUse,
  writePty,
  type Config,
  type Place,
  type RulesFile,
} from '../ipc';
import { playDuckSqueak } from '../duckSound';
import {
  agentFinished,
  DONE_CONFIRM_MS,
  sameDuck,
  useAttention,
  type AutopilotEntry,
  type Duck,
} from '../stores/attention';
import { useNetwork } from '../stores/network';
import { decide, parseRules, proposeRule, rejectionMessage } from '../stores/autopilot';
import { askTitle, detectAsk, permissionAsk, type AgentAsk } from '../stores/asks';
import { AGENT_NAMES, describeRequest, type PermissionRequest } from '../stores/permissions';
import { CONFIRM_MS, readDelay, sight, type Sighting } from '../stores/screenRead';
import {
  detectPlanning,
  planFileTail,
  planText,
  rulesFromPlan,
  type PlanningState,
} from '../stores/planning';
import type { Hint } from '../stores/guide';
import { useHistory } from '../stores/history';
import { isPicture, nativeImagePaste, pathsToInput, planPaste } from '../stores/paste';
import { opensLink } from '../stores/pathLinks';
import { usePrograms } from '../stores/programs';
import { installTool } from '../stores/install';
import { installableCommands, useTools } from '../stores/tools';
import { useRemote } from '../stores/remote';
import {
  barTextSize,
  effectiveFontSize,
  loadFonts,
  panelTextSize,
  useSettings,
} from '../stores/settings';
import { useSessions } from '../stores/sessions';
import { useTabs, type Tab } from '../stores/tabs';
import { cleanTask, useActivity } from '../stores/tabNames';
import {
  agentBusy,
  agentFailed,
  agentScreen,
  agentStirred,
  commandFailed,
  installsSomething,
  BORED_AFTER_MS,
  programOf,
  restStage,
  showsWorking,
  typedByUser,
  type RestStage,
  WORKING_DELAY_MS,
} from '../stores/working';
import { FOLDED_KEYS, questionBelow, type FoldedLink } from '../stores/folded';
import { registerPaneActions } from '../stores/paneActions';
import { currentBindings } from '../stores/keys';
import { isAction } from '../stores/shortcuts';
import { agentTip } from '../stores/agentTips';
import { terminalTheme } from '../stores/theme';
import { HintBar } from './HintBar';
import { HoveredPicture, PastedPictures } from './PicturePreview';
import { addPasted, removePasted, restartPasted, type Pasted } from '../stores/pastedStack';
import { AutopilotPanel, type PanelState } from './AutopilotPanel';
import { attachFoldedLinks } from './foldedLinks';
import { attachPathLinks } from './pathLinks';
import { attachScrollbar } from './terminalScrollbar';
import { attachAgentHole } from './agentHole';
import { attachPromptAssist, type PromptAssist } from './promptAssist';
import { attachAgentEdit, type AgentEdit } from './agentEdit';
import { StatusBar } from './StatusBar';
import {
  conversationOf,
  restoredText,
  screenLines,
  snapshots,
  withConversation,
  type Snapshot,
} from '../stores/session';
import type { SessionAgent } from '../ipc';
import { usePlaces } from '../stores/places';
import { canDeliver, registerTeamPane, useTeam } from '../stores/team';
import { inputBox } from '../stores/agentInput';
import { tr } from '../i18n';

/**
 * The part of the user's configuration that xterm.js draws. `seeThrough`
 * says whether this screen was opened able to show a picture behind it.
 */
function terminalOptions(config: Config, zoom: number, seeThrough: boolean): ITerminalOptions {
  return {
    fontFamily: config.font.family,
    fontSize: effectiveFontSize(config.font.size, zoom),
    lineHeight: config.font.line_height,
    fontWeight: '400',
    fontWeightBold: '700',
    // Programs often print dim grey on dark; this lifts such text to a
    // readable contrast (WCAG AA) without touching colours that already pass.
    minimumContrastRatio: 4.5,
    // A character the font lacks comes from another font, often a wider
    // one (the symbols AI agents draw). Squeezed into its cell, it cannot
    // spill over the next one.
    rescaleOverlappingGlyphs: true,
    // A thin scroll bar: the columns it does not take go to the text. The
    // app draws its own in that strip (components/terminalScrollbar).
    overviewRuler: { width: 8 },
    scrollback: config.scrollback,
    cursorStyle: config.cursor.style,
    cursorBlink: config.cursor.blink,
    theme: terminalTheme(config, seeThrough),
  };
}

/**
 * Keys the terminal handles itself. Returns `false` for them so xterm.js
 * does not also send them to the shell.
 *
 * The keys are the user's (see stores/shortcuts): out of the factory,
 * Shift+Enter is the new line, Ctrl+Shift+C copies and Ctrl+V or
 * Ctrl+Shift+V paste.
 *
 * The new line is sent as Escape + Enter. A terminal has no code of its own
 * for it, and this is the one AI agents (Claude Code and others) read as
 * "new line, do not send yet". Shells treat it as a plain Enter.
 *
 * Ctrl+C copies only when text is selected; otherwise it stays the interrupt
 * key, whatever the user chose. `paste` reads the clipboard, which can hold
 * files or a picture as well as text.
 */
/** The rows of the screen, top to bottom, without the scroll-back. */
function screenRows(term: Terminal): string[] {
  const buffer = term.buffer.active;
  const rows: string[] = [];
  for (let y = buffer.baseY; y < buffer.baseY + term.rows; y++) {
    rows.push(buffer.getLine(y)?.translateToString(true) ?? '');
  }
  return rows;
}

/** The last `count` rows of the terminal, its history included, oldest first. */
function recentRows(term: Terminal, count: number): string[] {
  const buffer = term.buffer.active;
  const end = buffer.baseY + term.rows;
  const rows: string[] = [];
  for (let y = Math.max(0, end - count); y < end; y++) {
    rows.push(buffer.getLine(y)?.translateToString(true) ?? '');
  }
  return rows;
}

/** How far back the plan is looked for on screen, when its file cannot be read. */
const PLAN_ROWS = 400;

/**
 * Preparing the autopilot's rules while the user plans with an agent (see
 * stores/planning), once per run of the agent: not offered yet, offered,
 * turned down, being prepared, or done.
 */
type PlanPhase = 'idle' | 'offered' | 'declined' | 'learning' | 'done';
/** The bars of that offer, which show with the autopilot off. */
const PLAN_PANELS = new Set<PanelState['kind']>(['suggest', 'learning', 'review']);
/** What the bar shows when no request waits: the rules being prepared, or nothing. */
const restingPanel = (learningPath: string | null): PanelState | null =>
  learningPath ? { kind: 'learning', path: learningPath } : null;

/** Time for an agent to take a "no" before it is told why. */
const REASON_AFTER_MS = 900;
/** How long the autopilot says it loaded its rules, when they had no error. */
const LOADED_FOR_MS = 6000;
const NO_ENTRIES: AutopilotEntry[] = [];

function terminalKeys(
  term: Terminal,
  assist: PromptAssist,
  agentEdit: AgentEdit,
  paste: () => void,
) {
  return (event: KeyboardEvent): boolean => {
    // Suggestions and editing by selection come first: they only take a key
    // while the user is typing a command at a prompt, or writing to an agent.
    if (event.type === 'keydown' && (assist.handleKey(event) || agentEdit.handleKey(event))) {
      event.preventDefault();
      return false;
    }
    const bindings = currentBindings();
    if (isAction(event, 'newline', bindings)) {
      // Also swallow the key press and key up, or Enter would follow.
      if (event.type === 'keydown') term.input('\x1b\r', true);
      return false;
    }
    if (event.type !== 'keydown') return true;
    const smartCopy =
      event.ctrlKey && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'c';
    if (isAction(event, 'copy', bindings) || (smartCopy && term.hasSelection())) {
      event.preventDefault();
      if (term.hasSelection()) {
        void writeText(term.getSelection());
        term.clearSelection();
      }
      return false;
    }
    if (isAction(event, 'paste', bindings)) {
      // Without this the webview would paste a second time by itself.
      event.preventDefault();
      paste();
      return false;
    }
    return true;
  };
}

interface TerminalPaneProps {
  tab: Tab;
  active: boolean;
  /**
   * Where the pane is drawn inside the work area, as CSS lengths: the whole
   * of it, or one half of a split. `null` keeps the pane mounted and hidden.
   */
  frame: { left: string; width: string } | null;
  /** Marks the pane as the one with the keyboard. Only needed when two are on screen. */
  marked: boolean;
  /** Opens a terminal on another machine over SSH: `machine` or `user@machine`. */
  onConnect: (target: string) => void;
}

/**
 * One tab: an xterm.js screen bound to one shell session.
 *
 * Inactive panes stay mounted but hidden, so their screen and history survive
 * a tab switch. The shell lives exactly as long as the pane.
 */
export function TerminalPane({ tab, active, frame, marked, onConnect }: TerminalPaneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const assistRef = useRef<PromptAssist | null>(null);
  // Whether this pane is the one on screen, for events that reach every pane.
  const activeRef = useRef(active);
  // What the line under the terminal says about the command being typed.
  const [hint, setHint] = useState<Hint | null>(null);
  // The session of this pane, for the buttons of the bar under it.
  const sessionRef = useRef<number | null>(null);
  // The folder the shell is in and its Git branch.
  const [place, setPlace] = useState<Place | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // What the duck of this terminal shows: work, an agent's question or
  // sleep (see stores/attention). The duck under the terminal swims for
  // commands.
  const duck = useAttention((state) => state.ducks[tab.id]);
  // A paste of several lines that waits for the user's yes.
  const [pendingPaste, setPendingPaste] = useState<{ text: string; lines: number } | null>(null);
  // Pictures just pasted or dropped, shown as thumbnails for a few seconds,
  // until the next command (see stores/pastedStack).
  const [pastes, setPastes] = useState<Pasted[]>([]);
  const removePastes = useCallback(
    (ids: number[]) => setPastes((before) => removePasted(before, ids)),
    [],
  );
  // The picture whose path is under the pointer.
  const [hovered, setHovered] = useState<{ path: string; x: number; y: number } | null>(null);
  /** Reads a picture named in this terminal, for its thumbnail. */
  const loadPicture = useCallback(
    (path: string) => {
      const id = sessionRef.current;
      return id === null
        ? Promise.reject(new Error('the shell has not started'))
        : imagePreview(id, tab.shellId, path);
    },
    [tab.shellId],
  );
  /** Answers the question about a paste and gives the keyboard back. */
  const endPaste = (accepted: boolean) => {
    if (accepted && pendingPaste) termRef.current?.paste(pendingPaste.text);
    setPendingPaste(null);
    termRef.current?.focus();
  };
  // Whether this screen can show a picture behind it. xterm.js fixes that
  // when a screen opens, so it is remembered for later theme changes.
  const seeThroughRef = useRef(false);
  const config = useSettings((state) => state.config);
  // Space between the text and the edges of the window, from the configuration.
  const padding = config?.padding ?? 4;
  const zoom = useSettings((state) => state.zoom);
  // The autopilot of this terminal (see stores/autopilot): its bar, its log
  // and how many rules it follows.
  const [panel, setPanel] = useState<PanelState | null>(null);
  const [ruleCount, setRuleCount] = useState<number | null>(null);
  const autopilotOn = useAttention((state) => state.autopilot[tab.id] === true);
  const log = useAttention((state) => state.log[tab.id]) ?? NO_ENTRIES;
  // What the effect below knows and the rest of the pane uses.
  const placeRef = useRef<Place | null>(null);
  const requestRef = useRef<PermissionRequest | null>(null);
  // What the agent asks now, a request for permission or not (see stores/asks).
  const askRef = useRef<AgentAsk | null>(null);
  const sendRef = useRef<(data: string) => void>(() => {});
  const pilotRef = useRef<(request: PermissionRequest) => void>(() => {});
  const planPhaseRef = useRef<PlanPhase>('idle');
  const planningRef = useRef<PlanningState | null>(null);
  // The rules file being prepared while the user plans.
  const learningPathRef = useRef<string | null>(null);
  const harvestRef = useRef<() => void>(() => {});
  const readNowRef = useRef<() => void>(() => {});
  const remoteAvailable = useRemote((state) => state.available);
  const hosts = useRemote((state) => state.hosts);

  // Create the screen and its shell once per tab.
  useEffect(() => {
    const host = hostRef.current;
    const initial = useSettings.getState();
    if (!host || !initial.config) return;

    // Blending with a picture costs drawing time, so only screens opened
    // while a picture is set pay for it.
    const seeThrough = initial.backgroundUrl !== null;
    seeThroughRef.current = seeThrough;
    // A link opens with a click, as on a web page, unless the click was
    // for selecting text (see `opensLink`).
    const follows = (event: MouseEvent) => opensLink(event, term.hasSelection());
    const followLink = (event: MouseEvent, url: string) => {
      if (follows(event)) void openExternal(url);
    };
    const term = new Terminal({
      ...terminalOptions(initial.config, initial.zoom, seeThrough),
      allowTransparency: seeThrough,
      // Needed by the Unicode addon below.
      allowProposedApi: true,
      // Links that programs mark themselves (OSC 8), common in agent output.
      linkHandler: {
        activate: (event, url) => openLink(event, url),
        hover: (event, url) => {
          if (/^file:/i.test(url)) hoverLink(event, url);
        },
        leave: () => leaveLink(),
      },
    });
    // Agents draw their screens with emoji and wide characters. Without the
    // current width tables the cursor drifts and boxes break.
    term.loadAddon(new Unicode11Addon());
    term.unicode.activeVersion = '11';
    // Plain web addresses in the output, for example a sign-in link.
    term.loadAddon(new WebLinksAddon(followLink));
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    // The black hole an agent leaves under its box when the box gets
    // shorter: kept under the screen (see agentHole). `running` is read
    // later, once there is output.
    const hole = attachAgentHole(term, () => running !== null && programOf(running) in AGENT_NAMES);
    const scrollbar = attachScrollbar(term, host, hole.hidden);
    // The GPU renderer is loaded while the pane is on screen (see below).
    fit.fit();
    termRef.current = term;
    fitRef.current = fit;

    let disposed = false;
    let sessionId: number | null = null;
    // Input produced before the session id is known. It cannot be dropped:
    // on Windows the shell asks for the cursor position at start and waits
    // for the answer xterm.js sends back.
    let earlyInput = '';
    const send = (data: string) => {
      if (sessionId === null) earlyInput += data;
      else void writePty(sessionId, data);
    };
    // The command running in the shell now, `null` at a prompt. Known only
    // through the prompt marks: without them it stays `null`.
    let running: string | null = null;
    // What the last run left here (see stores/session): its old screen
    // goes up first, dimmed, with what comes next.
    const restore = useTabs.getState().tabs.find((other) => other.id === tab.id)?.restore ?? null;
    if (restore) term.write(restoredText(restore));
    // The command the shell runs first: the agent of the last run back to
    // its conversation, or the one the tab was opened with. A new
    // conversation of Claude Code gets its id here, so it can be found again.
    const opening = restore
      ? (restore.resume?.command ?? null)
      : tab.initialCommand
        ? withConversation(tab.initialCommand, crypto.randomUUID())
        : null;
    // The command the tab was opened with, until the shell starts it.
    let startCommand = opening;
    // What the duck in the tab shows (see stores/attention) comes from what
    // this terminal is at. A shell prompt has been seen (with the prompt
    // marks): `running` at `null` means a prompt, not a shell starting.
    let promptSeen = false;
    // A command at work since then, `null` for none, and whether it
    // installs something (see `installsSomething`).
    let commandSince: number | null = null;
    let commandInstalls = false;
    // What the AI agent in the foreground is at, by its screen, and since
    // when. `null` with no agent.
    let agent: { state: 'working' | 'asking' | 'resting'; since: number } | null = null;
    // When the user last typed here: a message of another terminal waits
    // until they stop (see stores/team).
    let typedAt = 0;
    // The last thing typed, line shown by the shell or change of the above.
    let stirredAt = Date.now();
    // What the duck at rest is at, by how long nothing happened (see
    // `restStage`): awake, bored (a shell with no agent) or asleep.
    let rest: RestStage = 'awake';
    let sleepTimer = 0;
    const showDuck = () => {
      // An agent that finished, not seen yet: it celebrates, not sleeps.
      // Work that failed, not seen yet: it sits under a storm cloud.
      const finished = useAttention.getState().done[tab.id];
      const failedAt = useAttention.getState().failed[tab.id];
      // With no internet, an agent can do nothing, and a shell at rest
      // neither: the duck looks for the connection. A command at work goes
      // on, it may not need it; an agent that asks still waits for the user.
      const offlineSince = useNetwork.getState().offlineSince;
      const next: Duck | null =
        commandSince !== null
          ? { kind: 'working', since: commandSince, by: commandInstalls ? 'install' : 'command' }
          : agent?.state === 'asking'
            ? { kind: 'asking', since: agent.since }
            : offlineSince !== null
              ? { kind: 'offline', since: offlineSince, busy: agent?.state === 'working' }
              : agent?.state === 'working'
                ? { kind: 'working', since: agent.since, by: 'agent' }
                : failedAt !== undefined
                  ? { kind: 'failed', since: failedAt }
                  : finished !== undefined
                    ? { kind: 'done', since: finished }
                    : rest === 'asleep'
                      ? { kind: 'asleep', since: stirredAt }
                      : rest === 'bored'
                        ? { kind: 'bored', since: stirredAt }
                        : null;
      const attention = useAttention.getState();
      if (!sameDuck(attention.ducks[tab.id], next)) attention.setDuck(tab.id, next);
    };
    // Nothing runs: the shell waits at its prompt, or the agent for the
    // user's next message. A program that talks with the user (an editor, a
    // console) is running something.
    const resting = () =>
      commandSince === null && ((promptSeen && running === null) || agent?.state === 'resting');
    // Gets bored, then falls asleep, once nothing happened for long
    // enough; an agent that waits for its message only falls asleep.
    const doze = () => {
      sleepTimer = 0;
      if (disposed || !resting()) return;
      const { stage, next } = restStage(Date.now() - stirredAt, agent !== null);
      if (stage !== rest) {
        rest = stage;
        showDuck();
      }
      if (next !== null) sleepTimer = window.setTimeout(doze, next);
    };
    // Something happened: the duck wakes up, and counts again from now.
    // Cheap, as it runs at every key and every output: the timer, once
    // set, reads `stirredAt` when it goes off.
    const stir = () => {
      stirredAt = Date.now();
      if (rest !== 'awake') {
        rest = 'awake';
        showDuck();
      }
      if (!sleepTimer) sleepTimer = window.setTimeout(doze, BORED_AFTER_MS);
    };
    // A command at work, or (`null`) none: an agent's work is left alone.
    // `installs`: the command installs something.
    const commandWork = (since: number | null, installs = false) => {
      if (since === commandSince && installs === commandInstalls) return;
      commandSince = since;
      commandInstalls = since !== null && installs;
      stir();
      showDuck();
    };
    // The AI agent running here and its conversation, for the file manager,
    // the bar under the terminal and the next run.
    let agentRun: SessionAgent | null = null;
    // The AI agent open in this terminal, from the command that runs: its
    // tab and its row take its colour until the prompt comes back. A shell,
    // a script or a command of the system is not an agent.
    const markAgent = () => {
      const program = running === null ? null : programOf(running);
      const isAgent = program !== null && program in AGENT_NAMES;
      useAttention.getState().setAgent(tab.id, isAgent ? program : null);
      const next =
        isAgent && running !== null ? { program, conversation: conversationOf(running) } : null;
      if (next?.program === agentRun?.program && next?.conversation === agentRun?.conversation) {
        return;
      }
      agentRun = next;
      if (sessionId !== null) void tellAgent(sessionId, next).catch(() => {});
    };
    // Claude Code started without naming its conversation: it is looked for
    // in its files, once it has written them.
    const learnConversation = () => {
      const run = agentRun;
      if (sessionId === null || run?.program !== 'claude' || run.conversation) return;
      void agentConversation(sessionId)
        .then((conversation) => {
          if (conversation && agentRun === run) agentRun = { ...run, conversation };
        })
        .catch(() => {});
    };
    // What the AI agent `program` is at, by the bottom of its screen: an
    // agent that asks (`asks`: see stores/asks) waits for the user, also
    // while the user scrolled its view up, and one that shows the key that
    // stops it works (see `agentBusy`). Other programs are not agents.
    const readAgent = (program: string | null, rows: string[], asks: boolean) => {
      const state =
        program === null || !(program in AGENT_NAMES)
          ? null
          : asks || questionBelow(rows)
            ? 'asking'
            : agentBusy(program, rows)
              ? 'working'
              : 'resting';
      if (state === (agent?.state ?? null)) return;
      agent = state === null ? null : { state, since: Date.now() };
      // The agent may have moved to another folder, and has written more.
      if (agentRun) {
        learnConversation();
        refreshPlace();
      }
      stir();
      showDuck();
    };

    // What an AI agent prints is read for a tip about it (see `agentTip`):
    // only while one runs, and the same tip is not set again on every
    // redraw of the agent's screen. A tip leaves after a while.
    const decoder = new TextDecoder();
    let tipShown: string | null = null;
    let tipTimer = 0;
    const readAgentOutput = (bytes: Uint8Array) => {
      if (running === null) return;
      const tip = agentTip(running, decoder.decode(bytes, { stream: true }));
      if (!tip || tip.text === tipShown) return;
      tipShown = tip.text;
      setHint(tip);
      window.clearTimeout(tipTimer);
      tipTimer = window.setTimeout(() => {
        tipShown = null;
        setHint((current) => (current === tip ? null : current));
      }, 20_000);
    };

    // Asks where the shell is now. A command may have changed the folder or
    // the branch, so this runs at every prompt.
    const refreshPlace = () => {
      if (sessionId === null) return;
      sessionPlace(sessionId)
        .then((next) => {
          if (disposed) return;
          placeRef.current = next;
          setPlace(next);
          // Its tab shows the same folder.
          usePlaces.getState().set(tab.id, next);
          setNotice(null);
          // What the project here calls for, for the bar of missing tools.
          useTools.getState().setNeeds(tab.id, next?.needs ?? []);
        })
        // The bar keeps what it showed: a place that cannot be read is not
        // worth interrupting the user for.
        .catch(() => {});
    };

    // An AI agent that waits for permission (see stores/permissions): the
    // bottom of its screen is read once its output settles, or a moment
    // after, if it keeps drawing (see stores/screenRead). A new request
    // squeaks and counts; with the autopilot on, the rules answer it first.
    let settleTimer = 0;
    // When the oldest output not read yet came (0: all of it was read).
    let unreadSince = 0;
    // The request that counts, and a change seen once.
    let sighting: Sighting = { shown: null };
    // What the agent showed at the last reading (see `agentScreen`).
    let lastShown: string | null = null;
    // Whether the user is looking at this very terminal: it is the one on
    // screen, and the window is the one in use. The system says that: the
    // web view's own focus stays on after the window is minimized, and
    // every question after it went unheard.
    const looking = (): Promise<boolean> =>
      activeRef.current ? windowInUse().catch(() => document.hasFocus()) : Promise.resolve(false);
    // The duck squeaks and, with the window out of sight, the system shows
    // `title` and `body`, as far as [notifications] lets them.
    const tell = (title: string, body: string) => {
      const notifications = useSettings.getState().config?.notifications;
      if (!notifications) return;
      if (notifications.system) void notifyUser(title, body).catch(() => {});
      try {
        if (notifications.sound) playDuckSqueak(notifications.volume);
      } catch {
        // No sound this time: the number and the system still tell.
      }
    };
    // The user has to answer: the duck squeaks and, with the window out of
    // sight, the system shows what the agent asks. Not while the user is
    // looking at this very terminal; nothing else holds it back.
    const squeak = (ask: AgentAsk) => {
      void looking().then((seen) => {
        if (seen || disposed) return;
        tell(askTitle(ask), ask.text);
      });
    };
    // An agent that finished its work and waits for the next message: the
    // same squeak as a request, and a «:D» instead of a number. Only once it
    // still rests a moment later (it may only be between two steps), and
    // not while the user is looking at this very terminal. An agent that
    // works, asks or closes again takes its «:D» away.
    let doneTimer = 0;
    // When the work began: a pause between two steps does not start it again.
    let workSince: number | null = null;
    const noteAgent = (program: string | null) => {
      window.clearTimeout(doneTimer);
      doneTimer = 0;
      const now = agent?.state ?? null;
      if (now === 'working') workSince ??= agent?.since ?? Date.now();
      if (now !== 'resting') {
        // An agent that asks or closes leaves that work unfinished.
        if (now !== 'working') workSince = null;
        const { done, failed, setDone, setFailed } = useAttention.getState();
        if (tab.id in done) setDone(tab.id, null);
        if (tab.id in failed) setFailed(tab.id, null);
        return;
      }
      if (workSince === null) return;
      const worked = { state: 'working' as const, since: workSince };
      const restAt = Date.now();
      const name = (program !== null && AGENT_NAMES[program]) || tr('El agente', 'The agent');
      doneTimer = window.setTimeout(() => {
        doneTimer = 0;
        if (disposed || agent?.state !== 'resting') return;
        // It still rests: that work is over, finished or too short to tell.
        workSince = null;
        if (!agentFinished(worked, 'resting', restAt)) return;
        // Its last message says whether that work ended in an error.
        const failed = program !== null && agentFailed(program, screenRows(term));
        const notifications = useSettings.getState().config?.notifications;
        if (!(failed ? notifications?.failed : notifications?.done)) return;
        void looking().then((seen) => {
          if (seen || disposed || agent?.state !== 'resting') return;
          if (failed) {
            useAttention.getState().setFailed(tab.id, Date.now());
            showDuck();
            tell(
              tr(`${name} acabó en un error`, `${name} ended in an error`),
              tr(
                'Su trabajo acabó en un error de la API. Mira qué dice y vuelve a intentarlo.',
                'Its work ended in an error of the API. See what it says and try again.',
              ),
            );
            return;
          }
          useAttention.getState().setDone(tab.id, Date.now());
          showDuck();
          tell(
            tr(`${name} terminó`, `${name} finished`),
            tr(
              'Terminó su trabajo y espera tu siguiente mensaje.',
              'It finished its work and waits for your next message.',
            ),
          );
        });
      }, DONE_CONFIRM_MS);
    };
    // A command that worked long enough to show its duck (`since`) ended
    // with `status`: an error, not stopped by the user, puts the duck under
    // a storm cloud with a «:(», and the system tells, as for an agent that
    // finished. Not while the user is looking at this very terminal: they
    // see it fail.
    const noteCommandEnd = (command: string, since: number, status: number | null) => {
      if (Date.now() - since < WORKING_DELAY_MS || !commandFailed(status)) return;
      if (!useSettings.getState().config?.notifications.failed) return;
      const shown = command.length > 40 ? `${command.slice(0, 39)}…` : command;
      void looking().then((seen) => {
        if (seen || disposed) return;
        useAttention.getState().setFailed(tab.id, Date.now());
        showDuck();
        tell(
          tr(`«${shown}» falló`, `«${shown}» failed`),
          tr(`Acabó con el código ${status}.`, `It ended with code ${status}.`),
        );
      });
    };
    // An agent that plans: preparing the autopilot's rules is offered, once
    // per run of the agent, to a project without rules and with the
    // autopilot off. Once the plan is approved, they get what it names.
    const readPlanning = (state: PlanningState | null) => {
      if (state === planningRef.current) return;
      planningRef.current = state;
      if (state === null) return;
      if (planPhaseRef.current === 'learning') {
        if (state === 'approval') harvestRef.current();
        return;
      }
      if (planPhaseRef.current !== 'idle') return;
      const config = useSettings.getState().config;
      if (!config?.autopilot.suggest_on_plan) return;
      if (useAttention.getState().autopilot[tab.id]) return;
      planPhaseRef.current = 'offered';
      void autopilotRules(tab.projectId)
        .catch((): RulesFile | null => null)
        .then((file) => {
          if (disposed || planPhaseRef.current !== 'offered') return;
          // A project with rules already has its autopilot.
          if (file) {
            planPhaseRef.current = 'done';
            return;
          }
          setPanel((current) => (current?.kind === 'ask' ? current : { kind: 'suggest' }));
        });
    };
    // The project's folder, which the rules and the safety limits speak of,
    // and the folder the agent works in, where its relative paths start:
    // one of the project's subfolders after a `cd`. Without a project, the
    // agent's own folder is both.
    const folders = (): { cwd: string | null; from: string | null } => {
      const from = placeRef.current?.path ?? null;
      const project = useTabs.getState().projects.find((p) => p.id === tab.projectId);
      return { cwd: project?.path ?? from, from };
    };
    // While the rules are prepared, the user answers each request in the
    // bar, and the rule is added unless they untick it.
    const askWhileLearning = (request: PermissionRequest) => {
      const { cwd, from } = folders();
      const decision = decide(request, [], cwd, from);
      const guarded = decision.guarded === true;
      setPanel({
        kind: 'ask',
        request,
        reason: guarded
          ? decision.reason
          : tr(
              'mientras planeas, tu respuesta se apunta como regla',
              'while you plan, your answer is written down as a rule',
            ),
        proposal: guarded ? null : proposeRule(request, cwd, from),
        learning: true,
      });
      squeak(permissionAsk(request));
    };
    // The plan approved: what it names goes into the rules, and the user
    // says how the autopilot goes on. The plan is read from the agent's file
    // (it shows its name under the plan), or else from the screen.
    harvestRef.current = () => {
      planPhaseRef.current = 'done';
      learningPathRef.current = null;
      const tail = planFileTail(screenRows(term));
      const history = recentRows(term, PLAN_ROWS);
      const { cwd, from } = folders();
      void (async () => {
        const saved = tail ? await autopilotPlan(tail).catch(() => null) : null;
        const plan = saved ?? planText(history);
        const file = await autopilotRules(tab.projectId);
        if (!file)
          throw new Error(
            tr('el archivo de reglas ya no está', 'the rules file is no longer there'),
          );
        const before = parseRules(file.text).rules;
        const known = new Set(before.map((rule) => rule.text));
        let current = file;
        let added = 0;
        for (const rule of rulesFromPlan(plan, cwd, from).allow) {
          if (known.has(rule)) continue;
          current = await autopilotAddRule(tab.projectId, 'allow', rule);
          added++;
        }
        if (disposed) return;
        const total = parseRules(current.text).rules.length;
        setRuleCount(total);
        setPanel({
          kind: 'review',
          path: current.path,
          fromPlan: added,
          fromAnswers: before.length,
          total,
        });
      })().catch((error: unknown) => {
        if (!disposed) {
          setNotice(
            tr(
              `Piloto automático: no se pudieron añadir las reglas del plan (${String(error)}).`,
              `Autopilot: the rules of the plan could not be added (${String(error)}).`,
            ),
          );
        }
      });
    };
    const readRequest = () => {
      settleTimer = 0;
      unreadSince = 0;
      const program = running === null ? null : programOf(running);
      const rows = program === null ? [] : screenRows(term);
      const planning = program === null ? null : detectPlanning(program, rows);
      readPlanning(planning);
      // A permission, its plan or a question: anything the agent waits for.
      const ask = program === null ? null : detectAsk(program, rows, planning);
      const request = ask?.request ?? null;
      // An agent that asks is waiting, not working: the duck looks up at a
      // «?», next to the number.
      const before = agent?.state ?? null;
      readAgent(program, rows, ask !== null);
      if ((agent?.state ?? null) !== before) noteAgent(program);
      // An agent whose screen keeps changing is doing something, whatever
      // its bottom line says: its duck stays awake.
      const shown = agent === null ? null : agentScreen(rows);
      if (shown !== null && agentStirred(lastShown, shown)) stir();
      lastShown = shown;
      // Scrolled up in its own view, to see what it folded: the question
      // is below, out of sight and still waiting. Nothing changed.
      if (ask === null && askRef.current && questionBelow(rows)) return;
      // An agent can draw its question in two goes, and a reading in the
      // middle of a redraw can miss it. A change counts once it reads the
      // same twice: one squeak, and no answer to half a question.
      const { now, verdict } = sight(sighting, ask?.id ?? null);
      sighting = now;
      if (verdict === 'same') return;
      if (verdict === 'again') {
        settleTimer = window.setTimeout(readRequest, CONFIRM_MS);
        return;
      }
      askRef.current = ask;
      requestRef.current = request;
      if (!request) {
        // Answered, here or in the agent: its question goes too.
        setPanel((current) =>
          current?.kind === 'ask' || current?.kind === 'manual'
            ? restingPanel(learningPathRef.current)
            : current,
        );
      }
      if (!ask) {
        useAttention.getState().setWaiting(tab.id, null);
        return;
      }
      // A question the user is looking at does not count: the number is
      // for terminals out of sight.
      void looking().then((seen) => {
        if (!disposed && askRef.current?.id === ask.id) {
          useAttention.getState().setWaiting(tab.id, seen ? null : ask);
        }
      });
      if (!request) squeak(ask);
      else if (useAttention.getState().autopilot[tab.id]) pilotRef.current(request);
      else if (planPhaseRef.current === 'learning' && request.keys) askWhileLearning(request);
      else squeak(ask);
    };
    const settle = () => {
      if (running === null && sighting.shown === null) return;
      const at = performance.now();
      if (unreadSince === 0) unreadSince = at;
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(readRequest, readDelay(unreadSince, at));
    };
    // The user comes back to this terminal: what it shows is read again.
    readNowRef.current = settle;
    const record = (request: PermissionRequest, entry: Omit<AutopilotEntry, 'at' | 'request'>) =>
      useAttention
        .getState()
        .record(tab.id, { at: Date.now(), request: describeRequest(request), ...entry });
    // The autopilot answers what the rules cover; the rest is asked.
    pilotRef.current = (request) => {
      if (!request.keys) {
        setPanel({ kind: 'manual', request });
        squeak(permissionAsk(request));
        return;
      }
      const keys = request.keys;
      autopilotRules(tab.projectId)
        .catch((): RulesFile | null => null)
        .then((file) => {
          // Answered meanwhile, or the autopilot went off.
          if (disposed || requestRef.current?.id !== request.id) return;
          if (!useAttention.getState().autopilot[tab.id]) return;
          if (!file) {
            setPanel({ kind: 'setup' });
            squeak(permissionAsk(request));
            return;
          }
          const parsed = parseRules(file.text);
          setRuleCount(parsed.rules.length);
          const { cwd, from } = folders();
          const decision = decide(request, parsed.rules, cwd, from);
          if (decision.verdict === 'allow') {
            send(keys.accept);
            record(request, { verdict: 'allow', by: 'piloto', reason: decision.reason });
          } else if (decision.verdict === 'deny') {
            send(keys.reject);
            record(request, { verdict: 'deny', by: 'piloto', reason: decision.reason });
            // Back at its prompt, the agent reads why, and goes on another way.
            window.setTimeout(() => {
              if (disposed) return;
              send(rejectionMessage(decision));
              window.setTimeout(() => send('\r'), 150);
            }, REASON_AFTER_MS);
          } else {
            const guarded = decision.guarded === true;
            setPanel({
              kind: 'ask',
              request,
              reason: decision.reason,
              proposal: guarded ? null : proposeRule(request, cwd, from),
            });
            squeak(permissionAsk(request));
          }
        });
    };
    sendRef.current = send;

    const assist = attachPromptAssist(term, {
      send,
      isKey: (event, id) => isAction(event, id, currentBindings()),
      settings: () => useSettings.getState().config?.input ?? null,
      history: () => useHistory.getState().entries,
      record: (command) => void useHistory.getState().record(command),
      guide: () => ({
        shell: tab.shellId,
        programs: usePrograms.getState().byShell[tab.shellId] ?? null,
        installable: installableCommands(useTools.getState().tools),
      }),
      onHint: setHint,
      install: installTool,
      onRun: (command) => {
        running = command;
        agent = null;
        if (tab.id in useAttention.getState().failed)
          useAttention.getState().setFailed(tab.id, null);
        markAgent();
        hole.reset();
        // What the tab is called while nobody named it.
        useActivity.getState().setCommand(tab.id, command);
        commandWork(showsWorking(command) ? Date.now() : null, installsSomething(command));
      },
      // The prompt is back: the command finished, with `status` (see
      // `noteCommandEnd`). The first prompt is also when the shell runs the
      // command the tab was opened with.
      onPrompt: (status) => {
        if (running !== null && commandSince !== null) {
          noteCommandEnd(running, commandSince, status);
        }
        const started = startCommand;
        running = startCommand;
        startCommand = null;
        markAgent();
        hole.reset();
        useActivity.getState().setCommand(tab.id, started);
        promptSeen = true;
        // Back at the prompt: nothing works any more, command or agent. On
        // the first one, the command the tab was opened with goes to work,
        // and the duck with it (an install tab shows the engineer).
        commandSince = started !== null && showsWorking(started) ? Date.now() : null;
        commandInstalls = commandSince !== null && installsSomething(started ?? '');
        agent = null;
        stir();
        showDuck();
        // The agent is gone: nothing of it waits any more, and its plan
        // offers nothing.
        settle();
        planPhaseRef.current = 'idle';
        planningRef.current = null;
        learningPathRef.current = null;
        setPanel((current) => (current && PLAN_PANELS.has(current.kind) ? null : current));
        // A tip about the agent goes with the agent.
        if (tipShown) {
          tipShown = null;
          window.clearTimeout(tipTimer);
          setHint(null);
        }
        refreshPlace();
      },
    });
    // Another program can change the branch while this window is in the
    // background (an editor, a Git client).
    window.addEventListener('focus', refreshPlace);
    // Back to the window: the request of the terminal in use is seen.
    const readOnFocus = () => {
      if (activeRef.current) useAttention.getState().markSeen(tab.id);
      settle();
    };
    window.addEventListener('focus', readOnFocus);
    // Coming back from a minimized window may bring no focus event (see
    // `looking`): a click or a key in the terminal says it is seen.
    const seen = () => {
      const { waiting, done, failed, markSeen } = useAttention.getState();
      if (tab.id in waiting || tab.id in done || tab.id in failed) markSeen(tab.id);
    };
    host.addEventListener('pointerdown', seen);
    // Its «:D» or its «:(» seen, wherever that happened: the duck stops
    // celebrating, or the storm goes.
    const stopCheering = useAttention.subscribe((state, before) => {
      const gone = (seen: Record<number, number>, was: Record<number, number>) =>
        tab.id in was && !(tab.id in seen);
      if (gone(state.done, before.done) || gone(state.failed, before.failed)) showDuck();
    });
    // The internet went or came back: the duck looks for it, or stops.
    const stopLooking = useNetwork.subscribe((state, before) => {
      if (state.offlineSince !== before.offlineSince) showDuck();
    });
    assistRef.current = assist;

    // Files go into a terminal as their paths, written for its shell. That
    // is how programs take them, most AI agents included: a pasted picture
    // path becomes an attached picture.
    const insertFiles = (paths: string[]) => {
      const { text, skipped } = pathsToInput(paths, tab.shellId);
      if (text) term.paste(text);
      if (skipped > 0) {
        setNotice(
          skipped === 1
            ? tr(
                'Se omitió 1 vídeo: los vídeos aún no se pueden pegar.',
                '1 video was left out: videos cannot be pasted yet.',
              )
            : tr(
                `Se omitieron ${skipped} vídeos: los vídeos aún no se pueden pegar.`,
                `${skipped} videos were left out: videos cannot be pasted yet.`,
              ),
        );
      }
    };
    // Text is pasted at once only when it cannot run anything by itself.
    // Several lines into a shell that takes each line end as Enter wait
    // for the user to say yes.
    const pasteText = (text: string) => {
      const plan = planPaste(text, term.modes.bracketedPasteMode);
      if (plan.lines > 1) setPendingPaste(plan);
      else if (plan.text) term.paste(plan.text);
    };
    /** Shows real thumbnails of the pictures among `paths`, for a few seconds. */
    const showPictures = (paths: string[], note: string) => {
      const pictures = paths.filter(isPicture);
      if (pictures.length > 0) setPastes((before) => addPasted(before, pictures, note, Date.now()));
    };
    const paste = () => {
      clipboardPaste()
        .then((pasted) => {
          if (disposed) return;
          if (pasted.text) return pasteText(pasted.text);
          // An AI agent that reads pictures from the clipboard by itself is
          // sent its own paste key: it attaches the picture as an image. A
          // path would not do, it does not read files outside its folders.
          const native = pasted.picture
            ? nativeImagePaste(running, navigator.userAgent.includes('Windows'))
            : null;
          if (native) {
            send(native.keys);
            showPictures(
              pasted.paths,
              tr(`Adjuntada a ${native.agent}`, `Attached to ${native.agent}`),
            );
          } else {
            insertFiles(pasted.paths);
            showPictures(pasted.paths, tr('Pegada como ruta', 'Pasted as a path'));
          }
        })
        // The clipboard could not be read in full: text alone still can be.
        .catch(() => void readText().then((text) => text && !disposed && pasteText(text)));
    };
    // A drop lands on the window, and only the terminal on screen takes it.
    // Paths in the output are links to the file manager; web addresses, to
    // the browser. Neither ever opens a file with its program: output is
    // not trusted, and a file that is a program would run.
    const reveal = (path: string) => {
      if (sessionId === null) return;
      revealPath(sessionId, tab.shellId, path).catch(() =>
        setNotice(
          tr(
            'No se pudo mostrar: ya no existe o no está en este equipo.',
            'It could not be shown: it no longer exists or is not on this computer.',
          ),
        ),
      );
    };
    function openLink(event: MouseEvent, url: string) {
      if (!/^file:/i.test(url)) return followLink(event, url);
      if (follows(event)) reveal(url);
    }
    // The pointer on the path of a picture shows the picture.
    const hoverLink = (event: MouseEvent, path: string) => {
      if (isPicture(path)) setHovered({ path, x: event.clientX, y: event.clientY });
    };
    const leaveLink = () => setHovered(null);
    const pathLinks = attachPathLinks(term, {
      exist: (paths) =>
        sessionId === null ? Promise.resolve([]) : pathsExist(sessionId, tab.shellId, paths),
      follows,
      reveal,
      hover: hoverLink,
      leave: leaveLink,
    });
    // What Claude Code folded is one of its own keys away (see
    // stores/folded). Neither answers anything.
    const claudeRuns = () => running !== null && programOf(running) === 'claude';
    const showFolded = (kind: FoldedLink['kind'] | 'any'): boolean => {
      if (!claudeRuns()) return false;
      // From the keyboard: the rest of the change it asks for, if it asks;
      // else the whole record of what it did.
      const shown = kind === 'any' ? (askRef.current ? 'above' : 'expand') : kind;
      send(FOLDED_KEYS[shown]);
      return true;
    };
    const foldedLinks = attachFoldedLinks(term, {
      active: claudeRuns,
      follows,
      open: showFolded,
      host,
    });
    const actions = registerPaneActions(tab.id, { 'show-folded': () => showFolded('any') });
    // What the agents of the other terminals ask of this one: what it
    // shows, and to type their messages for its agent when it is free.
    const teamPane = registerTeamPane(tab.id, {
      read: (lines) => recentRows(term, lines),
      deliver: (text) => {
        const program = useAttention.getState().agents[tab.id] ?? null;
        // Claude Code's box must be empty: its caret at the start of one row.
        const { cursorX, cursorY } = term.buffer.active;
        const box =
          program === 'claude' ? inputBox(screenRows(term), { x: cursorX, y: cursorY }) : null;
        const boxEmpty =
          program === 'claude'
            ? box !== null && box.top === box.bottom && cursorX === box.left
            : null;
        const ready = {
          agent: program,
          state: agent?.state ?? null,
          typedAgo: Date.now() - typedAt,
          boxEmpty,
        };
        if (sessionId === null || !canDeliver(ready)) return false;
        // As a paste: its lines do not send it before the end. A program
        // that takes no pastes gets one line.
        send(
          term.modes.bracketedPasteMode ? `\x1b[200~${text}\x1b[201~` : text.replace(/\n/g, ' '),
        );
        window.setTimeout(() => {
          if (!disposed) send('\r');
        }, 100);
        // The next one waits as if the user had typed: by then the agent
        // shows it is at work, and the message is not followed by another.
        typedAt = Date.now();
        return true;
      },
    });
    const dropped = onFilesDropped((paths) => {
      if (!activeRef.current) return;
      insertFiles(paths);
      showPictures(paths, tr('Soltada como ruta', 'Dropped as a path'));
    });
    // In the box of Claude Code, the selection is edited as in a chat.
    const agentEdit = attachAgentEdit(term, {
      active: () => useAttention.getState().agents[tab.id] === 'claude',
      send,
    });
    term.attachCustomKeyEventHandler(terminalKeys(term, assist, agentEdit, paste));
    // A program installed a moment ago starts to work in this new terminal,
    // so this is when the list of programs is read again.
    void usePrograms.getState().refresh(tab.shellId);

    // What the next run brings back of this terminal (see stores/session).
    // The screen is left out while an agent runs: it shows its conversation.
    snapshots.set(tab.id, (): Snapshot => ({
      pty: sessionId,
      running: agentRun ? null : running,
      agent: agentRun,
      screen:
        agentRun || !useSettings.getState().config?.session?.restore_screen
          ? null
          : screenLines(
              Array.from({ length: term.buffer.normal.length }, (_, y) => {
                const line = term.buffer.normal.getLine(y);
                return { text: line?.translateToString(true) ?? '', wrapped: !!line?.isWrapped };
              }),
            ),
    }));

    spawnPty({
      shellId: tab.shellId,
      projectId: tab.projectId,
      // A terminal of the last run starts in the folder it was in.
      folder: restore?.folder ?? tab.folder ?? null,
      beside: tab.beside ?? null,
      cols: term.cols,
      rows: term.rows,
      onData: (bytes) => {
        term.write(bytes, settle);
        readAgentOutput(bytes);
        // What the shell or a command shows keeps the duck awake. An agent
        // redraws its screen on its own: its state counts instead.
        if (agent === null) stir();
      },
      // A pane that is already gone killed its own shell (see the cleanup
      // below); that exit must not close the tab a second time.
      onExit: () => {
        if (!disposed) useTabs.getState().close(tab.id);
      },
    })
      .then((id) => {
        // The tab was closed while the shell was starting.
        if (disposed) return void killPty(id);
        sessionId = id;
        sessionRef.current = id;
        useSessions.getState().link(tab.id, id);
        // The folder it starts in, before the shell says anything.
        refreshPlace();
        // The answer to the shell's start-up question goes first, then the
        // command. The shell reads the command when it is ready for input.
        // A command the last run was running is typed again, not run: the
        // user says when, with Enter.
        const command = (opening ? `${opening}\r` : '') + (restore?.running ?? tab.typed ?? '');
        if (earlyInput || command) void writePty(id, earlyInput + command);
        earlyInput = '';
        // Shown: what the last run left is now this terminal's own.
        if (restore) useTabs.getState().clearRestore(tab.id);
        if (agentRun) void tellAgent(id, agentRun).catch(() => {});
        // The window may have been resized in the meantime.
        void resizePty(id, term.cols, term.rows);
      })
      .catch((error: unknown) => {
        term.writeln(
          tr(
            `\x1b[31mNo se pudo iniciar el shell: ${String(error)}\x1b[0m`,
            `\x1b[31mThe shell could not start: ${String(error)}\x1b[0m`,
          ),
        );
      });

    const input = term.onData((data) => {
      // The line is read from the screen before Enter makes the shell move on.
      assist.beforeInput(data);
      send(data);
      // What the user types wakes the duck up and says the terminal is
      // seen; what xterm.js answers on its own (focus, mouse) does not.
      if (typedByUser(data)) {
        typedAt = Date.now();
        stir();
        seen();
      }
      // The pasted pictures went with the command they were pasted into.
      if (data.includes('\r')) setPastes([]);
    });
    // A program the user types into is talking with them, not working on
    // its own (a question, a console). Neither is one that takes the whole
    // screen (an editor, a pager). The duck leaves both alone.
    const typed = term.onKey(({ domEvent }) => {
      if (domEvent.key !== 'Enter') commandWork(null);
    });
    // The title an AI agent gives the terminal says what it works on
    // (Claude Code sums its task up in a few words): the tab takes it while
    // nobody named it. Shells and other programs set titles too (Git Bash,
    // its folder): only an agent's count.
    const titled = term.onTitleChange((title) => {
      const program = running === null ? null : programOf(running);
      if (program === null || !(program in AGENT_NAMES)) return;
      useActivity.getState().setTask(tab.id, cleanTask(title, program));
    });
    const screens = term.buffer.onBufferChange((buffer) => {
      if (buffer.type === 'alternate') commandWork(null);
    });
    const resize = term.onResize(({ cols, rows }) => {
      if (sessionId !== null) void resizePty(sessionId, cols, rows);
    });
    // A hidden pane has no size; fitting it would shrink the grid to nothing.
    const observer = new ResizeObserver(() => {
      if (host.clientWidth > 0 && host.clientHeight > 0) fit.fit();
    });
    observer.observe(host);

    return () => {
      disposed = true;
      // Its text goes with it: the next save leaves it out.
      snapshots.delete(tab.id);
      usePlaces.getState().set(tab.id, null);
      // Before forget: a closed terminal shows no duck again.
      stopCheering();
      stopLooking();
      window.clearTimeout(tipTimer);
      window.clearTimeout(settleTimer);
      window.clearTimeout(doneTimer);
      window.clearTimeout(sleepTimer);
      useAttention.getState().forget(tab.id);
      useActivity.getState().forget(tab.id);
      useTools.getState().forgetNeeds(tab.id);
      observer.disconnect();
      window.removeEventListener('focus', refreshPlace);
      window.removeEventListener('focus', readOnFocus);
      host.removeEventListener('pointerdown', seen);
      void dropped.then((stop) => stop()).catch(() => {});
      pathLinks.dispose();
      foldedLinks.dispose();
      scrollbar.dispose();
      hole.dispose();
      actions();
      teamPane();
      useTeam.getState().forget(tab.id);
      assist.dispose();
      assistRef.current = null;
      sessionRef.current = null;
      input.dispose();
      typed.dispose();
      titled.dispose();
      screens.dispose();
      resize.dispose();
      useSessions.getState().unlink(tab.id);
      if (sessionId !== null) void killPty(sessionId);
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
  }, [tab.id, tab.shellId, tab.projectId, tab.folder, tab.beside, tab.initialCommand, tab.typed]);

  // Apply configuration edits and zoom to the open screen.
  useEffect(() => {
    const term = termRef.current;
    if (!term || !config) return;
    Object.assign(term.options, terminalOptions(config, zoom, seeThroughRef.current));
    fitRef.current?.fit();
    // A newly chosen font may still be loading: glyphs drawn before it
    // arrived are cached with the fallback font and must be drawn again.
    void loadFonts(config.font.family).then(() => {
      if (termRef.current !== term) return;
      term.clearTextureAtlas();
      fitRef.current?.fit();
    });
  }, [config, zoom]);

  // Only a terminal on screen draws with the GPU (WebGL). All terminals
  // share one cache of drawn letters; a hidden one kept a stale copy of it
  // and, back on screen, drew wrong letters. A hidden one also held one of
  // the few WebGL contexts a page may have. So the GPU renderer goes when
  // the pane is hidden, and a fresh one comes when it is shown again.
  const onScreen = frame !== null;
  useEffect(() => {
    const term = termRef.current;
    if (!term || !onScreen) return;
    let webgl: WebglAddon | null = null;
    try {
      webgl = new WebglAddon();
      // The GPU can drop the context (sleep, driver update); xterm.js then
      // falls back to its DOM renderer.
      webgl.onContextLoss(() => {
        webgl?.dispose();
        webgl = null;
      });
      term.loadAddon(webgl);
    } catch {
      // No WebGL2 on this machine: the DOM renderer is already active.
      webgl = null;
    }
    fitRef.current?.fit();
    return () => {
      // Back to the DOM renderer, which draws nothing while hidden.
      webgl?.dispose();
    };
  }, [onScreen, tab.id, tab.shellId, tab.projectId, tab.folder, tab.beside, tab.initialCommand]);

  useEffect(() => {
    activeRef.current = active;
    if (active) {
      termRef.current?.focus();
      // The user comes to this terminal: its number goes at once.
      if (document.hasFocus()) useAttention.getState().markSeen(tab.id);
      readNowRef.current();
    }
  }, [active, tab.id]);

  // The autopilot turned on: its rules are read and shown; a request that
  // already waits gets its answer. Turned off: its questions go.
  useEffect(() => {
    if (!autopilotOn) return;
    let gone = false;
    let timer = 0;
    autopilotRules(tab.projectId)
      .then((file) => {
        if (gone) return;
        if (!file) return setPanel({ kind: 'setup' });
        const parsed = parseRules(file.text);
        setRuleCount(parsed.rules.length);
        setPanel({
          kind: 'loaded',
          path: file.path,
          count: parsed.rules.length,
          errors: parsed.errors,
        });
        if (parsed.errors.length === 0) {
          timer = window.setTimeout(
            () => setPanel((current) => (current?.kind === 'loaded' ? null : current)),
            LOADED_FOR_MS,
          );
        }
        if (requestRef.current) pilotRef.current(requestRef.current);
      })
      .catch((error: unknown) =>
        setNotice(
          tr(
            `Piloto automático: no se pudieron leer las reglas (${String(error)}).`,
            `Autopilot: the rules could not be read (${String(error)}).`,
          ),
        ),
      );
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [autopilotOn, tab.projectId]);

  // The bars above the terminal speak in the letter of the app, like the sidebar.
  const panelFont = config
    ? {
        fontFamily: config.font.family,
        fontSize: panelTextSize(effectiveFontSize(config.font.size, zoom)),
      }
    : undefined;
  // The bar under it is slimmer: smaller letters, the same font.
  const barFont = config
    ? {
        fontFamily: config.font.family,
        fontSize: barTextSize(effectiveFontSize(config.font.size, zoom)),
      }
    : undefined;
  // With the autopilot off, only its log stays to be read, and the rules
  // prepared while planning can be offered.
  const shownPanel =
    autopilotOn ||
    panel?.kind === 'log' ||
    (panel && PLAN_PANELS.has(panel.kind)) ||
    (panel?.kind === 'ask' && panel.learning)
      ? panel
      : null;

  /** Rules just chosen or made: shown, and used for a request that waits. */
  const rulesReady = (file: RulesFile | null) => {
    if (!file) return;
    const parsed = parseRules(file.text);
    setRuleCount(parsed.rules.length);
    setPanel({
      kind: 'loaded',
      path: file.path,
      count: parsed.rules.length,
      errors: parsed.errors,
    });
    if (requestRef.current) pilotRef.current(requestRef.current);
  };
  const failed = (what: string) => (error: unknown) =>
    setNotice(
      tr(
        `Piloto automático: no se pudo ${what} (${String(error)}).`,
        `Autopilot: could not ${what} (${String(error)}).`,
      ),
    );
  /** The answer to the offer of preparing the rules while planning. */
  const suggestion = (choice: 'yes' | 'later' | 'never') => {
    setPanel(null);
    termRef.current?.focus();
    if (choice !== 'yes') {
      planPhaseRef.current = 'declined';
      if (choice === 'never')
        setPlanSuggestion(false).catch(failed(tr('guardar la preferencia', 'save the preference')));
      return;
    }
    autopilotCreate(tab.projectId, 'plan').then(
      (file) => {
        planPhaseRef.current = 'learning';
        learningPathRef.current = file.path;
        setRuleCount(parseRules(file.text).rules.length);
        setPanel({ kind: 'learning', path: file.path });
        // The plan may already wait for approval.
        if (planningRef.current === 'approval') harvestRef.current();
      },
      failed(tr('crear el archivo', 'create the file')),
    );
  };
  /** How the autopilot goes on once the plan is approved. */
  const review = (choice: 'use' | 'choose' | 'none') => {
    setPanel(null);
    termRef.current?.focus();
    if (choice === 'use') useAttention.getState().setAutopilot(tab.id, true);
    if (choice === 'choose') {
      autopilotChoose(tab.projectId).then(
        (file) => {
          if (!file) return;
          useAttention.getState().setAutopilot(tab.id, true);
          rulesReady(file);
        },
        failed(tr('leer el archivo', 'read the file')),
      );
    }
  };
  /** The user's own answer to a request the rules did not cover. */
  const answer = (accept: boolean, rule: string | null) => {
    const request = requestRef.current;
    setPanel(restingPanel(learningPathRef.current));
    termRef.current?.focus();
    if (!request?.keys) return;
    sendRef.current(accept ? request.keys.accept : request.keys.reject);
    useAttention.getState().record(tab.id, {
      at: Date.now(),
      request: describeRequest(request),
      verdict: accept ? 'allow' : 'deny',
      by: 'tú',
      reason: rule
        ? tr(`y se añadió la regla «${rule}»`, `and the rule «${rule}» was added`)
        : tr('respondida a mano', 'answered by hand'),
    });
    if (rule) {
      autopilotAddRule(tab.projectId, accept ? 'allow' : 'deny', rule)
        .then((file) => setRuleCount(parseRules(file.text).rules.length))
        .catch(failed(tr('añadir la regla', 'add the rule')));
    }
  };

  return (
    <div
      role="tabpanel"
      id={`panel-${tab.id}`}
      aria-labelledby={`tab-${tab.id}`}
      className={
        frame
          ? `absolute inset-y-0 flex flex-col ${marked ? 'shadow-[inset_0_2px_0_var(--term-accent)]' : ''}`
          : 'hidden'
      }
      // The margin is on the sides, with half of it on top. The bar under
      // the terminal reaches the bottom edge: no row of the window is lost.
      style={{ padding: `${Math.round(padding / 2)}px ${padding}px 0`, ...frame }}
      // In a split, a click on the other half gives it the keyboard.
      onMouseDownCapture={() => {
        if (!active) useTabs.getState().activate(tab.id);
      }}
    >
      <div ref={hostRef} className="term-host relative min-h-0 w-full flex-1" />
      <PastedPictures
        items={pastes}
        load={loadPicture}
        onRemove={removePastes}
        onRestart={() => setPastes((before) => restartPasted(before, Date.now()))}
        onClosed={() => termRef.current?.focus()}
      />
      {hovered && (
        <HoveredPicture path={hovered.path} x={hovered.x} y={hovered.y} load={loadPicture} />
      )}
      {pendingPaste && (
        <div
          role="alertdialog"
          aria-label={tr('Confirmar el pegado', 'Confirm the paste')}
          style={panelFont}
          className="flex items-center gap-3 bg-fg/10 px-3 py-2 text-sm"
          onKeyDown={(event) => {
            if (event.key === 'Escape') endPaste(false);
          }}
        >
          <p className="min-w-0 flex-1">
            {tr(
              `Vas a pegar ${pendingPaste.lines} líneas. Este shell ejecuta cada línea al pegarla, sin esperar a Enter.`,
              `You are about to paste ${pendingPaste.lines} lines. This shell runs each line as it is pasted, without waiting for Enter.`,
            )}
          </p>
          <button
            type="button"
            // The safe answer has the keyboard: Enter by reflex pastes nothing.
            autoFocus
            onClick={() => endPaste(false)}
            className="shrink-0 rounded border border-fg/30 px-2 py-0.5 outline-none hover:bg-fg/10 focus-visible:ring-2 focus-visible:ring-accent"
          >
            {tr('Cancelar', 'Cancel')}
          </button>
          <button
            type="button"
            onClick={() => endPaste(true)}
            className="shrink-0 rounded border border-fg/30 px-2 py-0.5 outline-none hover:bg-fg/10 focus-visible:ring-2 focus-visible:ring-accent"
          >
            {tr('Pegar y ejecutar', 'Paste and run')}
          </button>
        </div>
      )}
      {shownPanel && (
        <AutopilotPanel
          key={shownPanel.kind === 'ask' ? shownPanel.request.id : shownPanel.kind}
          state={shownPanel}
          on={autopilotOn}
          font={panelFont}
          log={log}
          onChoose={() =>
            void autopilotChoose(tab.projectId).then(
              rulesReady,
              failed(tr('leer el archivo', 'read the file')),
            )
          }
          onCreate={() =>
            void autopilotCreate(tab.projectId).then(
              rulesReady,
              failed(tr('crear el archivo', 'create the file')),
            )
          }
          onOpenRules={() =>
            void autopilotOpen(tab.projectId).catch(
              failed(tr('abrir las reglas', 'open the rules')),
            )
          }
          onAnswer={answer}
          onSuggestion={suggestion}
          onReview={review}
          onClose={() => {
            // Without rules there is no autopilot.
            if (shownPanel.kind === 'setup') useAttention.getState().setAutopilot(tab.id, false);
            if (shownPanel.kind === 'suggest') planPhaseRef.current = 'declined';
            setPanel(null);
            termRef.current?.focus();
          }}
        />
      )}
      <StatusBar
        font={barFont}
        autopilot={{
          on: autopilotOn,
          rules: ruleCount,
          onToggle: () => useAttention.getState().toggleAutopilot(tab.id),
          onShowLog: () =>
            setPanel((current) => (current?.kind === 'log' ? null : { kind: 'log' })),
        }}
        help={
          config && (
            <HintBar
              // The swimming duck stays when hints are turned off.
              hint={config.input.hints ? hint : null}
              working={duck?.kind === 'working' && duck.by !== 'agent' ? duck.since : null}
              installing={duck?.kind === 'working' && duck.by === 'install'}
              look={config.theme}
              visible={frame !== null}
              // The fourth numbered colour is yellow.
              warningColor={config.theme.ansi[3] ?? config.theme.foreground}
              onFix={() => assistRef.current?.applyFix()}
            />
          )
        }
        place={place}
        notice={notice}
        remoteAvailable={remoteAvailable}
        hosts={hosts}
        onConnect={onConnect}
        onCancel={() => termRef.current?.focus()}
        onOpenFolder={() => {
          const id = sessionRef.current;
          if (id === null) return;
          // Rust answers in English; the reason shown is the one that
          // happens in practice.
          openFolder(id).catch(() =>
            setNotice(
              tr(
                'No se pudo abrir la carpeta: ya no existe.',
                'The folder could not be opened: it no longer exists.',
              ),
            ),
          );
        }}
      />
    </div>
  );
}
