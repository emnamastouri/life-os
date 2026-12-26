import type { CycleRow, Day, ReminderSettings, Tables, Time } from '@/data/schema';
import { deriveId } from '@/data/ids';
import { addDays, capitalize, daysBetween, longDay, shortDay, toDay } from './dates';
import { noticeDay, readCycles } from './health';
import { tr } from './i18n';
import { isOpenMilestone } from './labels';
import { occurrencesBetween } from './recurrence';
import { count } from './text';

export interface Reminder {
  id: string;
  send_at: string;
  title: string;
  body: string;
  /** Page opened by a tap, relative to the site. */
  url: string;
}

export type ReminderData = { [T in 'events' | 'tasks' | 'bills' | 'milestones' | 'meetings']: Tables[T][] } & {
  /** Left out unless the person asked to be told. */
  cycles?: CycleRow[];
};

/** Reminders are prepared this long in advance: they keep coming even if the app is not opened for a while. */
export const HORIZON = 30;

const BILL_DAYS = [7, 3, 0];
const THESIS_DAYS = [14, 7, 3, 1, 0];

const at = (day: Day, time: Time): Date => new Date(`${day}T${time}:00`);

function named(names: string[]): string {
  const rest = names.length - 3;
  return names.slice(0, 3).join(', ') + (rest > 0 ? tr(` et ${rest} de plus`, ` and ${rest} more`) : '');
}

const inDays = (days: number): string =>
  days === 0
    ? tr("aujourd'hui", 'today')
    : days === 1
      ? tr('demain', 'tomorrow')
      : tr(`dans ${days} jours`, `in ${days} days`);

export const cycleNotice = (next: Day): string =>
  tr(`Règles attendues vers le ${shortDay(next)}`, `Period expected around ${shortDay(next)}`);

/** What to know in the morning of a day. Null when there is nothing to say: no message for nothing. */
export function morningSummary(data: ReminderData, day: Day): string | null {
  const lines: string[] = [];
  const events = occurrencesBetween(data.events, day, day);
  if (events.length > 0) {
    const first = events.find(({ event }) => !event.all_day && event.start_time)?.event.start_time;
    lines.push(
      `${count(events.length, tr('rendez-vous', 'appointment'), tr('rendez-vous', 'appointments'))}${first ? tr(` dès ${first}`, ` from ${first}`) : ''}${tr(' : ', ': ')}${named(events.map(({ event }) => event.title))}`,
    );
  }
  for (const meeting of data.meetings) {
    const days = daysBetween(day, meeting.date);
    if (days === 0 || days === 1)
      lines.push(
        tr(
          `Réunion ${inDays(days)}${meeting.people ? ` avec ${meeting.people}` : ''}`,
          `Meeting ${inDays(days)}${meeting.people ? ` with ${meeting.people}` : ''}`,
        ),
      );
  }
  const tasks = data.tasks.filter((task) => task.status === 'todo');
  const due = tasks.filter((task) => task.due_date === day);
  if (due.length > 0)
    lines.push(
      tr(`À faire : ${named(due.map((task) => task.title))}`, `To do: ${named(due.map((task) => task.title))}`),
    );
  for (const bill of data.bills) {
    const days = daysBetween(day, bill.due_date);
    if (bill.status === 'pending' && BILL_DAYS.includes(days))
      lines.push(tr(`Facture ${bill.title} ${inDays(days)}`, `Bill ${bill.title} ${inDays(days)}`));
  }
  for (const milestone of data.milestones) {
    if (!milestone.due_date || !isOpenMilestone(milestone)) continue;
    const days = daysBetween(day, milestone.due_date);
    if (THESIS_DAYS.includes(days)) lines.push(`${milestone.title} ${inDays(days)}`);
  }
  const cycles = readCycles(data.cycles ?? [], day);
  if (cycles.next && noticeDay(cycles) === day) lines.push(cycleNotice(cycles.next));
  // On its own, a late task is mentioned only once, the next morning: the same message every day would be ignored.
  const late = tasks.filter((task) => task.due_date !== null && task.due_date < day);
  if (late.length > 0 && (lines.length > 0 || late.some((task) => task.due_date === addDays(day, -1)))) {
    lines.push(tr(`${count(late.length, 'tâche')} en retard`, `${count(late.length, 'late task')}`));
  }
  return lines.length > 0 ? lines.join('\n') : null;
}

/** Everything to send from now on. The same data always gives the same list, whatever the device. */
export function planReminders(data: ReminderData, settings: ReminderSettings, now: Date): Reminder[] {
  const today = toDay(now);
  const list: Reminder[] = [];
  const add = (key: string[], date: Date, reminder: Omit<Reminder, 'id' | 'send_at'>): void => {
    if (date <= now) return;
    const send_at = date.toISOString();
    // The time is part of the id: a rescheduled event gives a new reminder, even if the first one was already sent.
    list.push({ id: deriveId('reminder', ...key, send_at), send_at, ...reminder });
  };

  const { morning, before } = settings;
  if (morning) {
    for (let i = 0; i <= HORIZON; i++) {
      const day = addDays(today, i);
      const body = morningSummary(data, day);
      if (body) add(['morning', day], at(day, morning), { title: capitalize(longDay(day)), body, url: '#/' });
    }
  }
  if (before !== null) {
    for (const { event, date } of occurrencesBetween(data.events, today, addDays(today, HORIZON))) {
      if (event.all_day || !event.start_time) continue;
      const time = event.end_time ? `${event.start_time} ${tr('à', 'to')} ${event.end_time}` : event.start_time;
      add(['event', event.id, date], new Date(at(date, event.start_time).getTime() - before * 60_000), {
        title: event.title,
        body: [time, event.location].filter(Boolean).join(', '),
        url: '#/planning',
      });
    }
  }
  return list.sort((a, b) => a.send_at.localeCompare(b.send_at) || a.id.localeCompare(b.id));
}
