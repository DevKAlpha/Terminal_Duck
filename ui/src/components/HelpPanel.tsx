import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { openExternal } from '../ipc';
import { helpTopics } from '../stores/helpTopics';
import { keysText } from '../stores/shortcuts';
import { useShortcutKeys } from '../stores/keys';
import { HelpCommands } from './HelpCommands';
import { HelpLog } from './HelpLog';
import { useDiagnostics } from '../stores/diagnostics';
import { tr } from '../i18n';

/** The full guide, for what does not fit here. */
const README = 'https://github.com/DevKAlpha/Terminal_Duck#readme';
const README_EN = 'https://github.com/DevKAlpha/Terminal_Duck/blob/main/README.en.md';

interface HelpPanelProps {
  /** The version as people say it, for the title. */
  version: string;
  onClose: () => void;
  /** Opens the list of keyboard shortcuts (F1) in place of this panel. */
  onShowShortcuts: () => void;
  /** The terminal in use: whose project's skills and commands the guide lists. */
  activeId: number | null;
  /** Closes the guide and shows the «Extensiones» tab of the side panel. */
  onOpenExtensions: () => void;
  /** Closes the guide and shows what each version brought. */
  onShowNews: () => void;
  /** The topic to open on, by id; the first one without it. */
  initialTopic?: string;
}

/**
 * The guide of the app, over the window: what it is, what each tool does
 * and how far it goes. Topics on the left, the chosen one on the right.
 * Escape or a click outside closes it; the arrows move between topics.
 * The text comes from `stores/helpTopics`; the topic of commands adds what
 * was found on this machine (`HelpCommands`).
 */
export function HelpPanel({
  version,
  onClose,
  onShowShortcuts,
  activeId,
  onOpenExtensions,
  onShowNews,
  initialTopic,
}: HelpPanelProps) {
  const topics = helpTopics();
  const [current, setCurrent] = useState(() =>
    Math.max(
      0,
      topics.findIndex((item) => item.id === initialTopic),
    ),
  );
  const unseenFaults = useDiagnostics((state) => state.unseen);
  const keysOf = useShortcutKeys();
  const listRef = useRef<HTMLDivElement>(null);
  const topic = topics[current]!;

  // The keyboard goes into the panel, on the topic shown.
  useEffect(() => {
    listRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
  }, [current]);

  const onListKey = (event: KeyboardEvent) => {
    const last = topics.length - 1;
    const next =
      event.key === 'ArrowDown'
        ? Math.min(current + 1, last)
        : event.key === 'ArrowUp'
          ? Math.max(current - 1, 0)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    setCurrent(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-bg/80 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        // The app shortcuts and the terminal stay out of it.
        event.stopPropagation();
        onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        className="flex h-[min(36rem,calc(100dvh_-_2rem))] w-full max-w-4xl flex-col rounded border border-fg/20 bg-bg text-sm shadow-lg"
      >
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-fg/10 py-2 pr-2 pl-4">
          <h2 id="help-title" className="font-semibold">
            {tr('Ayuda de Terminal_Duck', 'Terminal_Duck help')}{' '}
            <span className="font-normal text-fg/60">v{version}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-fg/70 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
          >
            {tr('Cerrar (Esc)', 'Close (Esc)')}
          </button>
        </header>

        <div className="flex min-h-0 flex-1">
          <div
            ref={listRef}
            role="tablist"
            aria-orientation="vertical"
            aria-label={tr('Temas de la ayuda', 'Help topics')}
            onKeyDown={onListKey}
            className="w-56 shrink-0 space-y-0.5 overflow-y-auto border-r border-fg/10 p-2"
          >
            {topics.map((item, index) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`help-tab-${item.id}`}
                aria-selected={index === current}
                aria-controls="help-topic"
                // One stop for Tab; the arrows move inside the list.
                tabIndex={index === current ? 0 : -1}
                onClick={() => setCurrent(index)}
                className={`block w-full rounded px-2 py-1.5 text-left leading-snug outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  index === current ? 'bg-fg/10 text-fg' : 'text-fg/70 hover:bg-fg/5 hover:text-fg'
                }`}
              >
                {item.title}
                {item.id === 'log' && unseenFaults > 0 && (
                  <span className="ml-1.5 inline-block size-2 rounded-full bg-danger align-middle">
                    <span className="sr-only">
                      {tr(', con fallos nuevos', ', with new faults')}
                    </span>
                  </span>
                )}
              </button>
            ))}
          </div>

          <article
            id="help-topic"
            role="tabpanel"
            aria-labelledby={`help-tab-${topic.id}`}
            className="min-w-0 flex-1 overflow-y-auto p-4 select-text"
          >
            <h3 className="text-base font-semibold">{topic.title}</h3>
            <p className="mt-1 text-fg/75">{topic.summary}</p>
            <ul className="mt-4 space-y-2.5">
              {topic.items.map((item) => (
                <li key={item.text} className="flex items-baseline gap-3">
                  <span aria-hidden className="text-fg/40">
                    •
                  </span>
                  <span className="min-w-0 flex-1 text-fg/90">{item.text}</span>
                  {(item.shortcuts || item.keys) && (
                    <kbd className="shrink-0 rounded border border-fg/20 bg-fg/5 px-1.5 py-0.5 font-mono text-xs whitespace-nowrap">
                      {item.shortcuts?.map((id) => keysOf(id, true)).join(' / ') ??
                        (item.keys ? keysText(item.keys) : undefined)}
                    </kbd>
                  )}
                  {item.command && (
                    <code className="shrink-0 rounded border border-fg/20 bg-fg/5 px-1.5 py-0.5 font-mono text-xs whitespace-nowrap">
                      {item.command}
                    </code>
                  )}
                </li>
              ))}
            </ul>
            {topic.id === 'commands' && (
              <HelpCommands activeId={activeId} onOpenExtensions={onOpenExtensions} />
            )}
            {topic.id === 'log' && <HelpLog />}
          </article>
        </div>

        <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-fg/10 px-4 py-2">
          <button
            type="button"
            onClick={onShowShortcuts}
            className="rounded px-2 py-1 text-fg/80 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
          >
            {tr('Atajos de teclado (', 'Keyboard shortcuts (')}
            {keysOf('help', true)})
          </button>
          <button
            type="button"
            onClick={onShowNews}
            className="rounded px-2 py-1 text-fg/80 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
          >
            {tr('Novedades', "What's new")}
          </button>
          <button
            type="button"
            onClick={() => void openExternal(tr(README, README_EN))}
            className="rounded px-2 py-1 text-fg/80 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
          >
            {tr('Guía completa en GitHub', 'Full guide on GitHub')}
          </button>
        </footer>
      </section>
    </div>
  );
}
