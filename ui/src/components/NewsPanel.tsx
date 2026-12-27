import { useEffect, useRef } from 'react';
import { helpTopics } from '../stores/helpTopics';
import { useShortcutKeys } from '../stores/keys';
import { countKinds, countText, kindText, type Change, type Release } from '../stores/releaseNotes';
import { panelTextSize } from '../stores/settings';
import { displayVersion } from '../stores/update';
import { tr } from '../i18n';

interface NewsPanelProps {
  /** The versions to tell about, newest first. */
  releases: Release[];
  onClose: () => void;
  /** Closes the news and opens the guide on a topic. */
  onOpenTopic: (topicId: string) => void;
  fontFamily?: string;
  fontSize?: number;
}

/** The mark of each kind of change, in the place of the icon of a menu item. */
const MARK: Record<Change['kind'], string> = { added: '+', changed: '↻', fixed: '✓' };

/** The colour of the word that says the kind: new things stand out. */
const KIND_CLASS: Record<Change['kind'], string> = {
  added: 'border-accent/40 text-accent',
  changed: 'border-fg/25 text-fg/70',
  fixed: 'border-caution/40 text-caution',
};

const KEY_CLASS =
  'shrink-0 rounded border border-fg/20 bg-fg/5 px-1.5 py-0.5 font-mono text-xs whitespace-nowrap';

/**
 * What a new version brings, over the window, the first time the user opens
 * it, and from the guide at any time. Drawn like the menus of the app: the
 * letter of the look, groups with a small title over a thin line, and a
 * mark in the accent colour before each change. Escape, «Entendido» or a
 * click outside close it.
 */
export function NewsPanel({
  releases,
  onClose,
  onOpenTopic,
  fontFamily,
  fontSize,
}: NewsPanelProps) {
  const keysOf = useShortcutKeys();
  const closeRef = useRef<HTMLButtonElement>(null);
  const newest = releases[0];

  // The keyboard leaves the terminal: what is typed now is for this window.
  // A terminal that starts behind it, as on opening the app, must not take
  // the keyboard back while the window is up. Another window over this one
  // (the question on closing) keeps it.
  useEffect(() => {
    closeRef.current?.focus();
    const keep = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('[role="dialog"]')) return;
      closeRef.current?.focus();
    };
    document.addEventListener('focusin', keep);
    return () => document.removeEventListener('focusin', keep);
  }, []);

  if (!newest) return null;
  const counts = releases.map(countKinds).reduce((all, one) => ({
    added: all.added + one.added,
    changed: all.changed + one.changed,
    fixed: all.fixed + one.fixed,
  }));
  const topicTitle = (id: string) => helpTopics().find((topic) => topic.id === id)?.title;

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
        aria-labelledby="news-title"
        aria-describedby="news-summary"
        style={
          fontFamily && fontSize ? { fontFamily, fontSize: panelTextSize(fontSize) } : undefined
        }
        className="flex h-[min(40rem,calc(100dvh_-_2rem))] w-full max-w-3xl flex-col rounded-lg border border-fg/15 bg-bg text-sm text-fg shadow-xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-fg/10 py-2 pr-2 pl-4">
          <div className="min-w-0">
            <h2 id="news-title" className="font-semibold">
              {tr('Novedades de Terminal_Duck', "What's new in Terminal_Duck")}{' '}
              <span className="font-normal text-fg/60">v{displayVersion(newest.version)}</span>
            </h2>
            <p className="text-fg/60">{countText(counts)}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="shrink-0 rounded px-2 py-1 text-fg/70 outline-none hover:bg-fg/10 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent"
          >
            {tr('Cerrar (Esc)', 'Close (Esc)')}
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-1 select-text">
          {releases.map((release, index) => (
            <article
              key={release.version}
              aria-label={tr(
                `Versión ${displayVersion(release.version)}`,
                `Version ${displayVersion(release.version)}`,
              )}
              className={index > 0 ? 'mt-2 border-t-2 border-fg/15 pt-2' : undefined}
            >
              {releases.length > 1 && (
                <h3 className="px-2.5 pt-1 text-base font-semibold">
                  {tr('Versión', 'Version')} {displayVersion(release.version)}
                </h3>
              )}
              <p
                id={index === 0 ? 'news-summary' : undefined}
                className="px-2.5 py-2 leading-relaxed text-fg/85"
              >
                {release.summary}
              </p>

              {release.upgrade.length > 0 && (
                <div
                  role="group"
                  aria-labelledby={`news-upgrade-${release.version}`}
                  className="mt-1 border-t border-fg/10 pt-1"
                >
                  <h4
                    id={`news-upgrade-${release.version}`}
                    className="px-2.5 pt-1 pb-0.5 text-xs font-semibold tracking-wide text-fg/55"
                  >
                    {tr(
                      'Si vienes de la versión anterior',
                      'If you come from the previous version',
                    )}
                  </h4>
                  <ul>
                    {release.upgrade.map((line) => (
                      <li key={line} className="flex gap-2 rounded-md px-2.5 py-1">
                        <span aria-hidden className="w-[1em] shrink-0 text-caution">
                          !
                        </span>
                        <span className="min-w-0 flex-1 leading-relaxed text-fg/85">{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {release.sections.map((section) => {
                const sectionId = `news-${release.version}-${section.title}`;
                return (
                  <div
                    key={section.title}
                    role="group"
                    aria-labelledby={sectionId}
                    className="mt-1 border-t border-fg/10 pt-1"
                  >
                    <h4
                      id={sectionId}
                      className="px-2.5 pt-1 pb-0.5 text-xs font-semibold tracking-wide text-fg/55"
                    >
                      {section.title}
                    </h4>
                    <ul>
                      {section.changes.map((change) => {
                        const keys = change.shortcuts
                          ?.map((id) => keysOf(id, true))
                          .filter(Boolean)
                          .join(' / ');
                        const topic = change.topic ? topicTitle(change.topic) : undefined;
                        return (
                          <li
                            key={change.title}
                            className="flex gap-2 rounded-md px-2.5 py-1.5 hover:bg-fg/5"
                          >
                            <span aria-hidden className="w-[1em] shrink-0 text-accent">
                              {MARK[change.kind]}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                                <span className="font-semibold">{change.title}</span>
                                <span
                                  className={`rounded border px-1 text-xs ${KIND_CLASS[change.kind]}`}
                                >
                                  {kindText(change.kind)}
                                </span>
                                {(keys || change.keys) && (
                                  <kbd className={KEY_CLASS}>{keys || change.keys}</kbd>
                                )}
                              </div>
                              <p className="mt-0.5 leading-relaxed text-fg/75">{change.text}</p>
                              {change.config && (
                                <pre
                                  aria-label={tr(
                                    'En el archivo de configuración',
                                    'In the settings file',
                                  )}
                                  className="mt-1 w-fit max-w-full overflow-x-auto rounded border border-fg/15 bg-fg/5 px-2 py-1 font-mono text-xs text-fg/80"
                                >
                                  {change.config}
                                </pre>
                              )}
                              {topic && (
                                <button
                                  type="button"
                                  onClick={() => onOpenTopic(change.topic!)}
                                  className="mt-1 rounded text-accent outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent"
                                >
                                  {tr('Más en la ayuda: «', 'More in the help: «')}
                                  {topic}»
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </article>
          ))}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-fg/10 py-2 pr-2 pl-4">
          <p className="text-fg/60">
            {tr(
              'Para volver a verlas: ayuda (?), «Novedades».',
              "To see them again: help (?), «What's new».",
            )}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-accent/15 px-3 py-1 font-semibold text-fg outline-none hover:bg-accent/25 focus-visible:ring-2 focus-visible:ring-accent"
          >
            {tr('Entendido', 'Got it')}
          </button>
        </footer>
      </section>
    </div>
  );
}
