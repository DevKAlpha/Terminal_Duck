import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { LANG_NAMES, type Lang } from '../i18n';

interface LanguagePickerProps {
  /** The language of the system: it comes first and has the keyboard. */
  system: Lang;
  /** The language chosen: the window speaks it at once, and it is saved. */
  onPick: (lang: Lang) => void;
  /** The letter of the look, like the sidebar. */
  font?: CSSProperties;
}

const choice =
  'flex w-full items-baseline justify-between gap-3 rounded-lg border border-fg/15 px-4 py-2 text-left outline-none hover:border-fg/40 hover:bg-fg/10 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent';

/** What each choice says under its name, in its own language. */
const NOTE: Record<Lang, string> = {
  es: 'La terminal, la ayuda y los avisos en español.',
  en: 'The terminal, the help and the notices in English.',
};

/**
 * The first time the terminal opens, and the first time after an update
 * from a version that never asked: which language it speaks. It asks in
 * both, over the window. The answer is written in the configuration file
 * (`language`); «Idioma», in the sidebar, changes it later.
 *
 * Keyboard: the language of the system has the focus; the arrows move;
 * Enter chooses. There is no way around it: one key press answers.
 */
export function LanguagePicker({ system, onPick, font }: LanguagePickerProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const order: Lang[] = system === 'en' ? ['en', 'es'] : ['es', 'en'];

  // The keyboard stays here while the question is up, as in the news: a
  // terminal that starts behind it must not take it.
  useEffect(() => {
    const first = () => listRef.current?.querySelector('button')?.focus();
    first();
    const keep = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target && listRef.current?.contains(target)) return;
      first();
    };
    document.addEventListener('focusin', keep);
    return () => document.removeEventListener('focusin', keep);
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    // The app shortcuts and the terminal stay out of it.
    event.stopPropagation();
    const step =
      event.key === 'ArrowDown' || event.key === 'Tab' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const buttons = [...(listRef.current?.querySelectorAll('button') ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-bg/80 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="language-picker-title"
        onKeyDown={onKeyDown}
        style={font}
        className="w-full max-w-md rounded-xl border border-fg/15 bg-bg p-5 text-fg shadow-lg"
      >
        <h2 id="language-picker-title" className="text-[1.15em] font-semibold">
          {system === 'en'
            ? 'Choose your language · Elige el idioma'
            : 'Elige el idioma · Choose your language'}
        </h2>
        <p className="mt-1 text-[0.9em] text-fg/65">
          {system === 'en'
            ? 'You can change it any time in «Language», in the sidebar.'
            : 'Lo cambias cuando quieras en «Idioma», en la barra lateral.'}
        </p>
        <div ref={listRef} className="mt-4 space-y-2">
          {order.map((lang) => (
            <button
              key={lang}
              type="button"
              lang={lang}
              onClick={() => onPick(lang)}
              className={choice}
            >
              <span className="font-semibold">{LANG_NAMES[lang]}</span>
              <span className="text-[0.85em] text-fg/60">{NOTE[lang]}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
