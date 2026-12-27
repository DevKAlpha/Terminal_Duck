import { tr } from '../i18n';
/**
 * Requests for permission of AI agents, read from the screen.
 *
 * Agents ask in their own screen: Claude Code draws a box with what it
 * wants to do, "Do you want to proceed?" and numbered answers. None of them
 * sends a signal a terminal could catch (no bell, no notification), so the
 * bottom of the screen is read while an agent runs. Pure functions: the
 * terminal pane passes the lines and acts on the answer.
 *
 * Claude Code is known in full (seen live, version 2.1.345): what it asks
 * and which keys answer it. Its answers are chosen by their number: "1" is
 * "Yes", and "No" is the last one. Other agents are recognised by the words
 * of their question, to tell the user; the terminal does not answer them.
 */

/** What an agent wants to do, in the words of the autopilot's rules. */
export type PermissionAction =
  | 'editar'
  | 'crear'
  | 'borrar'
  | 'leer'
  | 'comando'
  | 'web'
  /** A tool of DuckBord: `target` is its name, `cards_edit`. */
  | 'duckbord'
  | 'otro';

export interface PermissionRequest {
  /** The program, as `programOf` names it (`claude`, `codex`...). */
  program: string;
  /** Its name for people. */
  agent: string;
  action: PermissionAction;
  /** The command, the file or the address; what the agent showed otherwise. */
  target: string;
  /** The agent's question, as it wrote it. */
  question: string;
  /**
   * Keys that answer it: once yes, and no. `null` when this agent's screen
   * is not known well enough to answer for the user.
   */
  keys: { accept: string; reject: string } | null;
  /** The same request keeps its id while the agent draws it again. */
  id: string;
}

/** AI agents whose requests are looked for, by program name. */
export const AGENT_NAMES: Record<string, string> = {
  claude: 'Claude Code',
  codex: 'Codex',
  gemini: 'Gemini CLI',
  opencode: 'OpenCode',
  copilot: 'GitHub Copilot CLI',
};

/** How many rows at the bottom of the screen a question can be in. */
export const ROWS_READ = 40;

const QUESTION = /^\s*Do you want to ([^?]{1,240})\?\s*$/;
const OPTION = /^\s*(?:[❯>›]\s*)?(\d)\.\s+(.+?)\s*$/;
const RULE_LINE = /^\s*─{8,}/;
const DASHED = /^\s*╌{8,}/;
const BOXED = /^\s*│ ?(.*)$/;

/**
 * The command Claude Code shows between two dashed lines. A long one comes
 * cut into rows that start with "│" and is joined back as it was; a short
 * one is a plain row.
 */
function boxed(rows: string[]): string {
  const first = rows.findIndex((row) => DASHED.test(row));
  let last = -1;
  for (let i = rows.length - 1; i > first && last < 0; i--) if (DASHED.test(rows[i]!)) last = i;
  if (first < 0 || last <= first) return '';
  const inside = rows.slice(first + 1, last);
  if (inside.some((row) => BOXED.test(row))) {
    return inside
      .map((row) => BOXED.exec(row)?.[1] ?? '')
      .join('')
      .trim();
  }
  return inside
    .map((row) => row.trim())
    .filter(Boolean)
    .join(' ');
}

/** The first row with text, leaving out the dashed lines of the box. */
function firstText(rows: string[]): string {
  return rows.find((row) => row.trim() && !DASHED.test(row))?.trim() ?? '';
}

/**
 * The tool of DuckBord Claude Code asks to use (seen live, version 2.1.357),
 * or `null`. The box says it twice: over what the agent wrote, and in its
 * last line, under it. The last line counts, because nothing an agent or a
 * board says is drawn after it; and both must say the same.
 */
function duckbordTool(title: string, body: string[]): string | null {
  if (title !== 'Tool use') return null;
  const lines = body.map((row) => row.trim()).filter(Boolean);
  const last = /^│ This tool: duckbord — ([A-Z][A-Za-z ]{2,40})$/.exec(lines.at(-1) ?? '')?.[1];
  if (!last || lines[0] !== `duckbord — ${last} Tool: (MCP)`) return null;
  return last.toLowerCase().replaceAll(' ', '_');
}

function claudeCode(rows: string[]): PermissionRequest | null {
  let at = -1;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (QUESTION.test(rows[i]!)) {
      at = i;
      break;
    }
  }
  if (at < 0) return null;
  const options: { number: string; text: string }[] = [];
  for (let i = at + 1; i < rows.length && i <= at + 12; i++) {
    const option = OPTION.exec(rows[i]!);
    if (option) options.push({ number: option[1]!, text: option[2]! });
  }
  // Without its numbered answers, it is a sentence in the conversation.
  if (options[0]?.number !== '1' || !/^Yes\b/.test(options[0].text)) return null;
  const no = options.find((option) => /^No\b/.test(option.text));

  // The box starts under a long line, with its title first.
  let top = -1;
  for (let i = at - 1; i >= Math.max(0, at - ROWS_READ); i--) {
    if (RULE_LINE.test(rows[i]!)) {
      top = i;
      break;
    }
  }
  const title = top >= 0 ? (rows[top + 1]?.trim() ?? '') : '';
  const body = top >= 0 ? rows.slice(top + 2, at) : [];
  const question = rows[at]!.trim();
  let action: PermissionAction = 'otro';
  let target = title;
  if (/^(Bash|PowerShell) command$/i.test(title)) {
    action = 'comando';
    target = boxed(body) || firstText(body);
  } else if (/^(Edit|Overwrite) file$/i.test(title)) {
    action = 'editar';
    target = firstText(body);
  } else if (/^(Create|Write) file$/i.test(title)) {
    action = 'crear';
    target = firstText(body);
  } else if (/^Read file$/i.test(title)) {
    action = 'leer';
    target = firstText(body);
  } else if (/^Fetch$/i.test(title) || /fetch/i.test(question)) {
    action = 'web';
    target = /https?:\/\/\S+/.exec(body.join(' '))?.[0] ?? title;
  } else {
    const tool = duckbordTool(title, body);
    if (tool) {
      action = 'duckbord';
      target = tool;
    }
  }
  return {
    program: 'claude',
    agent: AGENT_NAMES.claude!,
    action,
    target,
    question,
    keys: no ? { accept: '1', reject: no.number } : null,
    id: `claude|${action}|${target}|${question}`,
  };
}

/** Words other agents ask with, next to answers that show it is a question. */
const OTHER_QUESTION =
  /Permission required|Allow (execution|this|command)\b|Would you like to (run|make|apply|allow)|Do you want to (proceed|allow|run|apply)|Apply this change\?/i;
const OTHER_ANSWERS = /\b1\.\s*Yes\b|Allow once|Yes, allow|\(y\)|\[y\/n\]|\bApprove\b/i;

function otherAgent(program: string, rows: string[]): PermissionRequest | null {
  let at = -1;
  for (let i = rows.length - 1; i >= 0 && at < 0; i--) if (OTHER_QUESTION.test(rows[i]!)) at = i;
  if (at < 0) return null;
  if (!rows.slice(at, at + 12).some((row) => OTHER_ANSWERS.test(row))) return null;
  const question = rows[at]!.trim();
  const target = firstText(rows.slice(at + 1)) || question;
  return {
    program,
    agent: AGENT_NAMES[program] ?? program,
    action: 'otro',
    target,
    question,
    keys: null,
    id: `${program}|${question}|${target}`,
  };
}

/**
 * The request for permission that the agent `program` shows at the bottom
 * of the screen (`rows`, top to bottom), or `null` when it asks nothing.
 */
export function detectPermission(program: string, rows: string[]): PermissionRequest | null {
  if (!(program in AGENT_NAMES)) return null;
  const bottom = rows.slice(-ROWS_READ);
  return program === 'claude' ? claudeCode(bottom) : otherAgent(program, bottom);
}

/** The word of an action in the language of the window (`comando` is `command`). */
const actionWord = (action: Exclude<PermissionAction, 'otro'>): string =>
  tr(action, ENGLISH_ACTION[action]);

const ENGLISH_ACTION: Record<Exclude<PermissionAction, 'otro'>, string> = {
  editar: 'edit',
  crear: 'create',
  borrar: 'delete',
  leer: 'read',
  comando: 'command',
  web: 'web',
  duckbord: 'duckbord',
};

/** The request in a few words, for the user: «editar styles/site.css». */
export function describeRequest(request: PermissionRequest): string {
  if (request.action === 'otro') return request.target || request.question;
  const target = request.target.length > 120 ? `${request.target.slice(0, 117)}…` : request.target;
  return `${actionWord(request.action)} ${target}`;
}
