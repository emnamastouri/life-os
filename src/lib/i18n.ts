/**
 * The app speaks French and English. Each text is written in both languages where it is used: `tr('Tâche', 'Task')`.
 * The language is chosen per device and read once at start-up, so `tr` also works in constants; changing it reloads.
 */
export type Lang = 'fr' | 'en';

const KEY = 'lifeos:lang';

function readLang(): Lang {
  // No page in the unit tests.
  if (typeof document === 'undefined') return 'fr';
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'fr' || saved === 'en') return saved;
  } catch {
    // Storage is blocked: follow the browser.
  }
  return navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

export const lang: Lang = readLang();

/** For dates: English with day before month and a 24-hour clock, as in the rest of the app. */
export const locale = lang === 'fr' ? 'fr-FR' : 'en-GB';

export function tr<T>(fr: T, en: T): T {
  return lang === 'fr' ? fr : en;
}

export function setLang(value: Lang): void {
  if (value === lang) return;
  localStorage.setItem(KEY, value);
  location.reload();
}
