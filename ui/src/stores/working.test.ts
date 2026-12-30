import { describe, expect, it } from 'vitest';
import {
  agentBusy,
  agentFailed,
  agentScreen,
  agentStirred,
  askingFrame,
  asleepFrame,
  BORED_AFTER_MS,
  boredFrame,
  commandFailed,
  doneFrame,
  elapsedLabel,
  failedFrame,
  INSTALL_VERBS,
  installingFrame,
  installsSomething,
  messengerFrame,
  offlineFrame,
  installVerbFor,
  lastCommand,
  programOf,
  restStage,
  SHELL_SLEEP_AFTER_MS,
  SLEEP_AFTER_MS,
  showsWorking,
  typedByUser,
  verbFor,
  VERBS,
  WORKING_HEIGHT,
  WORKING_WIDTH,
  workingFrame,
} from './working';

describe('programOf', () => {
  it('the plain name of the program, without folder or extension', () => {
    expect(programOf('C:\\Tools\\vim.exe notas.txt')).toBe('vim');
    expect(programOf('./claude --continue')).toBe('claude');
    expect(programOf('')).toBe('');
  });

  it('the program a line leaves at work: the last of its commands', () => {
    expect(programOf('cd C:\\proyecto; claude "Escribe los números"')).toBe('claude');
    expect(programOf('cd api && codex')).toBe('codex');
    expect(programOf('npm test || gemini')).toBe('gemini');
  });

  it('signs inside quotes are text, and a sign at the end leaves no command', () => {
    expect(programOf('claude "uno; dos && tres || cuatro"')).toBe('claude');
    expect(programOf("claude 'a;b'")).toBe('claude');
    expect(programOf('claude;')).toBe('claude');
    expect(programOf('npm test | tee salida.txt')).toBe('npm');
  });
});

describe('lastCommand', () => {
  it('the last command of a line, with its words', () => {
    expect(lastCommand('cd api; claude --resume x')).toBe('claude --resume x');
    expect(lastCommand('  ssh -p 22 servidor  ')).toBe('ssh -p 22 servidor');
  });
});

describe('showsWorking', () => {
  it('reads the command a line leaves at work', () => {
    expect(showsWorking('cd api; claude')).toBe(false);
    expect(showsWorking('cd api && python')).toBe(false);
    expect(showsWorking('cd api; npm test')).toBe(true);
  });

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

  it('sees Claude Code at work in its detailed transcript, and at rest there', () => {
    // Claude Code 2.1.346 with ctrl+o: «esc to interrupt» is not shown.
    const detailed = (bottom: string) => ['  ⎿  Running… (12s)', '', box, bottom];
    expect(
      agentBusy(
        'claude',
        detailed('  working · Showing detailed transcript · ctrl+o to toggle · ctrl+e to show all'),
      ),
    ).toBe(true);
    expect(
      agentBusy(
        'claude',
        detailed(
          '  Showing detailed transcript · ctrl+o to toggle · ctrl+e to show all    verbose',
        ),
      ),
    ).toBe(false);
  });

  it('the same words higher up are part of the conversation', () => {
    expect(agentBusy('claude', ['Pulsa esc to interrupt para pararlo', ...resting])).toBe(false);
  });

  // The bottom of Claude Code 2.1.358 at work: «esc to interrupt» is gone,
  // and a tip, its tasks or a waiting message can go under its spinner.
  const spinning = (spinner: string, under: string[] = []) => [
    '● Avance: parte 4 de 4.',
    '',
    spinner,
    ...under,
    '',
    `${box} add-local-error-logging ─`,
    '❯ ',
    box,
    '  ⏵⏵ auto mode on (shift+tab to cycle)',
  ];

  it('sees Claude Code 2.1.358 at work by its spinner, higher up', () => {
    const tip = ['  ⎿  Tip: Use /btw to ask a side question without interrupting Claude'];
    expect(
      agentBusy('claude', spinning('· Fiddle-faddling… (54m 15s · ↓ 93.6k tokens)', tip)),
    ).toBe(true);
    expect(agentBusy('claude', spinning('✻ Compacting conversation… (34s)'))).toBe(true);
    const tasks = Array.from({ length: 8 }, (_, i) => `     ☐ Task ${i + 1}`);
    expect(agentBusy('claude', spinning('✶ Noodling…', ['  ⎿  ☒ Read the code', ...tasks]))).toBe(
      true,
    );
  });

  it('a finished turn, or a spinner quoted in the conversation, is not work', () => {
    expect(agentBusy('claude', spinning('✻ Sautéed for 18s · done 10:01 p.m.'))).toBe(false);
    expect(agentBusy('claude', spinning('  · Fiddle-faddling… (54m 15s · ↓ 93.6k tokens)'))).toBe(
      false,
    );
    expect(agentBusy('claude', spinning('> ✻ Noodling… (3s)'))).toBe(false);
    // Only Claude Code draws that line.
    expect(agentBusy('codex', spinning('✻ Noodling… (3s)'))).toBe(false);
  });

  it('knows the words of each agent, and nothing of other programs', () => {
    expect(agentBusy('codex', ['• Working (12s • esc to interrupt)'])).toBe(true);
    expect(agentBusy('gemini', ['⠏ Thinking (esc to cancel, 3s)'])).toBe(true);
    expect(agentBusy('vim', working)).toBe(false);
  });
});

describe('agentScreen and agentStirred', () => {
  const box = '─'.repeat(40);
  // A screen that changes with nothing at the bottom that says it works: a
  // tool's own clock, in Claude Code's detailed view.
  const detailed = (seconds: number) => [
    `  ⎿  Running… (${seconds}s)`,
    '',
    '  Showing detailed transcript · ctrl+o to toggle',
  ];

  it('a screen that keeps changing stirs the duck, though nothing says it works', () => {
    const first = agentScreen(detailed(3));
    expect(agentBusy('claude', detailed(3))).toBe(false);
    expect(agentStirred(first, agentScreen(detailed(4)))).toBe(true);
  });

  it('the same screen drawn again, or with blank lines and spaces at the end, does not', () => {
    const rest = ['', box, '❯ ', box, '  ⏸ manual mode on · ? for shortcuts'];
    const first = agentScreen(rest);
    expect(agentStirred(first, agentScreen(rest))).toBe(false);
    expect(agentStirred(first, agentScreen([...rest.map((row) => row + '   '), '', '']))).toBe(
      false,
    );
  });

  it('the first reading has nothing to compare with', () => {
    expect(agentStirred(null, agentScreen(detailed(1)))).toBe(false);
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

describe('doneFrame', () => {
  const frames = [0, 1, 2, 3].map(doneFrame);
  // The row of the top of the duck's head: it is up in the air or on the water.
  const head = (frame: string[]) => frame.findIndex((row) => row.includes('Y'));

  it('is the size of the swimming duck, on the same water', () => {
    for (const frame of frames) {
      expect(frame).toHaveLength(WORKING_HEIGHT);
      expect(frame.every((row) => row.length === WORKING_WIDTH)).toBe(true);
      expect(frame.at(-1)).toBe('A'.repeat(WORKING_WIDTH));
    }
  });

  it('hops: up in the air, then down on the water with a splash, and again', () => {
    expect(frames.map(head)).toEqual([4, 3, 4, 3]);
    // In the air, nothing touches the water under it.
    expect(frames[1]![WORKING_HEIGHT - 2]).toBe('.'.repeat(WORKING_WIDTH));
    expect(frames[0]![WORKING_HEIGHT - 2]!.startsWith('.A')).toBe(true);
    expect(doneFrame(4)).toEqual(frames[0]);
  });

  it('is awake and quacking, not the duck that sleeps or waits', () => {
    for (const frame of frames) {
      const dots = frame.join('');
      expect(dots).toContain('K');
      expect(dots).toContain('P');
      expect(dots).not.toContain('Z');
    }
  });

  it('twinkles in every frame, and the bits of light stay off the duck', () => {
    for (const frame of frames) {
      expect(/[QLR]/.test(frame.join(''))).toBe(true);
      frame.forEach((row, y) => {
        [...row].forEach((mark, x) => {
          if (!'QXLR'.includes(mark)) return;
          const near = [-1, 0, 1].flatMap((dy) =>
            [-1, 0, 1].map((dx) => frame[y + dy]?.[x + dx] ?? '.'),
          );
          expect(near.some((other) => 'YKOPDWB'.includes(other))).toBe(false);
        });
      });
    }
  });
});

describe('failedFrame', () => {
  const frames = Array.from({ length: 7 }, (_, tick) => failedFrame(tick));
  const count = (frame: string[], marks: RegExp) => (frame.join('').match(marks) ?? []).length;

  it('is the size of the swimming duck, on the same water', () => {
    for (const frame of frames) {
      expect(frame).toHaveLength(WORKING_HEIGHT);
      expect(frame.every((row) => row.length === WORKING_WIDTH)).toBe(true);
      expect(frame.at(-1)).toBe('A'.repeat(WORKING_WIDTH));
    }
  });

  it('sits low under a cloud, its eye red', () => {
    for (const frame of frames) {
      expect(frame[0]).toMatch(/^\.+[NM]+\.+$/);
      expect(frame.join('')).toContain('R');
      expect(frame.join('')).not.toContain('K');
      // Its hat starts under the cloud, a row lower than on the swimming duck.
      expect(frame.findIndex((row) => row.includes('W'))).toBe(2);
    }
  });

  it('rains a row each frame, and never through the duck', () => {
    // Four rows to fall through: four frames, then again.
    expect(new Set(frames.slice(0, 4).map((frame) => frame.join('\n'))).size).toBe(4);
    const duck = (frame: string[]) => count(frame, /[WBYROD]/g);
    for (const frame of frames) expect(duck(frame)).toBe(duck(frames[0]!));
    for (const frame of frames) expect(count(frame.slice(0, -1), /A/g)).toBeGreaterThan(0);
  });

  it('flashes once every seven frames, and lights the cloud up', () => {
    const flashes = frames.filter((frame) => frame.join('').includes('Q'));
    expect(flashes).toHaveLength(1);
    expect(flashes[0]![0]).toContain('M');
    expect(frames[0]![0]).not.toContain('M');
    expect(failedFrame(13).join('')).toContain('Q');
    expect(failedFrame(6 + 28)).toEqual(flashes[0]);
  });
});

describe('commandFailed', () => {
  it('is any code but 0', () => {
    expect(commandFailed(0)).toBe(false);
    expect(commandFailed(1)).toBe(true);
    expect(commandFailed(2)).toBe(true);
    expect(commandFailed(-1)).toBe(true);
  });

  it('a shell that does not say, or a command the user stopped, is no failure', () => {
    expect(commandFailed(null)).toBe(false);
    expect(commandFailed(130)).toBe(false);
    expect(commandFailed(-1073741510)).toBe(false);
  });
});

describe('agentFailed', () => {
  const box = '─'.repeat(40);
  // Claude Code at rest: its last message, then its prompt.
  const resting = (...last: string[]) => [
    '● Done earlier.',
    '',
    ...last,
    '',
    `${box} add-local-error-logging ─`,
    '❯ ',
    box,
    '  ⏵⏵ auto mode on (shift+tab to cycle)',
  ];
  const error =
    '  ⎿  API Error: 529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}';

  it('sees the work of Claude Code end in an error', () => {
    expect(agentFailed('claude', resting('> fix the tests', error))).toBe(true);
    expect(
      agentFailed('claude', resting('❯ fix the tests', '  ⎿  API Error (Request timed out.)')),
    ).toBe(true);
  });

  it('work that went well, or that the user stopped, did not fail', () => {
    expect(agentFailed('claude', resting('● All the tests pass.', '✻ Worked for 18s'))).toBe(false);
    expect(
      agentFailed(
        'claude',
        resting('> fix it', '  ⎿  Interrupted · What should Claude do instead?'),
      ),
    ).toBe(false);
    // An error further up, and then a message that went well.
    expect(agentFailed('claude', resting('> go', error, '', '> again', '● Done this time.'))).toBe(
      false,
    );
    // The words in what Claude Code writes are not its error.
    expect(agentFailed('claude', resting('● An «API Error: 529» means it is busy.'))).toBe(false);
  });

  it('knows only Claude Code, and needs its prompt', () => {
    expect(agentFailed('codex', resting('> go', error))).toBe(false);
    expect(agentFailed('claude', ['> go', error])).toBe(false);
  });
});

describe('installsSomething', () => {
  it('sees a package manager at work', () => {
    for (const command of [
      'winget install --exact --id Git.Git',
      'npm install',
      'npm i -g @anthropic-ai/claude-code',
      'npm ci',
      'pnpm add react',
      'yarn',
      'yarn add zustand',
      'sudo apt-get install -y git',
      'sudo dnf install golang',
      'sudo pacman -S --needed rust',
      'pacman -Syu',
      'brew install --cask docker',
      'pip install requests',
      'python -m pip install --upgrade pip',
      'py -3 -m pip install flask',
      'uv pip install ruff',
      'cargo install ripgrep',
      'rustup toolchain install nightly',
      'go install golang.org/x/tools/gopls@latest',
      'dotnet tool install -g dotnet-ef',
      'wsl --install',
      'msiexec /i setup.msi',
      'Install-Module PSReadLine',
      'C:\\Tools\\winget.exe upgrade --all',
      'cd ui && npm install',
      'curl -fsSL https://example.com/install.sh | sh',
      'irm https://example.com/install.ps1 | iex',
    ]) {
      expect(installsSomething(command), command).toBe(true);
    }
  });

  it('other commands of the same programs install nothing', () => {
    for (const command of [
      '',
      'npm run build',
      'npm test',
      'npm init',
      'git add .',
      'cargo build --release',
      'go build ./...',
      'pip list',
      'pacman -Ss rust',
      'pacman -Q',
      'winget search git',
      'apt list --installed',
      'python build.py',
      'python -m venv .venv',
      'wsl -l -v',
      'dotnet build',
      'echo install',
      'curl https://example.com/install.sh -o install.sh',
    ]) {
      expect(installsSomething(command), command).toBe(false);
    }
  });
});

describe('installingFrame', () => {
  const frames = [0, 1, 2, 3, 4, 5, 6, 7].map(installingFrame);

  it('is the size of the swimming duck, on still water', () => {
    for (const frame of frames) {
      expect(frame).toHaveLength(WORKING_HEIGHT);
      expect(frame.every((row) => row.length === WORKING_WIDTH)).toBe(true);
      expect(frame.at(-1)).toBe('A'.repeat(WORKING_WIDTH));
    }
  });

  it('the duck wears a hard hat and swings a wrench that strikes sparks', () => {
    for (const frame of frames) {
      const dots = frame.join('');
      expect(dots).toContain('J');
      expect(dots).toContain('K');
      expect(dots).not.toContain('W');
      expect(dots).toContain('M');
    }
    const sparks = [0, 1, 2, 3].map((tick) => installingFrame(tick).join('').includes('X'));
    expect(sparks).toEqual([false, false, true, false]);
    expect(new Set([0, 1, 2].map((tick) => installingFrame(tick).join(''))).size).toBe(3);
    expect(installingFrame(4)).toEqual(installingFrame(0));
  });

  it('has its own words, one for the whole command', () => {
    expect(INSTALL_VERBS).toContain(installVerbFor(1000));
    expect(installVerbFor(1000)).toBe(installVerbFor(1000));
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

describe('messengerFrame', () => {
  const frames = [0, 1, 2, 3, 4, 5].map(messengerFrame);

  it('is the size of the swimming duck, in the air: no water under it', () => {
    for (const frame of frames) {
      expect(frame).toHaveLength(WORKING_HEIGHT);
      expect(frame.every((row) => row.length === WORKING_WIDTH)).toBe(true);
      expect(frame.at(-1)).not.toContain('A');
    }
  });

  it('carries a letter in its beak and flaps its wing', () => {
    for (const frame of frames) {
      const dots = frame.join('');
      expect(dots).toContain('G');
      expect(dots).toContain('K');
      expect(dots).toContain('O');
    }
    expect(frames[0]).not.toEqual(frames[1]);
    expect(messengerFrame(6)).toEqual(frames[0]);
  });
});

describe('offlineFrame and boredFrame', () => {
  const frames = Array.from({ length: 12 }, (_, tick) => [
    offlineFrame(tick),
    boredFrame(tick),
  ]).flat();

  it('are the size of the swimming duck, on still water: the tab does not move', () => {
    for (const frame of frames) {
      expect(frame).toHaveLength(WORKING_HEIGHT);
      expect(frame.every((row) => row.length === WORKING_WIDTH)).toBe(true);
      expect(frame.at(-1)).toBe('A'.repeat(WORKING_WIDTH));
    }
  });

  it('the bars of the signal fill up one by one, never all four, and go out', () => {
    const lit = (tick: number) => offlineFrame(tick).join('').split('L').length - 1;
    // One lit bar is one dot, two are three (1 + 2), three are six.
    expect([0, 1, 2, 3].map(lit)).toEqual([1, 3, 6, 0]);
    for (let tick = 0; tick < 8; tick++) {
      expect(lit(tick) + offlineFrame(tick).join('').split('N').length - 1).toBe(10);
    }
    expect(offlineFrame(8)).toEqual(offlineFrame(0));
  });

  it('the duck with no internet looks around: ahead, back and up', () => {
    // Its beak: on the right of its head, or on the left when it looks back.
    const beak = (tick: number) => offlineFrame(tick).findIndex((row) => row.includes('O'));
    const left = (tick: number) => offlineFrame(tick)[beak(tick)]!.indexOf('O') < 6;
    expect(left(0)).toBe(false);
    expect(left(4)).toBe(true);
    expect(beak(6)).toBeLessThan(beak(0));
  });

  it('the bored duck lets out a «...», yawns and blinks', () => {
    const dots = (tick: number) => boredFrame(tick).join('').split('Z').length - 1;
    expect([0, 1, 2, 3, 4, 5].map(dots)).toEqual([0, 1, 2, 3, 3, 0]);
    // It yawns: its beak open (`P`), its eye shut.
    expect(boredFrame(6).join('')).toContain('P');
    expect(boredFrame(6).join('')).not.toContain('K');
    // It blinks.
    expect(boredFrame(9).join('')).not.toContain('K');
    expect(boredFrame(0).join('')).toContain('K');
    expect(boredFrame(12)).toEqual(boredFrame(0));
  });
});

describe('restStage', () => {
  it('a terminal with no agent gets bored, then falls asleep', () => {
    expect(restStage(0, false)).toEqual({ stage: 'awake', next: BORED_AFTER_MS });
    expect(restStage(BORED_AFTER_MS - 1, false)).toEqual({ stage: 'awake', next: 1 });
    expect(restStage(BORED_AFTER_MS, false)).toEqual({
      stage: 'bored',
      next: SHELL_SLEEP_AFTER_MS - BORED_AFTER_MS,
    });
    expect(restStage(SHELL_SLEEP_AFTER_MS, false)).toEqual({ stage: 'asleep', next: null });
  });

  it('an agent that waits for its message falls asleep, without getting bored', () => {
    expect(restStage(BORED_AFTER_MS, true)).toEqual({
      stage: 'awake',
      next: SLEEP_AFTER_MS - BORED_AFTER_MS,
    });
    expect(restStage(SLEEP_AFTER_MS, true)).toEqual({ stage: 'asleep', next: null });
  });
});
