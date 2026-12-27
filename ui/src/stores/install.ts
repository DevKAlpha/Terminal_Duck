import type { ToolStatus } from '../ipc';
import { pickDefaultShell, useSettings } from './settings';
import { useTabs } from './tabs';
import { useTools } from './tools';
import { tr } from '../i18n';

/**
 * Installs a missing tool in a tab of its own, with the default shell, so
 * the user sees every step. Takes the tool or its id. Does nothing when the
 * tool has no install command here.
 */
export function installTool(tool: ToolStatus | string): void {
  const found =
    typeof tool === 'string' ? useTools.getState().tools.find((item) => item.id === tool) : tool;
  if (!found?.install_command) return;
  const { config, shells } = useSettings.getState();
  const shell = config && pickDefaultShell(config, shells);
  if (!shell) return;
  useTabs.getState().open(shell, {
    title: tr(`Instalar ${found.name}`, `Install ${found.name}`),
    named: true,
    initialCommand: found.install_command,
    // An install is done once; it does not belong to a project.
    transient: true,
  });
}
