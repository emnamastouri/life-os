import type { LessonRow, TransactionRow } from '@/data/schema';
import type { Period } from './periods';
import { plain, roundMoney } from './text';

/**
 * A sum received often pays several lessons at once. It is shared between them according to their length,
 * to know what each lesson really earned. A period only counts once it is over and fully paid.
 */
export function earnedByLesson(
  lessons: LessonRow[],
  transactions: TransactionRow[],
  periods: Period[] = [],
): Map<string, number> {
  const sums = new Map(transactions.map((transaction) => [transaction.id, transaction.amount]));
  const groups = new Map<string, LessonRow[]>();
  const inPeriod = new Set<string>();
  for (const period of periods) {
    for (const lesson of period.lessons) inPeriod.add(lesson.id);
    if (!period.isOver || !period.isSettled || period.lessons.length === 0) continue;
    sums.set(period.row.id, period.received);
    groups.set(period.row.id, period.lessons);
  }
  for (const lesson of lessons) {
    if (inPeriod.has(lesson.id) || !lesson.transaction_id || !sums.has(lesson.transaction_id)) continue;
    groups.set(lesson.transaction_id, [...(groups.get(lesson.transaction_id) ?? []), lesson]);
  }
  const earned = new Map<string, number>();
  for (const [id, group] of groups) {
    const minutes = group.reduce((sum, lesson) => sum + lesson.minutes, 0);
    for (const lesson of group) {
      const share = minutes > 0 ? lesson.minutes / minutes : 1 / group.length;
      earned.set(lesson.id, roundMoney(sums.get(id)! * share));
    }
  }
  return earned;
}

export interface HourlyRate {
  label: string;
  lessons: number;
  minutes: number;
  perHour: number;
}

/** What an hour brings on average, for each subject, place or person. The best paid comes first. */
export function hourlyRates(
  lessons: LessonRow[],
  earned: Map<string, number>,
  labelOf: (lesson: LessonRow) => string,
): HourlyRate[] {
  const groups = new Map<string, { label: string; lessons: number; minutes: number; sum: number }>();
  for (const lesson of lessons) {
    const sum = earned.get(lesson.id);
    const label = labelOf(lesson).trim();
    if (sum === undefined || !label || lesson.minutes === 0) continue;
    const group = groups.get(plain(label)) ?? { label, lessons: 0, minutes: 0, sum: 0 };
    groups.set(plain(label), {
      label: group.label,
      lessons: group.lessons + 1,
      minutes: group.minutes + lesson.minutes,
      sum: group.sum + sum,
    });
  }
  return [...groups.values()]
    .map(({ label, lessons: n, minutes, sum }) => ({ label, lessons: n, minutes, perHour: (sum / minutes) * 60 }))
    .sort((a, b) => b.perHour - a.perHour);
}
