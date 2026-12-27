import type { IDisposable, ILink, Terminal } from '@xterm/xterm';
import { foldedLinks, type FoldedLink } from '../stores/folded';
import { rowText } from './pathLinks';
import { tr } from '../i18n';

export interface FoldedLinksOptions {
  /** Whether the program on screen folds its output this way (Claude Code). */
  active: () => boolean;
  /** Whether a click should open the link (see `opensLink`). */
  follows: (event: MouseEvent) => boolean;
  /** Shows what the mark folded away. */
  open: (kind: FoldedLink['kind']) => void;
  /** Where the tooltip goes while the pointer rests on a mark. */
  host: HTMLElement;
}

const TIPS: Record<FoldedLink['kind'], string> = {
  expand: tr('Clic: mostrar todo (Ctrl+O)', 'Click: show everything (Ctrl+O)'),
  above: tr(
    'Clic: ver lo de arriba (Re Pág). Ctrl+Fin vuelve a la pregunta',
    'Click: see what is above (Page Up). Ctrl+End goes back to the question',
  ),
};

/**
 * Makes the marks of what an agent folded clickable: «… +70 lines» and
 * «(ctrl+o to expand)» show it all, «↑ 66 more lines» shows the rest of the
 * change it asks for. Neither answers anything.
 */
export function attachFoldedLinks(term: Terminal, options: FoldedLinksOptions): IDisposable {
  return term.registerLinkProvider({
    provideLinks(y, callback) {
      const line = options.active() ? term.buffer.active.getLine(y - 1) : undefined;
      if (!line) return callback(undefined);
      const { text, columns } = rowText(line, term.cols);
      const links = foldedLinks(text).map((link): ILink => ({
        // xterm.js counts columns and rows from 1, both ends included.
        range: {
          start: { x: columns[link.start]![0] + 1, y },
          end: { x: columns[link.end - 1]![1] + 1, y },
        },
        text: text.slice(link.start, link.end),
        decorations: { underline: true, pointerCursor: true },
        activate: (event) => {
          if (options.follows(event)) options.open(link.kind);
        },
        hover: () => {
          options.host.title = TIPS[link.kind];
        },
        leave: () => {
          options.host.title = '';
        },
      }));
      callback(links.length > 0 ? links : undefined);
    },
  });
}
