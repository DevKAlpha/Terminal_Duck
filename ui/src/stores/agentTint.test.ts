import { describe, expect, it } from 'vitest';
import { AGENT_COLOURS, agentColour, tintStyle } from './agentTint';
import { AGENT_NAMES } from './permissions';

describe('agentTint', () => {
  it('every known agent has its own colour', () => {
    expect(Object.keys(AGENT_COLOURS).sort()).toEqual(Object.keys(AGENT_NAMES).sort());
    const colours = Object.values(AGENT_COLOURS);
    expect(new Set(colours).size).toBe(colours.length);
    for (const colour of colours) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('a shell, a script or a command of the system has none', () => {
    expect(agentColour('claude')).toBe('#d97757');
    expect(agentColour('npm')).toBeNull();
    expect(agentColour(null)).toBeNull();
    expect(agentColour(undefined)).toBeNull();
    expect(tintStyle('pwsh')).toBeUndefined();
    expect(tintStyle('gemini')).toEqual({ '--agent': '#4796e3' });
  });
});
