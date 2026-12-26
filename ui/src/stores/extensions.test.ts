import { describe, expect, it } from 'vitest';
import type { Installed, InstalledReport, Library, Probe, VulnReport } from '../ipc';
import {
  findingText,
  levelOf,
  probeLevel,
  probeText,
  probeWarning,
  sameTarget,
  tally,
  vulnPage,
  worst,
} from './extensions';

function item(overrides: Partial<Installed> = {}): Installed {
  return {
    id: 'i1',
    kind: 'mcp',
    name: 'github',
    agent: 'claude',
    scope: 'user',
    via: null,
    detail: 'npx -y @x/github',
    source: null,
    version: null,
    enabled: true,
    file: '~/.claude.json',
    warnings: [],
    can_probe: true,
    invoke: null,
    ...overrides,
  };
}

function library(overrides: Partial<Library> = {}): Library {
  return {
    id: 'l1',
    file: 'package.json',
    ecosystem: 'npm',
    direct: [],
    total: 0,
    warnings: [],
    ...overrides,
  };
}

const vulns = (found: VulnReport['found']): VulnReport => ({
  checked: 3,
  found,
  without_details: 0,
});

describe('findingText', () => {
  it('says each finding in words, with what it is about', () => {
    expect(
      findingText({ level: 'danger', code: 'secret_in_file', detail: 'GITHUB_TOKEN' }),
    ).toContain('GITHUB_TOKEN');
    expect(findingText({ level: 'warning', code: 'unpinned_package', detail: '@x/github' })).toBe(
      'Descarga «@x/github» sin una versión fija: cada inicio puede traer código distinto.',
    );
    expect(findingText({ level: 'warning', code: 'runs_by_itself', detail: 'SessionStart' })).toBe(
      'Se ejecuta solo, sin preguntarte, al empezar cada sesión.',
    );
    expect(findingText({ level: 'warning', code: 'runs_by_itself', detail: 'Other' })).toContain(
      'en el evento Other',
    );
    expect(findingText({ level: 'info', code: 'skill_scripts', detail: '1' })).toBe(
      'Trae 1 script que el agente puede ejecutar.',
    );
  });

  it('shows an unknown finding by its code rather than nothing', () => {
    expect(findingText({ level: 'info', code: 'new_thing', detail: 'x' })).toBe('new_thing: x');
  });
});

describe('levels', () => {
  it('takes the worst finding, vulnerabilities included', () => {
    expect(worst([])).toBeNull();
    expect(worst(['info', 'danger', 'warning'])).toBe('danger');
    const found = vulns({
      l1: [
        {
          name: 'lodash',
          version: '4.17.20',
          vulns: [{ id: 'GHSA-1', summary: null, severity: 'moderate', fixed: [], aliases: [] }],
        },
      ],
    });
    expect(levelOf([{ level: 'info', code: 'disabled' }], 'l1', found)).toBe('warning');
    expect(levelOf([], 'l2', found)).toBeNull();
  });

  it('counts what is a risk and what deserves a look', () => {
    const report: InstalledReport = {
      project: 'app',
      mcp: [
        item({ warnings: [{ level: 'danger', code: 'secret_in_file', detail: 'K' }] }),
        item({ id: 'i2', warnings: [{ level: 'info', code: 'disabled' }] }),
      ],
      plugins: [
        item({
          id: 'i3',
          kind: 'skill',
          warnings: [{ level: 'warning', code: 'skill_allows_commands' }],
        }),
      ],
      app: [],
      libraries: [
        library({
          direct: [
            {
              name: 'x',
              declared: '*',
              version: null,
              dev: false,
              warnings: [{ level: 'warning', code: 'unpinned_dependency' }],
            },
          ],
        }),
      ],
      unreadable: [],
    };
    expect(tally(report, null)).toEqual({ danger: 1, warning: 2, total: 4 });
    const serious = vulns({
      i2: [
        {
          name: 'p',
          version: '1.0.0',
          vulns: [{ id: 'GHSA-2', summary: null, severity: 'critical', fixed: [], aliases: [] }],
        },
      ],
    });
    expect(tally(report, serious)).toEqual({ danger: 2, warning: 2, total: 4 });
  });
});

describe('trying a server', () => {
  it('says what will run, or where it will connect, before it does', () => {
    expect(probeWarning(item())).toBe(
      'Esto ejecuta «npx -y @x/github» en tu equipo, como lo haría Claude Code. Se detiene en cuanto responde o en 45 segundos.',
    );
    expect(probeWarning(item({ detail: 'https://mcp.stripe.com', agent: 'gemini' }))).toContain(
      'conecta con https://mcp.stripe.com',
    );
  });

  it('says what it found', () => {
    const probe = (overrides: Partial<Probe>): Probe => ({
      ok: true,
      code: 'answers',
      server: null,
      tools: [],
      detail: null,
      ...overrides,
    });
    expect(probeText(probe({ server: 'github 1.2', tools: ['search', 'open'] }))).toBe(
      'Funciona (github 1.2). 2 herramientas: search, open.',
    );
    expect(probeText(probe({}))).toBe('Funciona. No ofrece herramientas.');
    const failed = probe({ ok: false, code: 'exited', detail: 'Error: missing key •••' });
    expect(probeText(failed)).toBe('Se cerró sin responder. Error: missing key •••');
    expect(probeLevel(failed)).toBe('danger');
    expect(probeLevel(probe({ ok: false, code: 'needs_login' }))).toBe('warning');
  });
});

describe('vulnPage', () => {
  it('links only what looks like an id', () => {
    expect(vulnPage('GHSA-35jh-r3h4-6jhm')).toBe(
      'https://osv.dev/vulnerability/GHSA-35jh-r3h4-6jhm',
    );
    expect(vulnPage('../x y')).toBeNull();
  });
});

describe('sameTarget', () => {
  it('tells scans of other projects or terminals apart', () => {
    expect(sameTarget(null, { projectId: null, session: 1 })).toBe(false);
    expect(sameTarget({ projectId: 'p', session: 1 }, { projectId: 'p', session: 1 })).toBe(true);
    expect(sameTarget({ projectId: 'p', session: 1 }, { projectId: 'p', session: 2 })).toBe(false);
  });
});
