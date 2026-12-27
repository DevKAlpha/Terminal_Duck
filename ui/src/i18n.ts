import { create } from 'zustand';

/**
 * The language of the window: Spanish or English.
 *
 * Every text has its English next to its Spanish, where it is used:
 * `tr('Cerrar', 'Close')`. Long texts (the guide, the news, the help of
 * the commands) live in data files with one part per language and a test
 * that both have the same shape.
 *
 * The language is `language` in the configuration file. Until the user
 * picks one, the window speaks the language of the system, and the first
 * start asks (see `LanguagePicker`). A change applies at once: the window
 * draws itself again, and nothing restarts.
 */
export type Lang = 'es' | 'en';

export const LANGS: Lang[] = ['es', 'en'];

/** The name of each language, in itself. */
export const LANG_NAMES: Record<Lang, string> = { es: 'Español', en: 'English' };

/** Spanish for any kind of Spanish (`es-MX`), English for the rest. */
export const langOf = (tag: string | null | undefined): Lang =>
  tag?.trim().toLowerCase().startsWith('es') ? 'es' : 'en';

interface LangState {
  /** The language the window speaks. */
  lang: Lang;
  /** The language of the system: the one spoken until the user picks one. */
  system: Lang;
  /** Whether the user picked it (`language` in the configuration file). */
  picked: boolean;
  /** Speaks `picked`, or the language of the system without one. */
  follow: (picked: Lang | null | undefined, system?: Lang) => void;
}

const fromBrowser = langOf(globalThis.navigator?.language);

export const useLang = create<LangState>((set, get) => ({
  lang: fromBrowser,
  system: fromBrowser,
  picked: false,
  follow: (picked, system = get().system) => {
    const lang = picked ?? system;
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
    set({ lang, system, picked: picked != null });
  },
}));

/** The language in use now. */
export const currentLang = (): Lang => useLang.getState().lang;

/** Whether the window speaks English now. */
export const isEn = (): boolean => currentLang() === 'en';

/**
 * The Spanish or the English of a text, by the language in use. Also for
 * anything else that has a version per language: `tr(['a'], ['b'])`.
 */
export function tr<T>(es: T, en: T): T {
  return isEn() ? en : es;
}

/** The part of `pair` in the language in use. */
export const pick = <T>(pair: Record<Lang, T>): T => pair[currentLang()];

/** The locale for dates, times and numbers. */
export const locale = (): string => (isEn() ? 'en-US' : 'es');

/**
 * A component that shows texts and is not drawn again with the window
 * (a memo, a portal): it draws itself again when the language changes.
 */
export const useLangNow = (): Lang => useLang((state) => state.lang);
