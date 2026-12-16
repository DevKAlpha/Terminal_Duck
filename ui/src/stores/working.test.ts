import { describe, expect, it } from 'vitest';
import {
  agentBusy,
  agentQuestion,
  askingFrame,
  asleepFrame,
  elapsedLabel,
  showsWorking,
  typedByUser,
  verbFor,
  VERBS,
  WORKING_HEIGHT,
  WORKING_WIDTH,
  workingFrame,
} from './working';

describe('showsWorking', () => {
  it('swims for commands that work on their own', () => {
    for (const command of [
      'npm install',
      'cargo build --release',
      'git clone https://github.com/a/b',
      'ping 192.168.1.1',
      'python build.py',
      'node server.js',
      'docker compose up --build',
      'Start-Sleep 30',
    ]) {
      expect(showsWorking(command), command).toBe(true);
    }
  });

  it('stays away from programs that talk with the user', () => {
    for (const command of [
      'vim notas.txt',
      'C:\\Tools\\nvim.exe',
      './less registro.log',
      'claude',
      'ssh servidor',
      'top',
      'man ls',
    ]) {
      expect(showsWorking(command), command).toBe(false);
    }
  });

  it('a shell or a language console without arguments is interactive', () => {
    expect(showsWorking('python')).toBe(false);
    expect(showsWorking('node')).toBe(false);
    expect(showsWorking('pwsh')).toBe(false);
    expect(showsWorking('pwsh -File build.ps1')).toBe(true);
  });

  it('a container with a terminal attached is interactive', () => {
    expect(showsWorking('docker run -it ubuntu bash')).toBe(false);
    expect(showsWorking('docker exec -ti web sh')).toBe(false);
    expect(showsWorking('docker run --rm ubuntu echo hola')).toBe(true);
  });

  it('nothing typed is nothing to wait for', () => {
    expect(showsWorking('   ')).toBe(false);
  });
});

describe('agentBusy', () => {
  // The bottom of Claude Code 2.1.346, as seen in the terminal.
  const box = '─'.repeat(40);
  const working = [
    '✻ Noodling…',
    '',
    box,
    '❯ ',
    box,
    '  ⏸ manual mode on · esc to interrupt',
    '',
    '',
  ];
  const resting = [
    '',
    box,
    '❯ Try "refactor <filepath>"',
    box,
    '  ⏸ manual mode on · ? for shortcuts',
  ];
  const asking = [
    ' Do you want to proceed?',
    ' ❯ 1. Yes',
    '   4. No',
    '',
    ' tab to amend · ctrl+x r to report unwanted prompt · esc to cancel',
  ];

  it('sees Claude Code at work by its bottom line', () => {
    expect(agentBusy('claude', working)).toBe(true);
  });

  it('a resting agent, or one that asks, is not at work', () => {
    expect(agentBusy('claude', resting)).toBe(false);
    expect(agentBusy('claude', asking)).toBe(false);
  });

  it('the same words higher up are part of the conversation', () => {
    expect(agentBusy('claude', ['Pulsa esc to interrupt para pararlo', ...resting])).toBe(false);
  });

  it('knows the words of each agent, and nothing of other programs', () => {
    expect(agentBusy('codex', ['• Working (12s • esc to interrupt)'])).toBe(true);
    expect(agentBusy('gemini', ['⠏ Thinking (esc to cancel, 3s)'])).toBe(true);
    expect(agentBusy('vim', working)).toBe(false);
  });
});

describe('elapsedLabel', () => {
  it('says seconds, then minutes, then hours', () => {
    expect(elapsedLabel(0)).toBe('0 s');
    expect(elapsedLabel(12_400)).toBe('12 s');
    expect(elapsedLabel(65_000)).toBe('1 min 05 s');
    expect(elapsedLabel(3_725_000)).toBe('1 h 02 min');
  });
});

describe('verbFor', () => {
  it('keeps one word for the whole command and changes between commands', () => {
    expect(verbFor(5_000)).toBe(verbFor(5_999));
    expect(new Set([0, 1000, 2000, 3000].map(verbFor)).size).toBe(4);
    expect(VERBS).toContain(verbFor(123_456));
  });
});

describe('workingFrame', () => {
  it('is always the same size', () => {
    for (let tick = 0; tick < 12; tick++) {
      const frame = workingFrame(tick);
      expect(frame).toHaveLength(WORKING_HEIGHT);
      expect(frame.every((row) => row.length === WORKING_WIDTH)).toBe(true);
    }
  });

  it('the duck bobs: its hat is one row lower in the second half', () => {
    expect(workingFrame(0)[0]).toContain('W');
    expect(workingFrame(3)[0]).not.toContain('W');
    expect(workingFrame(3)[1]).toContain('W');
    expect(workingFrame(6)[0]).toContain('W');
  });

  it('the water moves one dot per frame', () => {
    const water = (tick: number) => workingFrame(tick)[WORKING_HEIGHT - 1]!;
    expect(water(1).slice(0, -1)).toBe(water(0).slice(1));
    // The waves repeat every six dots, so six frames bring them back.
    expect(water(6)).toBe(water(0));
  });
});

describe('agentQuestion', () => {
  // A question with answers to pick from, in Claude Code 2.1.348.
  const question = [
    '  Ask · Site colour',
    '  Which colour do you prefer for the site: red or blue?',
    '  ❯ 1. Blue',
    "       Use blue as the site's main colour.",
    '    2. Red',
    "       Use red as the site's main colour.",
    '    3. Type something else',
    '  ↑/↓ to navigate · enter to select · esc to cancel',
  ];

  it('sees the question of Claude Code by its bottom line', () => {
    expect(agentQuestion('claude', question)).toBe(true);
    expect(agentQuestion('claude', [...question, '', ''])).toBe(true);
  });

  it('its own menus, opened by the user, are not a question', () => {
    const model = [
      '  ❯ 5.  Haiku 5.5 ✔            Fastest for quick answers',
      '  ↑/↓ to navigate · s to use this session only · enter to save · esc to cancel',
    ];
    expect(agentQuestion('claude', model)).toBe(false);
    expect(agentQuestion('claude', ['  ⏸ manual mode on · ? for shortcuts'])).toBe(false);
  });

  it('the same words higher up are part of the conversation', () => {
    const below = ['', '────', '❯ ', '────', '  ? for shortcuts', 'x', 'y'];
    expect(agentQuestion('claude', [question.at(-1)!, ...below])).toBe(false);
  });

  it('knows nothing of other programs', () => {
    expect(agentQuestion('vim', question)).toBe(false);
  });
});

describe('asleepFrame and askingFrame', () => {
  const frames = [0, 1, 2, 3, 4, 5].flatMap((tick) => [asleepFrame(tick), askingFrame(tick)]);

  it('are the size of the swimming duck: the tab does not move', () => {
    for (const frame of frames) {
      expect(frame).toHaveLength(WORKING_HEIGHT);
      expect(frame.every((row) => row.length === WORKING_WIDTH)).toBe(true);
    }
  });

  it('the water is still', () => {
    for (const frame of frames) expect(frame.at(-1)).toBe('A'.repeat(WORKING_WIDTH));
  });

  it('the sleeping duck has its eye shut, and a «z» rises', () => {
    expect(asleepFrame(0).join('')).not.toContain('K');
    const top = (tick: number) => asleepFrame(tick).findIndex((row) => row.includes('Z'));
    expect([top(0), top(1), top(2), top(3)]).toEqual([1, 0, -1, 1]);
  });

  it('the duck that waits shows a «?» that blinks, and flaps its wing', () => {
    const shown = [0, 1, 2, 3].map((tick) => askingFrame(tick).join('').includes('Q'));
    expect(shown).toEqual([true, true, true, false]);
    expect(askingFrame(0)).not.toEqual(askingFrame(1));
    expect(askingFrame(0).join('')).toContain('K');
  });
});

describe('typedByUser', () => {
  it('keys, pastes and Enter are typed', () => {
    for (const data of [
      'x',
      '\r',
      '\x1b',
      '\x15',
      '\x1b[A',
      'ls -la\r',
      '\x1b[200~texto\x1b[201~',
    ]) {
      expect(typedByUser(data)).toBe(true);
    }
  });

  it('focus, the mouse and the replies of the terminal are not', () => {
    for (const data of [
      '\x1b[I',
      '\x1b[O',
      '\x1b[<35;12;5M',
      '\x1b[<0;3;4m',
      '\x1b[M #!',
      '\x1b[12;40R',
      '\x1b[?1;2c',
      '\x1b[I\x1b[O',
      '',
    ]) {
      expect(typedByUser(data)).toBe(false);
    }
  });
});
