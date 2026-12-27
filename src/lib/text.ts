import { lang } from './i18n';

/** Lower case without accents, nor the vowel signs and stretching of Arabic, to compare and search. */
export function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u0640\u064b-\u065f\u0670]/g, '')
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .trim();
}

/** Different non-empty words, the most recent spelling of each, for suggestions. */
export function distinct(words: string[]): string[] {
  const seen = new Map<string, string>();
  for (const word of words) if (word.trim() && !seen.has(plain(word))) seen.set(plain(word), word.trim());
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** Arabic is often typed without the dots of a final letter. */
const loose = (text: string): string => plain(text).replace(/ى/g, 'ي').replace(/ة/g, 'ه');

export function matches(query: string, ...texts: string[]): boolean {
  const haystack = loose(texts.join(' '));
  return loose(query)
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

/** "0 tâche", "1 tâche", "3 tâches"; "0 tasks", "1 task", "3 tasks" */
export function count(n: number, one: string, many = `${one}s`): string {
  const isOne = lang === 'fr' ? Math.abs(n) < 2 : n === 1;
  return `${n} ${isOne ? one : many}`;
}

/**
 * Read "12,5", "1 250", "12.500" or "1,250.5" typed by hand. Null when it is not a positive amount.
 * A comma alone is a decimal comma in both languages: this is how prices are written in Tunisia.
 */
export function parseAmount(text: string): number | null {
  const digits = text.replace(/[\s\u00a0\u202f]/g, '');
  const point = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
  const hasBoth = digits.includes('.') && digits.includes(',');
  const compact = hasBoth
    ? `${digits.slice(0, point).replace(/[.,]/g, '')}.${digits.slice(point + 1)}`
    : digits.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(compact)) return null;
  return roundMoney(Number(compact));
}

/** Tunisian dinars have three decimals. */
export const roundMoney = (value: number): number => Math.round(value * 1000) / 1000;

const numberFormat = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 3 });

/** "1 250,5" or "1 250.5": a space between thousands in both languages, never a comma that could be misread. */
export function formatNumber(value: number): string {
  const text = numberFormat.format(value);
  return lang === 'fr' ? text : text.replace(',', '.');
}

export const money = (value: number, currency: string): string => `${formatNumber(roundMoney(value))}\u00a0${currency}`;

/** Only http(s) links are clickable; anything else typed in a link field is ignored. */
export function safeUrl(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}
