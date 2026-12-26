import type { Day, Fields, LessonRow, PayPeriodRow, StudentRow, TransactionRow } from '@/data/schema';
import { addDays, weekday } from './dates';
import { holidayOn } from './holidays';
import { isUnpaid } from './labels';
import { roundMoney } from './text';

/**
 * - worked: checked, at least one lesson was given
 * - missed: past and not checked, so one more day is added at the end
 * - off: a public holiday that was not worked, added at the end too
 * - coming: today or later
 */
export type DayState = 'worked' | 'missed' | 'off' | 'coming';

export interface PeriodDay {
  date: Day;
  state: DayState;
  lessons: LessonRow[];
  holiday: string | null;
}

export interface Period {
  row: PayPeriodRow;
  days: PeriodDay[];
  worked: number;
  missed: number;
  lastDay: Day;
  /** The date typed by the person, or the last day to work when missed days pushed it further. */
  expectedOn: Day;
  lessons: LessonRow[];
  payments: TransactionRow[];
  received: number;
  /** What is left to receive. Null while the whole payment is not known. */
  rest: number | null;
  /** Every day is worked, or the next period has started. */
  isOver: boolean;
  isSettled: boolean;
}

/** Stops a period whose days never come, for example without any day of the week. */
const MAX_SPAN = 1000;

type Plan = Pick<PayPeriodRow, 'start_on' | 'days' | 'week_days'>;

/** The days of a period, until enough of them are worked. `before` is the start of the next one. */
function layDays(plan: Plan, worked: Map<Day, LessonRow[]>, today: Day, before?: Day): PeriodDay[] {
  const days: PeriodDay[] = [];
  let left = plan.days;
  for (let n = 0, date = plan.start_on; left > 0 && n < MAX_SPAN; n++, date = addDays(date, 1)) {
    if (before && date >= before) break;
    const lessons = worked.get(date) ?? [];
    // A day outside the usual week only shows when it was worked.
    if (lessons.length === 0 && !plan.week_days.includes(weekday(date))) continue;
    const holiday = holidayOn(date);
    const state = lessons.length > 0 ? 'worked' : holiday ? 'off' : date < today ? 'missed' : 'coming';
    if (state === 'worked' || state === 'coming') left--;
    days.push({ date, state, lessons, holiday });
  }
  return days;
}

/** The last day to work when no day is missed. */
export const plannedEnd = (plan: Plan): Day => layDays(plan, new Map(), plan.start_on).at(-1)?.date ?? plan.start_on;

/** Every period with its days and its money, the most recent first. */
export function buildPeriods(
  rows: PayPeriodRow[],
  lessons: LessonRow[],
  transactions: TransactionRow[],
  today: Day,
): Period[] {
  const sorted = [...rows].sort((a, b) => a.start_on.localeCompare(b.start_on) || a.id.localeCompare(b.id));
  const periods = sorted.map((row, index): Period => {
    const next = sorted.slice(index + 1).find((other) => other.student_id === row.student_id);
    const byDay = new Map<Day, LessonRow[]>();
    for (const lesson of lessons) {
      if (lesson.student_id !== row.student_id || lesson.kind !== 'lesson' || lesson.date < row.start_on) continue;
      byDay.set(lesson.date, [...(byDay.get(lesson.date) ?? []), lesson]);
    }
    const days = layDays(row, byDay, today, next?.start_on);
    const worked = days.filter((day) => day.state === 'worked');
    const own = worked.flatMap((day) => day.lessons);
    const lastDay = days.at(-1)?.date ?? row.start_on;
    // A sum collected before the period was created is tied to its lessons.
    const paidWith = new Set(own.map((lesson) => lesson.transaction_id));
    const payments = transactions
      .filter((sum) => sum.kind === 'income' && (sum.period_id === row.id || (!sum.period_id && paidWith.has(sum.id))))
      .sort((a, b) => a.date.localeCompare(b.date));
    const received = roundMoney(payments.reduce((total, sum) => total + sum.amount, 0));
    const rest = row.amount === null ? null : Math.max(0, roundMoney(row.amount - received));
    return {
      row,
      days,
      worked: worked.length,
      missed: days.filter((day) => day.state === 'missed').length,
      lastDay,
      expectedOn: row.due_on > lastDay ? row.due_on : lastDay,
      lessons: own,
      payments,
      received,
      rest,
      isOver: worked.length >= row.days || (!!next && next.start_on <= today),
      isSettled: rest === 0,
    };
  });
  return periods.reverse();
}

/** The period to show first: the latest one, unless it has not started and the previous one still runs. */
export const mainPeriod = (periods: Period[], today: Day): Period | undefined =>
  periods.find(({ row }, index) => row.start_on <= today || (periods[index + 1]?.isOver ?? true));

/** Unpaid work that no period covers: private lessons, exams, online work. */
export function workOutside(lessons: LessonRow[], periods: Period[]): LessonRow[] {
  const covered = new Set(periods.flatMap((period) => period.lessons.map((lesson) => lesson.id)));
  return lessons.filter((lesson) => isUnpaid(lesson) && !covered.has(lesson.id));
}

export interface Debt {
  studentId: string;
  /** Null for work outside any period. */
  period: Period | null;
  lessons: LessonRow[];
  /** Null while the amount is not known. */
  amount: number | null;
  since: Day;
}

/** Who owes money: the finished periods that are not fully paid, then the other work, the oldest first. */
export function listDebts(periods: Period[], lessons: LessonRow[]): Debt[] {
  const others = new Map<string, LessonRow[]>();
  for (const lesson of workOutside(lessons, periods)) {
    others.set(lesson.student_id, [...(others.get(lesson.student_id) ?? []), lesson]);
  }
  const byAge = (a: Debt, b: Debt): number => a.since.localeCompare(b.since);
  return [
    ...periods
      .filter((period) => period.isOver && !period.isSettled)
      .map((period) => ({
        studentId: period.row.student_id,
        period,
        lessons: period.lessons,
        amount: period.rest,
        since: period.expectedOn,
      }))
      .sort(byAge),
    ...[...others]
      .map(([studentId, rows]) => ({
        studentId,
        period: null,
        lessons: rows,
        amount: rows.every((lesson) => lesson.amount !== null)
          ? roundMoney(rows.reduce((total, lesson) => total + (lesson.amount ?? 0), 0))
          : null,
        since: rows.map((lesson) => lesson.date).sort()[0]!,
      }))
      .sort(byAge),
  ];
}

export const totalOwed = (debts: Debt[]): { amount: number; isPartial: boolean } => ({
  amount: roundMoney(debts.reduce((total, debt) => total + (debt.amount ?? 0), 0)),
  isPartial: debts.some((debt) => debt.amount === null),
});

/** A new period like the last one, starting on the first working day after it. */
export function nextPeriod(
  student: StudentRow,
  periods: Period[],
  lessons: LessonRow[],
  today: Day,
): Partial<Fields<'pay_periods'>> {
  const own = periods.filter((period) => period.row.student_id === student.id);
  const last = own[0];
  const waiting = workOutside(lessons, periods)
    .filter((lesson) => lesson.student_id === student.id && lesson.kind === 'lesson')
    .sort((a, b) => a.date.localeCompare(b.date));
  const week_days = last?.row.week_days ?? (student.week_days.length > 0 ? student.week_days : [1, 2, 3, 4, 5]);
  const days = last?.row.days ?? (student.pay_weeks ?? 4) * week_days.length;
  let start_on = last ? addDays(last.lastDay, 1) : (waiting[0]?.date ?? today);
  while (last && !week_days.includes(weekday(start_on)) && start_on < addDays(last.lastDay, 8)) {
    start_on = addDays(start_on, 1);
  }
  return {
    student_id: student.id,
    start_on,
    due_on: plannedEnd({ start_on, days, week_days }),
    days,
    week_days,
    day_lessons: last?.row.day_lessons ?? (student.pay_weeks ? student.day_lessons : 2),
    minutes: last?.row.minutes ?? waiting.at(-1)?.minutes ?? 90,
    amount: last?.row.amount ?? null,
  };
}
