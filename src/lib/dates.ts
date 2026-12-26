import type { Day, Time } from '@/data/schema';
import { locale, tr } from './i18n';

/**
 * Days are plain strings ("2026-12-24"), never Date objects: no time zone surprises, and they sort alphabetically.
 */

const pad = (n: number): string => String(n).padStart(2, '0');

export function toDay(date: Date): Day {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Local noon, so that a daylight-saving change never moves the day. */
export function fromDay(day: Day): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12);
}

export const today = (): Day => toDay(new Date());

export function addDays(day: Day, count: number): Day {
  const date = fromDay(day);
  date.setDate(date.getDate() + count);
  return toDay(date);
}

export function daysInMonth(year: number, month1: number): number {
  return new Date(year, month1, 0, 12).getDate();
}

/** Move by whole months. `anchor` keeps "the 31st" stable: 31 Jan -> 28 Feb -> 31 Mar. */
export function addMonths(day: Day, count: number, anchor?: number): Day {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const index = y * 12 + (m - 1) + count;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${pad(month)}-${pad(Math.min(anchor ?? d, daysInMonth(year, month)))}`;
}

/** Whole days from a to b (positive when b is later). */
export function daysBetween(a: Day, b: Day): number {
  const utc = (day: Day): number => {
    const [y, m, d] = day.split('-').map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

/** 1 = Monday ... 7 = Sunday. */
export function weekday(day: Day): number {
  return fromDay(day).getDay() || 7;
}

export const startOfWeek = (day: Day): Day => addDays(day, 1 - weekday(day));
export const startOfMonth = (day: Day): Day => `${day.slice(0, 7)}-01`;
export const monthOf = (day: Day): string => day.slice(0, 7);

export function endOfMonth(day: Day): Day {
  const [y, m] = day.split('-').map(Number) as [number, number];
  return `${day.slice(0, 7)}-${pad(daysInMonth(y, m))}`;
}

export function range(from: Day, count: number): Day[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

export function toMinutes(time: Time): number {
  const [h, m] = time.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

export function toTime(minutes: number): Time {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`;
}

export function nowMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat(locale, options);
  return (day: Day): string => formatter.format(fromDay(day));
};

export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "jeudi 24 décembre", "Thursday 24 December" */
export const longDay = format({ weekday: 'long', day: 'numeric', month: 'long' });
/** "jeu. 24 déc." */
export const mediumDay = format({ weekday: 'short', day: 'numeric', month: 'short' });
/** "24 déc." */
export const shortDay = format({ day: 'numeric', month: 'short' });
/** "24 décembre", inside a sentence. */
export const dayAndMonth = format({ day: 'numeric', month: 'long' });
/** "le 11 et le 25 janvier", "le 28 décembre et le 3 janvier". */
export const twoDays = (from: Day, to: Day): string => {
  const first = from.slice(0, 7) === to.slice(0, 7) ? String(Number(from.slice(8))) : dayAndMonth(from);
  return tr(`le ${first} et le ${dayAndMonth(to)}`, `${first} and ${dayAndMonth(to)}`);
};
/** "24 décembre 2026" */
export const fullDay = format({ day: 'numeric', month: 'long', year: 'numeric' });
/** "21 au 27 décembre 2026", "28 déc. au 3 janvier 2027". */
export const period = (from: Day, to: Day): string =>
  `${from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(8)) : shortDay(from)} ${tr('au', 'to')} ${fullDay(to)}`;
/** "décembre 2026" */
export const monthYear = format({ month: 'long', year: 'numeric' });
/** "déc." */
export const shortMonth = format({ month: 'short' });
/** "jeu." */
export const shortWeekday = format({ weekday: 'short' });

/** "lun." for 1, "dim." for 7. The 1st of January 2024 was a Monday. */
export const weekdayName = (number: number): string => shortWeekday(addDays('2024-01-01', number - 1));

/** "aujourd'hui", "demain", "hier", "lundi", or a short date. */
export function relativeDay(day: Day, reference: Day = today()): string {
  const gap = daysBetween(reference, day);
  if (gap === 0) return tr("aujourd'hui", 'today');
  if (gap === 1) return tr('demain', 'tomorrow');
  if (gap === -1) return tr('hier', 'yesterday');
  if (gap > 1 && gap < 7) return format({ weekday: 'long' })(day);
  return day.slice(0, 4) === reference.slice(0, 4)
    ? shortDay(day)
    : format({ day: 'numeric', month: 'short', year: 'numeric' })(day);
}

/** "J-3", "Aujourd'hui", "2 j de retard"; "3 d left", "Today", "2 d late". */
export function countdown(day: Day, reference: Day = today()): string {
  const gap = daysBetween(reference, day);
  if (gap === 0) return tr("Aujourd'hui", 'Today');
  return gap > 0 ? tr(`J-${gap}`, `${gap} d left`) : tr(`${-gap} j de retard`, `${-gap} d late`);
}

/** "1 h 30", "45 min" */
export function duration(minutes: number): string {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${pad(m)}`;
}

export type When = 'this' | 'next' | 'later';

/** A task "for this week" is due on Friday, or on Sunday once Friday has passed. */
export function dueFor(when: When, today: Day): Day | null {
  if (when === 'later') return null;
  const monday = addDays(startOfWeek(today), when === 'next' ? 7 : 0);
  const friday = addDays(monday, 4);
  return friday >= today ? friday : addDays(monday, 6);
}
