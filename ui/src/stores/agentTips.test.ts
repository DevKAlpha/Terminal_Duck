import { describe, expect, it } from 'vitest';
import { agentTip } from './agentTips';

describe('agentTip', () => {
  it('shows where the rest of a preview is, above it', () => {
    expect(agentTip('claude', ' ↑ 66 more lines')?.subject).toBe('Re Pág');
  });

  it('tells how to see the lines Claude Code folded away', () => {
    expect(agentTip('claude', '  ⎿  Read 120 lines (ctrl+o to expand)')?.subject).toBe('Ctrl+O');
    expect(agentTip('claude --continue', '· … 4 more (ctrl+o)')?.subject).toBe('Ctrl+O');
    expect(agentTip('claude', '     … +70 lines ')?.subject).toBe('Ctrl+O');
  });

  it('a preview cut to fit the window needs more rows, not a key', () => {
    const tip = agentTip('claude', '├─── ✂ ─── 37 lines hidden ───┤');
    expect(tip?.subject).toBe('F11');
    expect(tip?.text).toContain('F11');
  });

  it('says nothing about other programs or other text', () => {
    expect(agentTip(null, '(ctrl+o to expand)')).toBeNull();
    expect(agentTip('npm run dev', '(ctrl+o to expand)')).toBeNull();
    expect(agentTip('claude', 'Hola, ¿en qué te ayudo?')).toBeNull();
  });
});
