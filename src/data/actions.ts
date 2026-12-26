import { addMonths, period as span } from '@/lib/dates';
import { workCount } from '@/lib/labels';
import type { Period } from '@/lib/periods';
import { roundMoney } from '@/lib/text';
import { SETTINGS_ID, readSettings } from './defaults';
import { deriveId } from './ids';
import { savedByGoal } from '@/lib/savings';
import {
  blankFields,
  type BillRow,
  type CycleRow,
  type Day,
  type EventRow,
  type Fields,
  type LessonRow,
  type MeetingRow,
  type PayPeriodRow,
  type SavingsGoalRow,
  type SettingsData,
  type StudentRow,
  type TaskRow,
} from './schema';
import { store } from './store';

/** Every action returns the function that undoes it. */
export type Undo = () => void;

export function toggleTask(task: TaskRow): Undo {
  const { status, done_at } = task;
  if (status === 'done') store.update('tasks', task.id, { status: 'todo', done_at: null });
  else store.update('tasks', task.id, { status: 'done', done_at: new Date().toISOString() });
  return () => store.update('tasks', task.id, { status, done_at });
}

export function nextDueDate(bill: BillRow): Day | null {
  const months = { none: 0, monthly: 1, quarterly: 3, yearly: 12 }[bill.repeat];
  return months ? addMonths(bill.due_date, months, bill.anchor_day) : null;
}

/** Pay a bill: record the expense and, when it repeats, prepare the next one. */
export function payBill(bill: BillRow, paid: { amount: number; date: Day }): Undo {
  const expense = store.create(
    'transactions',
    {
      date: paid.date,
      kind: 'expense',
      amount: roundMoney(paid.amount),
      category: bill.category,
      label: bill.title,
      bill_id: bill.id,
    },
    deriveId('bill-payment', bill.id),
  );

  const due = nextDueDate(bill);
  let nextId: string | null = null;
  if (due) {
    nextId = deriveId('next-bill', bill.id);
    store.create(
      'bills',
      {
        title: bill.title,
        amount: bill.amount,
        due_date: due,
        repeat: bill.repeat,
        anchor_day: bill.anchor_day,
        category: bill.category,
        notes: bill.notes,
      },
      nextId,
    );
  }
  store.update('bills', bill.id, {
    status: 'paid',
    paid_on: paid.date,
    amount: roundMoney(paid.amount),
    next_id: nextId,
  });
  return () => {
    store.update('bills', bill.id, { status: 'pending', paid_on: null, amount: bill.amount, next_id: null });
    store.remove('transactions', expense.id);
    if (nextId) store.remove('bills', nextId);
  };
}

/** Undo a payment later on, from the list of paid bills. The next bill is kept if it was paid too. */
export function unpayBill(bill: BillRow): void {
  store.update('bills', bill.id, { status: 'pending', paid_on: null, next_id: null });
  store.remove('transactions', deriveId('bill-payment', bill.id));
  const next = bill.next_id ? store.get('bills', bill.next_id) : undefined;
  if (next?.status === 'pending') store.remove('bills', next.id);
}

/** What a lesson is worth with the usual rate, or null when there is none: the amount is then known at payment. */
export function lessonAmount(student: StudentRow | undefined, minutes: number): number | null {
  if (!student?.rate) return null;
  return roundMoney(student.rate_unit === 'session' ? student.rate : (student.rate * minutes) / 60);
}

export const lessonIdFor = (event: EventRow, date: Day): string => deriveId('lesson', event.id, date);

/** The lesson number `n` of a day checked in a period. Two devices that check the same day do not count it twice. */
export const checkedLessonId = (studentId: string, date: Day, n = 1): string =>
  deriveId('regular-lesson', studentId, date, String(n));

/** Days worked in a period: each one gets its usual lessons, about the same subject and place as last time. */
export function checkDays(period: PayPeriodRow, days: Day[]): Undo {
  const last = store
    .list('lessons')
    .filter((lesson) => lesson.student_id === period.student_id && lesson.kind === 'lesson')
    .reduce<LessonRow | undefined>(
      (latest, lesson) => (latest && latest.date >= lesson.date ? latest : lesson),
      undefined,
    );
  const subject = last?.subject || store.get('students', period.student_id)?.subject || '';
  const ids: string[] = [];
  for (const date of days) {
    for (let n = 1, left = period.day_lessons; left > 0; n++) {
      const id = checkedLessonId(period.student_id, date, n);
      if (store.get('lessons', id)) continue;
      const { student_id, minutes } = period;
      store.create('lessons', { student_id, date, minutes, subject, place: last?.place ?? '' }, id);
      ids.push(id);
      left--;
    }
  }
  return () => store.removeMany('lessons', ids);
}

export function uncheckDay(lessons: LessonRow[]): Undo {
  const ids = lessons.map((lesson) => lesson.id);
  store.removeMany('lessons', ids);
  return () => ids.forEach((id) => store.restore('lessons', id));
}

/** An advance or the last payment of a period. After the last one, the period is worth what was really received. */
export function payPeriod(
  student: StudentRow,
  { row, received }: Pick<Period, 'row' | 'received'>,
  paid: { amount: number; date: Day; isLast: boolean },
): Undo {
  const income = store.create('transactions', {
    ...incomeFrom(student, paid),
    label: `${student.name} (${span(row.start_on, row.due_on)})`,
    period_id: row.id,
  });
  if (paid.isLast) store.update('pay_periods', row.id, { amount: roundMoney(received + paid.amount) });
  return () => {
    store.remove('transactions', income.id);
    if (paid.isLast) store.update('pay_periods', row.id, { amount: row.amount });
  };
}

const incomeFrom = (student: StudentRow, paid: { amount: number; date: Day }): Partial<Fields<'transactions'>> => ({
  date: paid.date,
  kind: 'income',
  amount: roundMoney(paid.amount),
  category: student.kind === 'institution' ? 'university' : student.kind,
  label: student.name,
  student_id: student.id,
});

/** Record a sum received, and the lessons it pays for. There may be none: a payment in advance, for example. */
export function recordPayment(student: StudentRow, lessons: LessonRow[], paid: { amount: number; date: Day }): Undo {
  const income = store.create('transactions', {
    ...incomeFrom(student, paid),
    label: lessons.length > 1 ? `${student.name} (${workCount(lessons)})` : student.name,
  });
  for (const lesson of lessons) {
    store.update('lessons', lesson.id, { paid_on: paid.date, transaction_id: income.id });
  }
  return () => {
    store.remove('transactions', income.id);
    for (const lesson of lessons) store.update('lessons', lesson.id, { paid_on: null, transaction_id: null });
  };
}

/** A payment may cover several lessons: cancelling it frees them all. */
export function unpayLesson(lesson: LessonRow): number {
  const together = lesson.transaction_id
    ? store.list('lessons').filter((other) => other.transaction_id === lesson.transaction_id)
    : [lesson];
  if (lesson.transaction_id) store.remove('transactions', lesson.transaction_id);
  for (const other of together) store.update('lessons', other.id, { paid_on: null, transaction_id: null });
  return together.length;
}

/** Set money aside for a goal, or take some back with a negative amount. */
export function moveSavings(goal: SavingsGoalRow, move: { amount: number; date: Day; note?: string }): Undo {
  const { id } = store.create('savings_moves', { goal_id: goal.id, ...move, amount: roundMoney(move.amount) });
  return () => store.remove('savings_moves', id);
}

/**
 * The goal is bought or paid: record the expense and free the money that was waiting for it.
 * The month then only pays what the savings did not cover.
 */
export function spendSavings(goal: SavingsGoalRow, paid: { amount: number; date: Day; category: string }): Undo {
  const saved = savedByGoal(store.list('savings_moves')).get(goal.id) ?? 0;
  store.create(
    'transactions',
    {
      date: paid.date,
      kind: 'expense',
      amount: roundMoney(paid.amount),
      category: paid.category,
      label: goal.title,
    },
    deriveId('savings-expense', goal.id),
  );
  if (saved !== 0) {
    store.create(
      'savings_moves',
      { goal_id: goal.id, date: paid.date, amount: -saved },
      deriveId('savings-close', goal.id),
    );
  }
  store.update('savings_goals', goal.id, { status: 'done', done_on: paid.date });
  if (goal.wish_id && store.get('wishes', goal.wish_id)) {
    store.update('wishes', goal.wish_id, { status: 'done', done_on: paid.date });
  }
  return () => reopenSavings(goal);
}

export function reopenSavings(goal: SavingsGoalRow): void {
  store.remove('transactions', deriveId('savings-expense', goal.id));
  store.remove('savings_moves', deriveId('savings-close', goal.id));
  store.update('savings_goals', goal.id, { status: 'open', done_on: null });
  if (goal.wish_id && store.get('wishes', goal.wish_id)) {
    store.update('wishes', goal.wish_id, { status: 'open', done_on: null });
  }
}

export const meetingTaskId = (meetingId: string, actionId: string): string =>
  deriveId('meeting-action', meetingId, actionId);

/** Each action decided in a meeting is a research task. Call this after the meeting was saved. */
export function syncMeetingTasks(meeting: MeetingRow, before: MeetingRow | undefined): void {
  for (const { id, title, due } of meeting.actions) {
    const old = before?.actions.find((action) => action.id === id);
    if (old?.title === title && old.due === due) continue;
    const taskId = meetingTaskId(meeting.id, id);
    if (old && store.get('tasks', taskId)) store.update('tasks', taskId, { title, due_date: due });
    else if (!old) store.create('tasks', { title, due_date: due, status: 'todo', domain: 'research' }, taskId);
  }
  for (const { id } of before?.actions ?? []) {
    const taskId = meetingTaskId(meeting.id, id);
    const isGone = !meeting.actions.some((action) => action.id === id);
    if (isGone && store.get('tasks', taskId)?.status !== 'done') store.remove('tasks', taskId);
  }
}

/** Note something about a day. A day with nothing left in it disappears. */
export function saveHealthDay(date: Day, patch: Partial<Omit<Fields<'health_days'>, 'date'>>): Undo {
  const id = deriveId('health-day', date);
  const before = store.get('health_days', id);
  const { weight, flow, symptoms, notes } = { ...blankFields('health_days', date), ...before, ...patch };
  const isEmpty = weight === null && flow === 0 && symptoms.length === 0 && !notes.trim();
  if (!isEmpty) store.create('health_days', { date, weight, flow, symptoms, notes: notes.trim() }, id);
  else if (before) store.remove('health_days', id);
  return () => {
    if (before) store.create('health_days', before, id);
    else store.remove('health_days', id);
  };
}

/** Two devices that note the same start create one row, not two. */
export function startCycle(start_on: Day): Undo {
  const { id } = store.create('cycles', { start_on }, deriveId('cycle', start_on));
  return () => store.remove('cycles', id);
}

export function endCycle(cycle: CycleRow, end_on: Day): Undo {
  store.update('cycles', cycle.id, { end_on });
  return () => store.update('cycles', cycle.id, { end_on: cycle.end_on });
}

export function saveSettings(patch: Partial<SettingsData>): void {
  const current = readSettings(store.list('settings'));
  const data = { ...current, ...patch };
  if (store.get('settings', SETTINGS_ID)) store.update('settings', SETTINGS_ID, { data });
  else store.create('settings', { data }, SETTINGS_ID);
}

/** Move an Inbox line to where it belongs. The line itself disappears. */
export function convertTask(task: TaskRow, target: 'papers' | 'wishes' | 'media' | 'milestones'): Undo {
  const link = /https?:\/\/\S+/.exec(`${task.title} ${task.notes}`)?.[0] ?? '';
  const title = task.title.replace(link, '').trim() || link;
  const created =
    target === 'papers'
      ? store.create('papers', { title, url: link, tags: task.tags, priority: task.priority })
      : target === 'wishes'
        ? store.create('wishes', { title, url: link, notes: task.notes, priority: task.priority })
        : target === 'milestones'
          ? store.create('milestones', { title, url: link, notes: task.notes, due_date: task.due_date })
          : store.create('media', { title, comment: task.notes });
  store.remove('tasks', task.id);
  return () => {
    store.remove(target, created.id);
    store.restore('tasks', task.id);
  };
}
