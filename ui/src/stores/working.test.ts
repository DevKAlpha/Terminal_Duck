import { describe, expect, it } from 'vitest';
import {
  agentBusy,
  agentScreen,
  agentStirred,
  askingFrame,
  asleepFrame,
  doneFrame,
  elapsedLabel,
  INSTALL_VERBS,
  installingFrame,
  installsSomething,
  installVerbFor,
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

  it('knows the words of each agent, and nothing of other programs', () => {
    expect(agentBusy('codex', ['• Working (12s • esc to interrupt)'])).toBe(true);
    expect(agentBusy('gemini', ['⠏ Thinking (esc to cancel, 3s)'])).toBe(true);
    expect(agentBusy('vim', working)).toBe(false);
  });
});

describe('agentScreen and agentStirred', () => {
  const box = '─'.repeat(40);
  // Claude Code at work in its detailed view: no «esc to interrupt» at the bottom.
  const detailed = (seconds: number) => [
    `✻ Noodling… (${seconds}s)`,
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
