/**
 * From an agent's plan to the rules of the autopilot.
 *
 * While Claude Code plans (its plan mode), the terminal offers to prepare
 * the rules file of the project; when the plan is shown for approval, the
 * files and the build or test commands it names become rules, and the user
 * says how the autopilot goes on. Read from the screen, like a request for
 * permission (see `stores/permissions`): exact, nothing guessed.
 *
 * Pure functions: the terminal pane reads the screen and writes the file.
 */
import { insideProject } from './autopilot';

/** What an agent's screen says about planning. */
export type PlanningState = 'planning' | 'approval';

/** The agent whose planning the terminal reads. */
export const PLANNING_AGENT = 'Claude Code';

/** How many rows at the bottom of the screen the footer or the question can be in. */
const ROWS_READ = 40;

/** The question of the plan, waiting for the user. */
const APPROVAL_QUESTION = /would you like to proceed\?/i;
/**
 * Its answers: whatever their order and number, they speak of how the edits
 * are approved, or of going on planning. They change between versions.
 */
const APPROVAL_ANSWER =
  /yes,.*(auto-accept|auto mode|manually approve)|no,\s*keep planning|tell claude what to change/i;
/** The footer of Claude Code while it plans. */
const PLAN_MODE = /plan mode on/i;

/** Whether the agent plans, waits for its plan to be approved, or neither. */
export function detectPlanning(program: string, rows: string[]): PlanningState | null {
  if (program !== 'claude') return null;
  const bottom = rows.slice(-ROWS_READ);
  const asks = bottom.some((row) => APPROVAL_QUESTION.test(row));
  if (asks && bottom.some((row) => APPROVAL_ANSWER.test(row))) return 'approval';
  return bottom.some((row) => PLAN_MODE.test(row)) ? 'planning' : null;
}

/** Where the plan starts on screen: Claude Code's heading for it. */
const PLAN_HEADING = /here is claude's plan|ready to code\?/i;

/**
 * The plan among `rows` (the screen and its history, oldest first): from
 * its heading to the question that asks to approve it. Without a heading,
 * everything before the question.
 */
export function planText(rows: string[]): string {
  let end = rows.length;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (APPROVAL_QUESTION.test(rows[i]!)) {
      end = i;
      break;
    }
  }
  let start = 0;
  for (let i = end - 1; i >= 0; i--) {
    if (PLAN_HEADING.test(rows[i]!)) {
      start = i + 1;
      break;
    }
  }
  return rows.slice(start, end).join('\n');
}

/** The line under the plan that names its file, to edit it in an editor. */
const PLAN_FILE_LINE = /ctrl\+g to edit|edit in /i;
/** The end of that file's name: a long one is cut at the front with "…". */
const PLAN_FILE = /([A-Za-z0-9._-]+\.md)(?=\s|$)/;

/**
 * The end of the name of the plan's file, as the agent shows it under the
 * plan waiting for approval. `null` when it does not show it.
 */
export function planFileTail(rows: string[]): string | null {
  for (let i = rows.length - 1; i >= Math.max(0, rows.length - ROWS_READ); i--) {
    if (!PLAN_FILE_LINE.test(rows[i]!)) continue;
    return PLAN_FILE.exec(rows[i]!)?.[1] ?? null;
  }
  return null;
}

/** Files a plan names: code, documents and settings, by their extension. */
const FILE =
  /(?:^|[\s`'"([,])((?:\.{0,2}\/|[A-Za-z]:[\\/])?[\w@.-]+(?:[\\/][\w@.-]+)*\.(?:tsx?|jsx?|mjs|cjs|json|md|mdx|css|scss|less|html?|vue|svelte|rs|toml|ya?ml|py|go|java|kt|rb|php|cs|cpp|cc|c|h|hpp|sh|ps1|sql|txt|xml|gradle|swift|dart|lua))(?=$|[\s`'"),:;.\]])/g;

/** Commands a plan names between backticks. */
const COMMAND = /`([^`\n]{2,120})`/g;

/** Programs that build, test or check a project: safe to let run while the agent works. */
const BUILDERS = new Set([
  'npm',
  'pnpm',
  'yarn',
  'bun',
  'cargo',
  'go',
  'pytest',
  'make',
  'tsc',
  'vitest',
  'jest',
  'eslint',
  'prettier',
  'dotnet',
  'gradle',
  'mvn',
  'git',
]);
/** What git may do on its own: look and record, never send, rewrite or throw away. */
const GIT_SAFE = new Set(['status', 'diff', 'log', 'show', 'add', 'commit', 'branch', 'switch']);
/** npm and the like: only the scripts of the project and installing what it declares. */
const PACKAGE_SAFE = new Set(['test', 'run', 'install', 'ci', 'build', 'lint', 'exec', 't']);

/** Whether `command` builds, tests or checks, and nothing more. */
function safeCommand(command: string): boolean {
  if (/[|;&<>$]/.test(command)) return false;
  const [program, sub] = command.trim().split(/\s+/);
  if (!program || !BUILDERS.has(program)) return false;
  if (program === 'git') return sub !== undefined && GIT_SAFE.has(sub);
  if (['npm', 'pnpm', 'yarn', 'bun'].includes(program))
    return sub !== undefined && PACKAGE_SAFE.has(sub);
  return true;
}

export interface PlanRules {
  /** Rules for "Permitir", as lines of the file without the dash. */
  allow: string[];
}

/**
 * The rules a plan suggests: each file inside the project it names may be
 * edited or created (a plan does not say which), and each build or test
 * command it names may run. Files outside the project, secrets, and
 * commands that do more are left to the user.
 */
export function rulesFromPlan(
  text: string,
  cwd: string | null,
  from: string | null = cwd,
): PlanRules {
  const allow: string[] = [];
  const add = (rule: string) => {
    if (!allow.includes(rule)) allow.push(rule);
  };
  // Files named inside a command are the command's business, not files to edit.
  const prose = text.replace(COMMAND, (span: string, inside: string) =>
    /\s/.test(inside.trim()) ? ' ' : span,
  );
  for (const match of prose.matchAll(FILE)) {
    const path = insideProject(match[1]!.replace(/\\/g, '/'), cwd, from);
    if (!path || path.split('/').some((part) => part.startsWith('.env'))) continue;
    const file = path.replace(/^\.\//, '');
    add(`editar: ${file}`);
    add(`crear: ${file}`);
  }
  for (const match of text.matchAll(COMMAND)) {
    const command = match[1]!.trim();
    if (safeCommand(command)) add(`comando: ${command}`);
  }
  return { allow };
}
