import type { Day, EventRow } from '@/data/schema';
import { addDays, addMonths, daysBetween } from './dates';

/** One appearance of an event in the calendar. */
export interface Occurrence {
  key: string;
  event: EventRow;
  /** First day of this appearance. */
  date: Day;
  endDate: Day;
}

/** Start days of an event between two days, both included. */
export function startsBetween(event: EventRow, from: Day, to: Day): Day[] {
  const last = event.repeat_until && event.repeat_until < to ? event.repeat_until : to;
  const found: Day[] = [];
  const add = (day: Day): void => {
    if (day >= from && day >= event.date && day <= last && !event.exdates.includes(day)) found.push(day);
  };

  switch (event.repeat) {
    case 'none':
      if (event.date >= from && event.date <= to) found.push(event.date);
      break;
    case 'daily':
    case 'weekly':
    case 'biweekly': {
      const step = { daily: 1, weekly: 7, biweekly: 14 }[event.repeat];
      const skipped = Math.max(0, Math.floor(daysBetween(event.date, from) / step));
      for (let day = addDays(event.date, skipped * step); day <= last; day = addDays(day, step)) add(day);
      break;
    }
    case 'monthly':
    case 'yearly': {
      const step = event.repeat === 'monthly' ? 1 : 12;
      const anchor = Number(event.date.slice(8));
      const months =
        (Number(from.slice(0, 4)) - Number(event.date.slice(0, 4))) * 12 +
        Number(from.slice(5, 7)) -
        Number(event.date.slice(5, 7));
      for (let i = Math.max(0, Math.floor(months / step)); ; i++) {
        const day = addMonths(event.date, i * step, anchor);
        if (day > last) break;
        add(day);
      }
      break;
    }
  }
  return found;
}

/** Everything visible between two days, sorted: all-day events first, then by time. */
export function occurrencesBetween(events: EventRow[], from: Day, to: Day): Occurrence[] {
  const result: Occurrence[] = [];
  for (const event of events) {
    const length = event.all_day && event.end_date ? Math.max(0, daysBetween(event.date, event.end_date)) : 0;
    for (const date of startsBetween(event, addDays(from, -length), to)) {
      result.push({ key: `${event.id}:${date}`, event, date, endDate: addDays(date, length) });
    }
  }
  return result.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(b.event.all_day) - Number(a.event.all_day) ||
      (a.event.start_time ?? '').localeCompare(b.event.start_time ?? '') ||
      a.event.title.localeCompare(b.event.title),
  );
}

export const isOn = (occurrence: Occurrence, day: Day): boolean => occurrence.date <= day && day <= occurrence.endDate;
