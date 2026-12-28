import { describe, expect, it } from 'vitest';
import type { BrowserTab, SkynnetStep } from '../ipc';
import {
  backgroundSteps,
  panelSteps,
  STEPS_KEPT,
  terminalSteps,
  withSteps,
  type Step,
} from './steps';

const step = (at: number, more: Partial<Step> = {}): Step => ({
  key: `k${at}`,
  at,
  who: 'Codex',
  colour: null,
  kind: 'command',
  text: 'ls',
  ...more,
});

describe('withSteps', () => {
  it('puts the newest first, whatever order they come in', () => {
    const steps = withSteps([step(5)], [step(3), step(9)]);
    expect(steps.map((each) => each.at)).toEqual([9, 5, 3]);
  });

  it('repeats none, and leaves out the ones that say nothing', () => {
    const steps = [step(5)];
    expect(withSteps(steps, [step(5), step(6, { text: '' })])).toBe(steps);
  });

  it('keeps a short list', () => {
    const many = Array.from({ length: STEPS_KEPT + 9 }, (_, at) => step(at));
    const steps = withSteps([], many);
    expect(steps).toHaveLength(STEPS_KEPT);
    expect(steps[0]!.at).toBe(STEPS_KEPT + 8);
  });
});

it('tells what an agent does in the background', () => {
  const told: SkynnetStep = {
    number: 4,
    at: 1000,
    tab: 1,
    agent: { name: 'Claude Code', colour: '#d97757', process: 9, session: 2 },
    doing: { what: 'click', on: 'Buscar' },
  };
  expect(backgroundSteps([told])).toEqual([
    {
      key: 'background 1000 4',
      at: 1000,
      who: 'Claude Code',
      colour: '#d97757',
      kind: 'browser',
      text: 'pulsa «Buscar»',
    },
  ]);
});

it('tells what an agent begins to do in the browser of the panel', () => {
  const tab = (doing: string): BrowserTab => ({
    id: 1,
    url: '',
    title: '',
    loading: false,
    taken: false,
    agent: { name: 'Codex', colour: '#10a37f', doing, session: null },
  });
  expect(panelSteps([], [tab('lee la página')], 7).map((each) => each.text)).toEqual([
    'lee la página',
  ]);
  expect(panelSteps([tab('lee la página')], [tab('lee la página')], 8)).toEqual([]);
  expect(panelSteps([], [tab('')], 9)).toEqual([]);
});

describe('terminalSteps', () => {
  const terminals = [
    { id: 1, title: 'Servidor' },
    { id: 2, title: 'Claude Code' },
  ];

  it('tells the command and the task each terminal begins', () => {
    const still = { command: 'npm run dev', task: null };
    const steps = terminalSteps(
      { 1: still, 2: { command: 'claude', task: null } },
      { 1: still, 2: { command: 'claude', task: 'Buscar patos' } },
      terminals,
      { 2: 'claude' },
      50,
    );
    expect(steps).toEqual([
      {
        key: 'task 50 2',
        at: 50,
        who: 'Claude Code',
        colour: '#d97757',
        kind: 'task',
        text: 'Buscar patos',
      },
    ]);
  });

  it('tells nothing at the prompt, nor of a terminal that closed', () => {
    const at = { 1: { command: null, task: null }, 7: { command: 'ls', task: null } };
    expect(terminalSteps({ 1: { command: 'ls', task: null } }, at, terminals, {}, 1)).toEqual([]);
  });
});
