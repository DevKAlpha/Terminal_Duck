import { describe, expect, it } from 'vitest';
import {
  decide,
  guardOf,
  insideProject,
  parseRules,
  proposeRule,
  rejectionMessage,
} from './autopilot';
import type { PermissionAction, PermissionRequest } from './permissions';

const CWD = 'C:\\proyectos\\web';

const ask = (action: PermissionAction, target: string): PermissionRequest => ({
  program: 'claude',
  agent: 'Claude Code',
  action,
  target,
  question: 'Do you want to proceed?',
  keys: { accept: '1', reject: '4' },
  id: `${action}|${target}`,
});

const RULES = `# Reglas

Texto que explica las reglas: no es una regla.

## Permitir

- editar: src/**/*.css
- crear: \`src/**/*.css\`
- comando: npm test
- comando: npm run *
- web: docs.python.org
- borrar: tmp/*

## Rechazar

- comando: git push*
- borrar: **

## Preguntar

- editar: src/config.css
- comando: npm run deploy
`;

const { rules } = parseRules(RULES);

describe('parseRules', () => {
  it('reads one rule per item, in its section, with its line', () => {
    expect(rules).toHaveLength(10);
    expect(rules[0]).toMatchObject({
      section: 'allow',
      action: 'editar',
      pattern: 'src/**/*.css',
      line: 7,
    });
    expect(rules[1]!.pattern).toBe('src/**/*.css');
    expect(rules.find((rule) => rule.pattern === 'git push*')!.section).toBe('deny');
  });

  it('reports a line that is not a rule, with its number, and skips it', () => {
    const parsed = parseRules('## Permitir\n- ejecutar: npm test\n- editar:\n- leer: docs/**\n');

    expect(parsed.rules.map((rule) => rule.text)).toEqual(['leer: docs/**']);
    expect(parsed.errors.map((error) => error.line)).toEqual([2, 3]);
  });

  it('knows the sections without accents, in any case, or in English', () => {
    expect(
      parseRules('## PERMITIR\n- leer: a\n## deny\n- leer: b\n').rules.map((r) => r.section),
    ).toEqual(['allow', 'deny']);
  });
});

describe('decide', () => {
  it('accepts what a rule allows, relative to the project folder', () => {
    expect(decide(ask('editar', 'src\\styles\\site.css'), rules, CWD).verdict).toBe('allow');
    expect(decide(ask('editar', 'C:/proyectos/web/src/app.css'), rules, CWD).verdict).toBe('allow');
    expect(decide(ask('comando', 'npm test'), rules, CWD).verdict).toBe('allow');
    expect(decide(ask('web', 'https://docs.python.org/3/library'), rules, CWD).verdict).toBe(
      'allow',
    );
  });

  it('lets «Rechazar» win and says which rule', () => {
    const decision = decide(ask('comando', 'git push origin main'), rules, CWD);

    expect(decision.verdict).toBe('deny');
    expect(decision.reason).toContain('git push*');
    // "borrar: tmp/*" allows it, but "borrar: **" says no.
    expect(decide(ask('borrar', 'tmp/a.log'), rules, CWD).verdict).toBe('deny');
  });

  it('lets the most concrete rule win between «Permitir» and «Preguntar»', () => {
    expect(decide(ask('editar', 'src/config.css'), rules, CWD).verdict).toBe('ask');
    expect(decide(ask('comando', 'npm run deploy'), rules, CWD).verdict).toBe('ask');
    expect(decide(ask('comando', 'npm run lint'), rules, CWD).verdict).toBe('allow');
  });

  it('asks what no rule covers', () => {
    const decision = decide(ask('editar', 'README.md'), rules, CWD);

    expect(decision).toMatchObject({
      verdict: 'ask',
      rule: null,
      reason: 'ninguna regla lo cubre',
    });
  });

  it('always asks outside the project, about credentials and before destructive commands', () => {
    const anything = parseRules('## Permitir\n- editar: **\n- borrar: **\n- comando: *\n').rules;

    for (const request of [
      ask('editar', 'C:/Windows/system.ini'),
      ask('editar', '../otro/app.css'),
      ask('editar', '.env'),
      ask('comando', 'rm -rf build'),
      ask('comando', 'git push --force'),
      ask('comando', 'git reset --hard HEAD~1'),
      ask('comando', 'Remove-Item dist -Recurse -Force'),
      ask('comando', 'cat C:/Users/ana/.ssh/id_rsa'),
      ask('comando', 'cp a.txt D:/copia/a.txt'),
    ]) {
      const decision = decide(request, anything, CWD);
      expect(decision.verdict, request.target).toBe('ask');
      expect(decision.reason, request.target).toMatch(/^límite de seguridad/);
    }
    // Inside the project, the same rules do answer.
    expect(
      decide(ask('comando', 'mkdir -p "C:/proyectos/web/styles"'), anything, CWD).verdict,
    ).toBe('allow');
  });

  it('asks about requests it cannot read', () => {
    expect(decide({ ...ask('comando', 'x'), action: 'otro' }, rules, CWD).verdict).toBe('ask');
  });
});

describe('the helpers', () => {
  it('places paths inside the project, or says they are outside', () => {
    expect(insideProject('src\\a.css', CWD)).toBe('src/a.css');
    expect(insideProject('C:\\proyectos\\web\\src\\a.css', CWD)).toBe('src/a.css');
    expect(insideProject('C:\\proyectos\\otra\\a.css', CWD)).toBeNull();
    expect(insideProject('src/../../a.css', CWD)).toBeNull();
    expect(insideProject('~/a.css', CWD)).toBeNull();
  });

  it('reads relative paths from the folder the agent works in', () => {
    const src = `${CWD}\\src`;

    expect(insideProject('app.css', CWD, src)).toBe('src/app.css');
    expect(insideProject('..\\ui\\src\\vacio.txt', CWD, src)).toBe('ui/src/vacio.txt');
    expect(insideProject('./a/../b.css', CWD, src)).toBe('src/b.css');
    expect(insideProject('..\\..\\otra\\a.css', CWD, src)).toBeNull();
    expect(insideProject('a.css', CWD, 'C:\\proyectos')).toBeNull();
    expect(insideProject('C:\\proyectos\\web\\b.css', CWD, src)).toBe('b.css');
  });

  it('decides from the project folder when the agent went into a subfolder', () => {
    const rules = parseRules(RULES).rules;
    const src = `${CWD}\\src`;

    expect(decide(ask('editar', 'app.css'), rules, CWD, src).verdict).toBe('allow');
    expect(guardOf(ask('crear', '..\\ui\\nuevo.txt'), CWD, src)).toBeNull();
    expect(proposeRule(ask('editar', 'app.ts'), CWD, src)).toBe('editar: src/app.ts');
    // From a folder outside the project, its relative paths are outside too.
    expect(decide(ask('editar', 'src/a.css'), rules, CWD, 'C:\\otra').reason).toBe(
      'límite de seguridad: está fuera de la carpeta del proyecto',
    );
  });

  it('proposes the most concrete rule: the file or the command itself', () => {
    expect(proposeRule(ask('crear', 'C:/proyectos/web/src/nuevo.css'), CWD)).toBe(
      'crear: src/nuevo.css',
    );
    expect(proposeRule(ask('comando', 'npm run build'), CWD)).toBe('comando: npm run build');
    expect(proposeRule(ask('web', 'https://example.com/a?b'), CWD)).toBe('web: example.com');
    expect(proposeRule(ask('editar', 'C:/fuera/a.css'), CWD)).toBeNull();
  });

  it('guards nothing that the rules may answer', () => {
    expect(guardOf(ask('editar', 'src/a.css'), CWD)).toBeNull();
    expect(guardOf(ask('comando', 'npm test 2> /dev/null'), CWD)).toBeNull();
  });

  it('tells the agent which rule said no', () => {
    const decision = decide(ask('comando', 'git push'), rules, CWD);

    expect(rejectionMessage(decision)).toContain('«comando: git push*»');
  });
});

describe('tools of DuckBord', () => {
  const ask = (target: string): PermissionRequest => ({
    program: 'claude',
    agent: 'Claude Code',
    action: 'duckbord',
    target,
    question: 'Do you want to proceed?',
    keys: { accept: '1', reject: '3' },
    id: target,
  });
  const { rules, errors } = parseRules(
    '## Permitir\n- duckbord: *\n- leer: **\n## Preguntar\n- duckbord: cards_edit\n',
  );

  it('are answered by their own rules', () => {
    expect(errors).toEqual([]);
    expect(decide(ask('board_read'), rules, 'C:/lab').verdict).toBe('allow');
    expect(decide(ask('cards_edit'), rules, 'C:/lab').verdict).toBe('ask');
    expect(proposeRule(ask('board_read'), 'C:/lab')).toBe('duckbord: board_read');
  });

  it('always ask what others will see, or what takes a board away', () => {
    for (const tool of ['services_use', 'board_delete_request', 'board_archive_request'])
      expect(decide(ask(tool), rules, 'C:/lab').verdict).toBe('ask');
  });
});
