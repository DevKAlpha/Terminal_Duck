/**
 * What the agents and the terminals do, one step after another, newest
 * first: the pages agents browse, the task each one says it works on and
 * the commands of every terminal. The browser tab of the side panel lists it.
 *
 * What an agent runs inside itself is not here: only the agent knows.
 */
import { create } from 'zustand';
import type { BrowserTab, SkynnetStep } from '../ipc';
import { agentColour } from './agentTint';
import { doingText } from './skynnet';
import type { Activity } from './tabNames';

/** Steps kept, for every terminal together. */
export const STEPS_KEPT = 80;
/** A command can be a whole script: the list shows how it starts. */
const TEXT_MAX = 160;

export interface Step {
  /** Two steps never share it. */
  key: string;
  /** When, in milliseconds. */
  at: number;
  /** The agent, or the terminal. */
  who: string;
  colour: string | null;
  kind: 'browser' | 'task' | 'command';
  text: string;
}

/** `steps` with `more` in their place, newest first; one known already is not repeated. */
export function withSteps(steps: Step[], more: Step[]): Step[] {
  const known = new Set(steps.map((step) => step.key));
  const news = more.filter((step) => step.text && !known.has(step.key));
  if (news.length === 0) return steps;
  return [...news.reverse(), ...steps].sort((a, b) => b.at - a.at).slice(0, STEPS_KEPT);
}

/** The steps of the agents that browse in the background. */
export function backgroundSteps(steps: SkynnetStep[]): Step[] {
  return steps.map(({ number, at, agent, doing }) => ({
    // The numbers start again with that program: the moment tells them apart.
    key: `background ${at} ${number}`,
    at,
    who: agent.name,
    colour: agent.colour,
    kind: 'browser',
    text: doingText(doing),
  }));
}

/** What agents began to do in the browser of the panel, from one moment to the next. */
export function panelSteps(before: BrowserTab[], after: BrowserTab[], at: number): Step[] {
  return after.flatMap(({ id, agent }) => {
    const was = before.find((tab) => tab.id === id)?.agent;
    if (!agent?.doing || (was?.doing === agent.doing && was.name === agent.name)) return [];
    const { name: who, colour, doing: text } = agent;
    return [{ key: `panel ${at} ${id}`, at, who, colour, kind: 'browser', text } as const];
  });
}

/** What the terminals began to do, from one moment to the next. */
export function terminalSteps(
  before: Record<number, Activity>,
  after: Record<number, Activity>,
  terminals: { id: number; title: string }[],
  agents: Record<number, string>,
  at: number,
): Step[] {
  return Object.entries(after).flatMap(([id, now]) => {
    const was = before[Number(id)];
    const terminal = terminals.find((each) => each.id === Number(id));
    if (was === now || !terminal) return [];
    const step = (kind: 'task' | 'command', text: string): Step => ({
      key: `${kind} ${at} ${id}`,
      at,
      who: terminal.title,
      colour: agentColour(agents[terminal.id]),
      kind,
      text: text.trim().replace(/\s+/g, ' ').slice(0, TEXT_MAX),
    });
    const steps: Step[] = [];
    if (now.command && now.command !== was?.command) steps.push(step('command', now.command));
    if (now.task && now.task !== was?.task) steps.push(step('task', now.task));
    return steps;
  });
}

interface StepsState {
  steps: Step[];
  add: (steps: Step[]) => void;
}

export const useSteps = create<StepsState>()((set) => ({
  steps: [],
  add: (more) =>
    set((state) => {
      const steps = withSteps(state.steps, more);
      return steps === state.steps ? state : { steps };
    }),
}));
