import { useLang } from './i18n';

// The tests read the Spanish texts, whatever the language of the machine
// that runs them. The English ones are read inside `withLang('en', …)`.
useLang.getState().follow('es', 'es');
