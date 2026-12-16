import { describe, expect, it } from 'vitest';
import { askTitle, detectAsk } from './asks';
import { detectPlanning } from './planning';

const box = '─'.repeat(60);
const ask = (program: string, rows: string[]) =>
  detectAsk(program, rows, detectPlanning(program, rows));

describe('detectAsk', () => {
  // The bottom of Claude Code 2.1.348, as seen in the terminal.
  const permission = [
    box,
    ' Bash command',
    '',
    '   git --version',
    '   Show the installed version of git',
    '',
    ' Do you want to proceed?',
    ' ❯ 1. Yes',
    "   2. Yes, and don't ask again for git --version commands",
    '   3. No',
    '',
    ' tab to amend · ctrl+x r to report unwanted prompt · esc to cancel',
  ];
  const plan = [
    '   Ready to code?',
    "   Here is Claude's plan:",
    '   1. Insert /* hola */ as the first line of styles/site.css.',
    '   2. Verify by reading the first lines of the file.',
    box,
    '   Would you like to proceed?',
    '   ❯ 1. Yes, and use auto mode',
    '     2. Yes, manually approve edits',
    '     3. Tell Claude what to change',
    '        shift+tab to approve with this feedback',
    '   ctrl+g to edit in Notepad.exe · …652-4787-a652-c0d3e1b7903f.md · esc to cancel',
  ];
  const question = [
    box,
    '  Ask · Site colour',
    '  Which colour do you prefer for the site: red or blue?',
    '  ❯ 1. Blue',
    "       Use blue as the site's main colour.",
    '    2. Red',
    "       Use red as the site's main colour.",
    '    3. Type something else',
    '  ↑/↓ to navigate · enter to select · esc to cancel',
  ];

  it('a request for permission, with what it wants to do', () => {
    const found = ask('claude', permission);
    expect(found?.kind).toBe('permiso');
    expect(found?.text).toBe('comando git --version');
    expect(found?.request?.keys).toEqual({ accept: '1', reject: '3' });
    expect(askTitle(found!)).toBe('Claude Code espera tu permiso');
  });

  it('its plan, waiting for approval', () => {
    const found = ask('claude', plan);
    expect(found?.kind).toBe('plan');
    expect(found?.request).toBeNull();
    expect(askTitle(found!)).toBe('Claude Code espera que apruebes su plan');
  });

  it('a question with answers to pick, in its words', () => {
    const found = ask('claude', question);
    expect(found?.kind).toBe('pregunta');
    expect(found?.text).toBe('Which colour do you prefer for the site: red or blue?');
    expect(askTitle(found!)).toBe('Claude Code te pregunta algo');
    // Moving to another answer is the same question.
    const moved = question.map((row) =>
      row.replace('❯ 1. Blue', '  1. Blue').replace('    2. Red', '  ❯ 2. Red'),
    );
    expect(ask('claude', moved)?.id).toBe(found?.id);
  });

  it('any other choice that stops it, even one not known yet', () => {
    const trust = [
      ' Do you trust the files in this folder?',
      ' ❯ 1. Yes, proceed',
      '   2. No, exit',
      '',
      ' Enter to confirm · Esc to exit',
    ];
    expect(ask('claude', trust)?.text).toBe('Do you trust the files in this folder?');
    // A permission whose question did not fit on one row still asks.
    const wrapped = permission.map((row) =>
      row === ' Do you want to proceed?' ? ' Do you want to make this edit to' : row,
    );
    expect(ask('claude', wrapped)?.kind).toBe('pregunta');
  });

  it('nothing while it works or rests, or in its own menus', () => {
    expect(ask('claude', [box, '❯ ', box, '  ⏸ manual mode on · esc to interrupt'])).toBeNull();
    expect(ask('claude', [box, '❯ ', box, '  ⏸ manual mode on · ? for shortcuts'])).toBeNull();
    const model = [
      '  ❯ 5.  Haiku 5.5 ✔            Fastest for quick answers',
      '  ↑/↓ to navigate · s to use this session only · enter to save · esc to cancel',
    ];
    expect(ask('claude', model)).toBeNull();
    // The same words higher up are part of the conversation.
    expect(
      ask('claude', [...question, '', box, '❯ ', box, '  ? for shortcuts', 'a', 'b']),
    ).toBeNull();
  });

  it('other agents ask for permission in their words; other programs ask nothing', () => {
    const codex = ['Allow command?', '  npm test', '', '› 1. Yes, allow once', '  2. No'];
    expect(ask('codex', codex)?.agent).toBe('Codex');
    expect(ask('codex', question)).toBeNull();
    expect(ask('vim', permission)).toBeNull();
  });
});
