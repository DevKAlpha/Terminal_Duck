/**
 * DuckBord, the user's Kanban boards, in the terminal: whether the agents
 * have them, and how to start one on a card.
 *
 * The board of each project is kept with the project (see `tabs.ts`), where
 * the `duckbord` program reads it too.
 */
import { create } from 'zustand';
import { tr } from '../i18n';
import { duckbordView, type AgentStatus, type CardLink } from '../ipc';
import { programOf } from './working';
import type { Tab } from './tabs';

/** Where the switch of DuckBord for the agents is remembered (see `defaultsToTurnOn`). */
export const AGENTS_KEY = 'terminal:duckbord-agents';
const UNLINKED_KEY = 'terminal:duckbord-unlinked';
const LOOK_KEY = 'terminal:duckbord-look';
const USED_KEY = 'terminal:duckbord-used';
const LAST_KEY = 'terminal:duckbord-last-board';

function readAgents(): boolean {
  try {
    return localStorage.getItem(AGENTS_KEY) === '1';
  } catch {
    // Storage can be blocked, or missing outside a browser.
    return false;
  }
}

/** DuckBord itself in the panel, or only the cards of the board, in a list. */
export type BoardLook = 'page' | 'list';

function readLook(): BoardLook {
  try {
    return localStorage.getItem(LOOK_KEY) === 'list' ? 'list' : 'page';
  } catch {
    return 'page';
  }
}

/** The projects whose board the user took away: none is linked to them by itself. */
function readUnlinked(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(UNLINKED_KEY) ?? '[]');
    return Array.isArray(kept) ? kept.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export const isUnlinked = (projectId: string) => readUnlinked().includes(projectId);

export function setUnlinked(projectId: string, on: boolean) {
  const others = readUnlinked().filter((id) => id !== projectId);
  try {
    localStorage.setItem(UNLINKED_KEY, JSON.stringify(on ? [...others, projectId] : others));
  } catch {
    // Asked again another day.
  }
}

/** Remembers `value` under `key`, or forgets it with `null`. */
function remember(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Remembered for this run only.
  }
}

/** The board of the app the user looked at last outside projects, to go back to it. */
export function lastBoard(): string | null {
  try {
    const id = localStorage.getItem(LAST_KEY);
    return id !== null && ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

export const keepLastBoard = (id: string | null) => remember(LAST_KEY, id);

/** DuckBord gave its boards here: from now on it is ready as the app starts. */
export const keepUsed = () => remember(USED_KEY, '1');

/**
 * Starts DuckBord with the app, without a window, so its boards are there when
 * the panel shows them. Only for who already used them here: for anyone else
 * it would be a program they did not ask for, with a question of its own.
 */
export async function connectAtStart(): Promise<void> {
  try {
    if (localStorage.getItem(USED_KEY) !== '1') return;
  } catch {
    return;
  }
  await duckbordView(null, false, true, null).catch((error: unknown) => {
    // Taken away since, or the user said no: it is not tried at every start.
    if (/is not installed|does not let AI agents/.test(String(error))) remember(USED_KEY, null);
  });
}

/** Whether `project` is the one linked to the board of a card. */
export const isLinkedTo = (
  project: { duckbord?: { board: string; web?: boolean } },
  board: string,
  web: boolean,
) => project.duckbord?.board === board && (project.duckbord.web ?? false) === web;

interface DuckbordState {
  /** The installed agents have the boards among their tools. */
  agents: boolean;
  look: BoardLook;
  /** What to tell the user about the last card DuckBord sent here. */
  notice: string | null;
  setLook: (look: BoardLook) => void;
  setAgents: (on: boolean) => void;
  setNotice: (notice: string | null) => void;
}

export const useDuckbord = create<DuckbordState>()((set) => ({
  agents: readAgents(),
  look: readLook(),
  notice: null,
  setLook: (look) => {
    try {
      localStorage.setItem(LOOK_KEY, look);
    } catch {
      // Remembered for this run only.
    }
    set({ look });
  },
  setAgents: (agents) => {
    try {
      localStorage.setItem(AGENTS_KEY, agents ? '1' : '0');
    } catch {
      // Remembered for this run only.
    }
    set({ agents });
  },
  setNotice: (notice) => set({ notice }),
}));

/** How each agent takes the first message of a conversation that goes on. */
const WITH_TASK: Record<string, (task: string) => string> = {
  claude: (task) => `claude ${task}`,
  codex: (task) => `codex ${task}`,
  gemini: (task) => `gemini -i ${task}`,
  opencode: (task) => `opencode --prompt ${task}`,
  copilot: (task) => `copilot -i ${task}`,
};

/** What DuckBord calls a card or a board: nothing a shell could read as an order. */
const ID = /^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/;

/**
 * The command that starts `program` on a card. Only the card's number (or
 * its id) goes in it, never its title: a title is written by anyone in the
 * team, and this text goes to a shell. The agent reads the rest by itself.
 */
export function taskCommand(program: string, card: string): string | null {
  const build = WITH_TASK[program];
  if (!build || !ID.test(card)) return null;
  const name = /^\d+$/.test(card) ? `#${card}` : card;
  return build(
    tr(
      `"Trabaja en la tarjeta ${name} del tablero de este proyecto en DuckBord"`,
      `"Work on card ${name} of the board of this project in DuckBord"`,
    ),
  );
}

/**
 * The agent a project works with: the one its terminals run, the last one
 * first; else the first one installed.
 */
export function agentOfProject(
  tabs: Pick<Tab, 'projectId' | 'initialCommand'>[],
  agents: AgentStatus[],
  projectId: string,
): AgentStatus | null {
  const usable = agents.filter((agent) => agent.installed && programOf(agent.command) in WITH_TASK);
  const own = tabs
    .filter((tab) => tab.projectId === projectId && tab.initialCommand)
    .map((tab) => programOf(tab.initialCommand!))
    .reverse();
  for (const program of own) {
    const found = usable.find((agent) => programOf(agent.command) === program);
    if (found) return found;
  }
  return usable[0] ?? null;
}

/** Whether a link names a board and a card, and nothing else. */
export const isCardLink = (link: CardLink) => ID.test(link.board) && ID.test(link.card);

/** Whether the answer is that there is no such board. */
export const isGone = (error: string) => /^No board called/.test(error);

/** Why DuckBord could not be used, for the user: the original is for agents. */
export function duckbordProblem(error: string): string {
  if (/does not know about AI agents/.test(error))
    return tr(
      'Este DuckBord es anterior a los agentes. Actualízalo y vuelve a intentarlo.',
      'This DuckBord is older than agents. Update it and try again.',
    );
  if (/does not understand its MCP server/.test(error))
    return tr(
      'Este DuckBord es anterior a esta función. Actualízalo para ver el tablero entero aquí.',
      'This DuckBord is older than this feature. Update it to see the whole board here.',
    );
  if (/is not installed/.test(error))
    return tr(
      'DuckBord no está instalado en este equipo.',
      'DuckBord is not installed on this computer.',
    );
  if (/does not let AI agents use DuckBord/.test(error))
    return tr(
      'En DuckBord dijiste que no. Se cambia en su menú Archivo (pulsa Alt para verlo).',
      'You said no in DuckBord. It changes in its File menu (press Alt to see it).',
    );
  if (/is asking the person, in a dialog/.test(error))
    return tr(
      'DuckBord te pregunta si lo permites, en una ventana suya.',
      'DuckBord asks you whether you allow it, in a window of its own.',
    );
  if (/takes too long to open/.test(error))
    return tr(
      'DuckBord tarda más de lo normal en abrirse. Prueba otra vez en unos segundos.',
      'DuckBord takes longer than usual to open. Try again in a few seconds.',
    );
  if (/cannot use DuckBord on the web yet/.test(error))
    return tr(
      'Falta permitir los tableros de la web.',
      'The boards of the web are not allowed yet.',
    );
  if (/not open in the browser that was paired/.test(error))
    return tr(
      'DuckBord no está abierto en el navegador que enlazaste.',
      'DuckBord is not open in the browser you paired.',
    );
  if (/trial page of DuckBord is not running/.test(error))
    return tr(
      'La web de prueba no está en marcha. Ejecuta «npm run dev» en la carpeta de DuckBord.',
      'The trial page is not running. Run «npm run dev» in the folder of DuckBord.',
    );
  if (isGone(error))
    return tr(
      'El tablero enlazado ya no está. Elige otro.',
      'The linked board is gone. Pick another.',
    );
  return tr(
    `DuckBord no respondió como se esperaba: ${error}`,
    `DuckBord did not answer as expected: ${error}`,
  );
}
