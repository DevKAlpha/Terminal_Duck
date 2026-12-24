import { beforeEach, describe, expect, it } from 'vitest';
import { chosenName, cleanTask, fillTitle, tabName, useActivity } from './tabNames';

const parts = (over: Partial<Parameters<typeof fillTitle>[1]> = {}) => ({
  shell: 'Windows PowerShell',
  agent: null,
  task: null,
  command: null,
  ...over,
});

describe('cleanTask', () => {
  it('takes the marks in front of Claude Code titles away', () => {
    expect(cleanTask('✳ Arreglar el login', 'claude')).toBe('Arreglar el login');
    expect(cleanTask('⠂ Revisar las pruebas', 'claude')).toBe('Revisar las pruebas');
  });

  it('only the agent name, or nothing, is no task', () => {
    expect(cleanTask('✳ Claude Code', 'claude')).toBeNull();
    expect(cleanTask('   ', 'claude')).toBeNull();
    expect(cleanTask('Gemini - Terminal_Duck', 'gemini')).toBe('Terminal_Duck');
  });

  it('drops control characters and cuts a long task', () => {
    expect(cleanTask('Tarea\x07 con\tcampana', 'codex')).toBe('Tarea con campana');
    const long = cleanTask('a'.repeat(100), 'claude')!;
    expect([...long]).toHaveLength(60);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('fillTitle', () => {
  it('{tarea}: the task of the agent, else its name', () => {
    const agent = parts({ agent: 'Claude Code', command: 'claude --model haiku' });
    expect(fillTitle('{tarea}', { ...agent, task: 'Arreglar el login' })).toBe('Arreglar el login');
    expect(fillTitle('{tarea}', agent)).toBe('Claude Code');
  });

  it('{tarea} without an agent: the command at work, else the shell', () => {
    expect(fillTitle('{tarea}', parts({ command: 'npm run dev' }))).toBe('npm run dev');
    expect(fillTitle('{tarea}', parts())).toBe('Windows PowerShell');
  });

  it('an empty gap takes one separator next to it away', () => {
    expect(fillTitle('{agente}: {tarea}', parts({ command: 'npm run dev' }))).toBe('npm run dev');
    expect(fillTitle('{shell} · {comando}', parts())).toBe('Windows PowerShell');
    expect(fillTitle('{shell} · {comando} · {agente}', parts({ command: 'cargo test' }))).toBe(
      'Windows PowerShell · cargo test',
    );
    expect(
      fillTitle('{agente}: {tarea}', parts({ agent: 'Codex', task: 'Subir la versión' })),
    ).toBe('Codex: Subir la versión');
  });

  it('separators inside a command stay', () => {
    expect(fillTitle('{comando}', parts({ command: 'git log -- src/a.ts' }))).toBe(
      'git log -- src/a.ts',
    );
  });

  it('unknown gaps stay, and an empty name falls back to the shell', () => {
    expect(fillTitle('{otra} {tarea}', parts())).toBe('{otra} Windows PowerShell');
    expect(fillTitle('{agente}', parts())).toBe('Windows PowerShell');
    expect(fillTitle('{TAREA}', parts({ command: 'ls' }))).toBe('ls');
  });

  it('{shell} names it as before', () => {
    expect(fillTitle('{shell}', parts({ command: 'npm run dev' }))).toBe('Windows PowerShell');
  });

  it('cuts a long command', () => {
    const name = fillTitle('{comando}', parts({ command: `echo ${'x'.repeat(100)}` }));
    expect([...name]).toHaveLength(60);
  });
});

describe('chosenName and tabName', () => {
  const options = {
    template: '{tarea}',
    shellName: 'Windows PowerShell',
    agent: null,
    activity: { command: 'npm run dev', task: null },
  };

  it('a name the user chose wins over what the terminal does', () => {
    const tab = { title: 'Servidor', named: true };
    expect(tabName(tab, options)).toBe('Servidor');
  });

  it('a tab nobody named shows what it does', () => {
    expect(tabName({ title: 'Windows PowerShell', named: false }, options)).toBe('npm run dev');
    expect(
      tabName(
        { title: 'Claude Code', named: false },
        { ...options, agent: 'claude', activity: { command: 'claude', task: 'Arreglar el login' } },
      ),
    ).toBe('Arreglar el login');
  });

  it('files of earlier versions: a tab still called after its shell or an agent was not named', () => {
    expect(chosenName({ title: 'Windows PowerShell' }, 'Windows PowerShell')).toBe(false);
    expect(chosenName({ title: 'Claude Code' }, 'Windows PowerShell')).toBe(false);
    expect(chosenName({ title: 'Mi servidor' }, 'Windows PowerShell')).toBe(true);
  });

  it('an empty template is the default one', () => {
    expect(tabName({ title: 'Git Bash', named: false }, { ...options, template: '' })).toBe(
      'npm run dev',
    );
  });
});

describe('useActivity', () => {
  beforeEach(() => useActivity.setState({ byTab: {} }));

  it('a new command has no task yet, and the same one keeps its task', () => {
    const store = useActivity.getState();
    store.setCommand(1, 'claude');
    store.setTask(1, 'Arreglar el login');
    store.setCommand(1, 'claude');
    expect(useActivity.getState().byTab[1]).toEqual({
      command: 'claude',
      task: 'Arreglar el login',
    });
    store.setCommand(1, null);
    expect(useActivity.getState().byTab[1]).toEqual({ command: null, task: null });
  });

  it('forgets a closed terminal', () => {
    useActivity.getState().setCommand(2, 'ls');
    useActivity.getState().forget(2);
    expect(useActivity.getState().byTab[2]).toBeUndefined();
  });
});
