/**
 * Tips about what an AI agent prints, for the line under the terminal.
 *
 * Agents fold long output to fit the screen and say so in a word or two
 * ("ctrl+o to expand", "… +70 lines", "↑ 66 more lines"). A user who does not know the
 * agent cannot tell how to see the rest. Pure functions: the terminal only
 * passes the text the agent printed.
 */
import type { Hint } from './guide';
import { programOf } from './working';

/**
 * What to say about `printed`, text the program `command` printed, or
 * `null` when there is nothing to explain.
 */
export function agentTip(command: string | null, printed: string): Hint | null {
  if (!command || programOf(command) !== 'claude') return null;
  // A preview cut to fit the window: no key brings the rest, more rows do.
  if (/\d+ lines hidden/.test(printed)) {
    return {
      tone: 'info',
      subject: 'F11',
      text: 'Claude Code recortó la vista previa para que quepa en la ventana. Para ver más líneas: F11 (pantalla completa) o Ctrl - (letra más pequeña).',
    };
  }
  // The rest of a preview, above it in Claude Code's own view.
  if (/↑ ?\d+ more lines?/.test(printed)) {
    return {
      tone: 'info',
      subject: 'Re Pág',
      text: 'El resto del cambio está arriba: un clic en «↑ … more lines» o Re Pág lo muestra, y Ctrl+Fin vuelve a la pregunta.',
    };
  }
  // Output Claude folded away: its own key shows it.
  if (/ctrl\+o/i.test(printed) || /…\s?\+\d+ lines?/.test(printed)) {
    return {
      tone: 'info',
      subject: 'Ctrl+O',
      text: 'Claude Code ocultó líneas: un clic en la marca o Ctrl+O las muestra todas, y Ctrl+O otra vez vuelve a la conversación.',
    };
  }
  return null;
}
