/**
 * The colour of each AI agent, from its own brand. The tab and the sidebar
 * row of a terminal with an agent open take a tint of it, so the user sees
 * at a glance which agent works where. A terminal with a shell, a script
 * or a command of the system keeps its colours.
 */
import type { CSSProperties } from 'react';

/** By program name, as `programOf` gives it. */
export const AGENT_COLOURS: Record<string, string> = {
  /** Claude: terracotta. */
  claude: '#d97757',
  /** OpenAI: green. */
  codex: '#10a37f',
  /** Gemini: blue. */
  gemini: '#4796e3',
  opencode: '#06b6d4',
  /** GitHub Copilot: purple. */
  copilot: '#8957e5',
};

/** The colour of the agent `program`, or `null` when it is not an agent with one. */
export function agentColour(program: string | null | undefined): string | null {
  return (program && AGENT_COLOURS[program]) || null;
}

/**
 * The colour as the variable the tint classes read (`--agent`), or nothing
 * when the terminal has no agent open.
 */
export function tintStyle(program: string | null | undefined): CSSProperties | undefined {
  const colour = agentColour(program);
  return colour ? ({ '--agent': colour } as CSSProperties) : undefined;
}

/**
 * The tint, a soft background and a thin edge of the agent's colour. The
 * terminal in use, and the one under the pointer, take a little more.
 */
export const TINT = {
  rest: 'bg-[color-mix(in_srgb,var(--agent)_13%,transparent)] hover:bg-[color-mix(in_srgb,var(--agent)_20%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--agent)_45%,transparent)]',
  current:
    'bg-[color-mix(in_srgb,var(--agent)_24%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--agent)_70%,transparent)]',
  /**
   * A part of the one card of a set: the colour fills it, with a bar of it
   * at its left edge. The card draws the edge around all of them.
   */
  part: 'bg-[color-mix(in_srgb,var(--agent)_13%,transparent)] hover:bg-[color-mix(in_srgb,var(--agent)_20%,transparent)] shadow-[inset_3px_0_0_var(--agent)]',
  partCurrent:
    'bg-[color-mix(in_srgb,var(--agent)_26%,transparent)] shadow-[inset_3px_0_0_var(--agent)]',
  /** The tab in use keeps the line of the accent under it. */
  selectedTab:
    'bg-[color-mix(in_srgb,var(--agent)_24%,transparent)] shadow-[inset_0_-2px_0_var(--term-accent),inset_0_0_0_1px_color-mix(in_srgb,var(--agent)_70%,transparent)]',
};
