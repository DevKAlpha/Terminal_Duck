import { beforeEach, describe, expect, it } from 'vitest';
import { tabFolder, usePlaces } from './places';

const at = (path: string, label = path) => ({ path, label });

describe('tabFolder', () => {
  const project = 'C:\\xampp\\htdocs\\xampp\\Terminal_Duck';

  it('writes a folder of the project from the project', () => {
    expect(tabFolder(at(`${project}\\ui\\src`), project)).toBe('ui/src');
    expect(tabFolder(at('c:\\XAMPP\\htdocs\\xampp\\terminal_duck\\ui'), project)).toBe('ui');
    expect(tabFolder(at('/home/ana/app/src/lib'), '/home/ana/app/')).toBe('src/lib');
  });

  it('names the folder of the project by its name', () => {
    expect(tabFolder(at(project), project)).toBe('Terminal_Duck');
    expect(tabFolder(at(`${project}\\`), `${project}\\`)).toBe('Terminal_Duck');
    expect(tabFolder(at('/home/ana/app'), '/home/ana/app')).toBe('app');
  });

  it('writes a folder outside the project as the bar does', () => {
    expect(tabFolder(at('C:\\Users\\ana\\Descargas', '~\\Descargas'), project)).toBe('~/Descargas');
    expect(tabFolder(at(`${project}2\\src`), project)).toBe(`${project}2\\src`);
    expect(tabFolder(at('D:\\otro', 'D:\\otro'), null)).toBe('D:\\otro');
    expect(tabFolder(at('C:\\Users\\ana', '~'), null)).toBe('~');
  });

  it('is nothing while the folder is not known', () => {
    expect(tabFolder(null, project)).toBeNull();
  });
});

describe('usePlaces', () => {
  beforeEach(() => usePlaces.setState({ byTab: {} }));

  it('keeps where each terminal works, and changes only when it moves', () => {
    const { set } = usePlaces.getState();
    set(1, at('C:\\app'));
    const first = usePlaces.getState().byTab;
    set(1, at('C:\\app'));
    expect(usePlaces.getState().byTab).toBe(first);
    set(1, at('C:\\app\\src'));
    expect(usePlaces.getState().byTab[1]?.path).toBe('C:\\app\\src');
    set(1, null);
    expect(usePlaces.getState().byTab).toEqual({});
  });
});
