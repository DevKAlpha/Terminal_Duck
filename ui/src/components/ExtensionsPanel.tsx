import { useEffect, useRef } from 'react';
import type { ScanTarget } from '../stores/extensions';
import { ExtensionsView } from './ExtensionsView';
import { tr } from '../i18n';

interface ExtensionsPanelProps extends ScanTarget {
  onClose: () => void;
}

/**
 * The extensions of the agents, over the window, with the switch «Agents»
 * (the browsers and the other terminals for them): opened from «Settings»
 * in the sidebar, or from the help. It reads files only on opening; the
 * probes of MCP servers and of known vulnerabilities wait for their button.
 */
export function ExtensionsPanel({ projectId, session, onClose }: ExtensionsPanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="extensions-title"
        className="flex h-full max-h-[48rem] w-full max-w-3xl flex-col rounded border border-fg/20 bg-bg text-sm shadow-lg"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-fg/10 py-2 pr-2 pl-4">
          <h2 id="extensions-title" className="min-w-0 flex-1 truncate font-semibold">
            {tr('Extensiones', 'Extensions')}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-fg/70 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
          >
            {tr('Cerrar (Esc)', 'Close (Esc)')}
          </button>
        </header>
        <ExtensionsView projectId={projectId} session={session} />
      </section>
    </div>
  );
}
