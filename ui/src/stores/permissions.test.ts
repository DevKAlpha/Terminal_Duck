import { describe, expect, it } from 'vitest';
import { describeRequest, detectPermission } from './permissions';

// What Claude Code 2.1.345 drew, row by row, in a live test.
const BASH = [
  '  Creating styles/site.css with the specified rule',
  '  ⎿  $ mkdir -p "C:/lab/styles" && printf \'body {     ',
  '',
  '────────────────────────────────────────────────────────────────────────────────────',
  ' Bash command',
  ' Create styles/site.css with the specified rule',
  '',
  '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
  ' │ mkdir -p "C:/lab/styles" && printf \'body { margin:',
  ' │  0; }\' > "C:/lab/styles/site.css"',
  '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
  '',
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. Yes, and don’t ask again for: mkdir *',
  '   3. Yes, and switch to auto mode · auto mode handles these prompts for you',
  '   4. No',
  '',
  ' tab to amend · ctrl+x r to report unwanted prompt · esc to cancel',
];

const EDIT = [
  '● Update(styles\\site.css)',
  '',
  '────────────────────────────────────────────────────────────────────────────────────',
  ' Edit file',
  ' styles\\site.css',
  '',
  '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
  ' 1 -body { margin: 0; }',
  ' 1 +body { margin: 8px; }',
  '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
  '',
  ' Do you want to make this edit to site.css?',
  ' ❯ 1. Yes',
  '   2. Yes, and switch to accept edits (auto-approve file edits and common file',
  '      commands) for this session (shift+tab)',
  '   3. No',
  '',
  ' tab to amend · ctrl+x r to report unwanted prompt · esc to cancel',
];

describe('detectPermission', () => {
  it('reads a command Claude Code asks to run, and the keys that answer it', () => {
    const request = detectPermission('claude', BASH)!;

    expect(request.action).toBe('comando');
    expect(request.target).toBe(
      'mkdir -p "C:/lab/styles" && printf \'body { margin: 0; }\' > "C:/lab/styles/site.css"',
    );
    expect(request.keys).toEqual({ accept: '1', reject: '4' });
    expect(request.question).toBe('Do you want to proceed?');
  });

  it('reads a short command, which Claude Code draws without the side line', () => {
    const rows = [
      '────────────────────────────────────────',
      ' Bash command',
      ' Push local main branch to origin',
      '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
      ' git push origin main',
      '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
      ' Do you want to proceed?',
      ' ❯ 1. Yes',
      '   2. Yes, and don’t ask again for: git push *',
      '   3. Yes, and switch to auto mode · auto mode handles these prompts for you',
      '   4. No',
    ];

    expect(detectPermission('claude', rows)!.target).toBe('git push origin main');
  });

  it('reads a file Claude Code asks to edit; "No" is not always the fourth', () => {
    const request = detectPermission('claude', EDIT)!;

    expect(request.action).toBe('editar');
    expect(request.target).toBe('styles\\site.css');
    expect(request.keys).toEqual({ accept: '1', reject: '3' });
  });

  it('keeps the same id while the same request is drawn again', () => {
    expect(detectPermission('claude', BASH)!.id).toBe(detectPermission('claude', [...BASH])!.id);
    expect(detectPermission('claude', BASH)!.id).not.toBe(detectPermission('claude', EDIT)!.id);
  });

  it('does not take a question in the conversation for a request', () => {
    const talk = ['● Do you want to proceed?', '  I can also refactor the module.', '❯ '];

    expect(detectPermission('claude', talk)).toBeNull();
  });

  it('answers nothing once the request is gone, nor for programs that are not agents', () => {
    expect(detectPermission('claude', ['● Bash(npm test)', '  ⎿  ok', '❯ '])).toBeNull();
    expect(detectPermission('vim', BASH)).toBeNull();
  });

  it('recognises other agents by their words, without answering for them', () => {
    const rows = [
      '△ Permission required',
      '  → Edit src/app.css',
      '  Allow once   Allow always   Reject',
    ];

    const request = detectPermission('opencode', rows)!;

    expect(request.agent).toBe('OpenCode');
    expect(request.target).toBe('→ Edit src/app.css');
    expect(request.keys).toBeNull();
  });
});

describe('describeRequest', () => {
  it('says the request in a few words', () => {
    expect(describeRequest(detectPermission('claude', EDIT)!)).toBe('editar styles\\site.css');
  });
});
