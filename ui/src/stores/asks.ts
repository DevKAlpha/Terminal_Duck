/**
 * What an AI agent asks the user, read from the bottom of its screen.
 *
 * An agent stops until the user answers in three ways: a request for
 * permission (`stores/permissions`), its plan waiting for approval
 * (`stores/planning`), or a question with answers to pick. Each one is the
 * same for the user: the agent waits for them. So each one squeaks, counts
 * and tells the system, not only the requests for permission: an agent
 * that asks through a question would wait in silence for as long as the
 * user did not look. Pure functions: the terminal pane reads and acts.
 */
import {
  AGENT_NAMES,
  describeRequest,
  detectPermission,
  type PermissionRequest,
} from './permissions';
import type { PlanningState } from './planning';
import { tr } from '../i18n';

export type AskKind = 'permiso' | 'plan' | 'pregunta';

export interface AgentAsk {
  /** The same question keeps its id while the agent draws it again. */
  id: string;
  /** The agent's name for people. */
  agent: string;
  kind: AskKind;
  /** What it asks, in a few words: the body of the notification of the system. */
  text: string;
  /** The request, when it asks for permission: the autopilot answers those. */
  request: PermissionRequest | null;
}

/** A request for permission, as something the agent asks. */
export function permissionAsk(request: PermissionRequest): AgentAsk {
  return {
    id: `permiso|${request.id}`,
    agent: request.agent,
    kind: 'permiso',
    text: describeRequest(request),
    request,
  };
}

/** How many of the last written rows hold the footer of a question. */
const FOOTER_ROWS = 4;
/** How many of the last written rows its answers can be in. */
const ANSWER_ROWS = 24;
/**
 * The footer of a question of Claude Code with answers to pick: the key
 * that gives up («esc to cancel», «Esc to exit» at the start). At work it
 * says «esc to interrupt». Its own menus, opened by the user, save instead
 * («/model»: «enter to save · esc to cancel»).
 */
const GIVE_UP = /\besc to (cancel|exit)\b/i;
const OWN_MENU = /\benter to save\b/i;
/** The answer picked now, with its number: «❯ 1. Blue». */
const PICKED = /^\s*[❯›>]\s*\d+\.\s+\S/;
/** The first answer, picked or not. */
const FIRST = /^\s*(?:[❯›>]\s*)?1\.\s+\S/;
/** A line across, or the edge of a box. */
const RULE = /^[\s─━═╌▔▁│┃]*$/;

/**
 * The question of Claude Code with answers to pick, in its words, or
 * `null` when it shows none. Its words are the row with a «?» above the
 * answers, or else the first row with text above them.
 */
function claudeQuestion(rows: string[]): string | null {
  const written = rows.filter((row) => row.trim() !== '');
  const footer = written.slice(-FOOTER_ROWS);
  if (!footer.some((row) => GIVE_UP.test(row)) || footer.some((row) => OWN_MENU.test(row))) {
    return null;
  }
  const near = written.slice(-ANSWER_ROWS);
  if (!near.some((row) => PICKED.test(row))) return null;
  const first = near.findIndex((row) => FIRST.test(row));
  if (first < 0) return null;
  const above = near.slice(Math.max(0, first - 6), first).map((row) => row.trim());
  const asked = [...above].reverse().find((row) => row.endsWith('?'));
  const text = asked ?? [...above].reverse().find((row) => !RULE.test(row));
  return text
    ? text.slice(0, 240)
    : tr('Espera que elijas una respuesta', 'It waits for you to choose an answer');
}

/**
 * What the AI agent `program` asks at the bottom of its screen (`rows`,
 * top to bottom), or `null` when it asks nothing. `planning` is what
 * `detectPlanning` read on the same screen.
 */
export function detectAsk(
  program: string,
  rows: string[],
  planning: PlanningState | null,
): AgentAsk | null {
  const agent = AGENT_NAMES[program];
  if (!agent) return null;
  const request = detectPermission(program, rows);
  if (request) return permissionAsk(request);
  if (planning === 'approval') {
    return {
      id: `${program}|plan`,
      agent,
      kind: 'plan',
      text: tr('Su plan espera que lo apruebes', 'Its plan waits for your approval'),
      request: null,
    };
  }
  const question = program === 'claude' ? claudeQuestion(rows) : null;
  if (question === null) return null;
  return {
    id: `${program}|pregunta|${question}`,
    agent,
    kind: 'pregunta',
    text: question,
    request: null,
  };
}

/** The title of the notification of the system: who waits, and for what. */
export function askTitle(ask: AgentAsk): string {
  if (ask.kind === 'permiso')
    return tr(`${ask.agent} espera tu permiso`, `${ask.agent} waits for your permission`);
  if (ask.kind === 'plan')
    return tr(
      `${ask.agent} espera que apruebes su plan`,
      `${ask.agent} waits for you to approve its plan`,
    );
  return tr(`${ask.agent} te pregunta algo`, `${ask.agent} asks you something`);
}
