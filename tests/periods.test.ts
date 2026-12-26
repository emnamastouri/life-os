import { beforeEach, describe, expect, it } from 'vitest';
import { checkDays, payPeriod, recordPayment, uncheckDay } from '@/data/actions';
import type { PayPeriodRow, StudentRow } from '@/data/schema';
import { store } from '@/data/store';
import { earnedByLesson } from '@/lib/earnings';
import { workCount } from '@/lib/labels';
import { buildPeriods, listDebts, mainPeriod, nextPeriod, plannedEnd, totalOwed, workOutside } from '@/lib/periods';

let school: StudentRow;
const build = (today: string) =>
  buildPeriods(store.list('pay_periods'), store.list('lessons'), store.list('transactions'), today);
const newest = (today: string) => build(today)[0]!;
const states = (today: string): string =>
  newest(today)
    .days.map((day) => day.state[0])
    .join('');

/** Monday 1 February 2027, four weeks of five days, two lessons a day. No public holiday until 20 March. */
const start = (fields: Partial<PayPeriodRow> = {}): PayPeriodRow =>
  store.create('pay_periods', {
    student_id: school.id,
    start_on: '2027-02-01',
    due_on: '2027-02-26',
    days: 20,
    week_days: [1, 2, 3, 4, 5],
    day_lessons: 2,
    minutes: 90,
    amount: 800,
    ...fields,
  });
const weekOf = (monday: number, count = 5): string[] =>
  Array.from({ length: count }, (_, n) => `2027-02-${String(monday + n).padStart(2, '0')}`);

beforeEach(async () => {
  await store.open(`periods-${Math.random()}`);
  school = store.create('students', { name: 'Institut A', kind: 'institution', subject: 'Java' });
});

describe('days of a period', () => {
  it('ends after the planned number of days, without weekends', () => {
    expect(plannedEnd({ start_on: '2027-02-01', days: 20, week_days: [1, 2, 3, 4, 5] })).toBe('2027-02-26');
    // New Year's Day is not worked: one more day.
    expect(plannedEnd({ start_on: '2026-12-28', days: 5, week_days: [1, 2, 3, 4, 5] })).toBe('2027-01-04');
    expect(plannedEnd({ start_on: '2027-02-01', days: 5, week_days: [] })).toBe('2027-02-01');
  });

  it('adds one day at the end for each missed day, and pushes the payment back', () => {
    const row = start();
    checkDays(row, [...weekOf(1, 2), '2027-02-04', '2027-02-05']);
    expect(newest('2027-02-05')).toMatchObject({
      worked: 4,
      missed: 1,
      lastDay: '2027-03-01',
      expectedOn: '2027-03-01',
    });
    expect(newest('2027-02-05').days).toHaveLength(21);
  });

  it('does not call today missed before it is over', () => {
    start({ days: 5, due_on: '2027-02-05' });
    expect(states('2027-02-01')).toBe('ccccc');
    expect(states('2027-02-02')).toBe('mccccc');
  });

  it('keeps a later payment date typed by the person', () => {
    start({ due_on: '2027-03-10' });
    expect(newest('2027-02-03')).toMatchObject({ missed: 2, lastDay: '2027-03-02', expectedOn: '2027-03-10' });
  });

  it('counts a public holiday or a Saturday only when it is checked', () => {
    const row = start({ start_on: '2026-12-31', due_on: '2027-01-04', days: 2 });
    expect(states('2026-12-31')).toBe('coc');
    checkDays(row, ['2026-12-31', '2027-01-02']);
    expect(newest('2027-01-02').days.map((day) => day.date)).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
    expect(newest('2027-01-02').isOver).toBe(true);
  });

  it('writes two lessons a day, and takes them back', () => {
    const row = start();
    const undo = checkDays(row, ['2027-02-01']);
    expect(store.list('lessons')).toHaveLength(2);
    expect(store.list('lessons')[0]).toMatchObject({ minutes: 90, subject: 'Java', kind: 'lesson', amount: null });
    undo();
    expect(newest('2027-02-01').worked).toBe(0);
    checkDays(row, ['2027-02-01']);
    const restore = uncheckDay(newest('2027-02-01').days[0]!.lessons);
    expect(store.list('lessons')).toHaveLength(0);
    restore();
    expect(newest('2027-02-01').worked).toBe(1);
  });

  it('takes the lessons already logged since the first day, and nothing else', () => {
    store.create('lessons', { student_id: school.id, date: '2027-01-29', minutes: 90 });
    store.create('lessons', { student_id: school.id, date: '2027-02-01', minutes: 90 });
    store.create('lessons', { student_id: school.id, date: '2027-02-02', minutes: 120, kind: 'exam' });
    start();
    expect(newest('2027-02-02')).toMatchObject({ worked: 1 });
    const outside = workOutside(store.list('lessons'), build('2027-02-02'));
    expect(outside.map((lesson) => lesson.date).sort()).toEqual(['2027-01-29', '2027-02-02']);
  });

  it('stops at its last day: what comes after waits for the next period', () => {
    const row = start({ days: 2, due_on: '2027-02-02' });
    checkDays(row, weekOf(1, 3));
    expect(newest('2027-02-03')).toMatchObject({ worked: 2, isOver: true, lastDay: '2027-02-02' });
    expect(workOutside(store.list('lessons'), build('2027-02-03'))).toHaveLength(2);
    expect(nextPeriod(school, build('2027-02-03'), store.list('lessons'), '2027-02-03')).toMatchObject({
      start_on: '2027-02-03',
      due_on: '2027-02-04',
      days: 2,
      day_lessons: 2,
    });
  });
});

describe('money of a period', () => {
  it('counts advances, and still shows the rest once a new period has started', () => {
    const row = start();
    checkDays(row, [...weekOf(1), ...weekOf(8), ...weekOf(15), ...weekOf(22)]);
    const undo = payPeriod(school, newest('2027-02-10'), { amount: 300, date: '2027-02-10', isLast: false });
    expect(newest('2027-02-26')).toMatchObject({ received: 300, rest: 500, isOver: true, isSettled: false });
    payPeriod(school, newest('2027-02-26'), { amount: 300, date: '2027-02-26', isLast: false });
    start({ start_on: '2027-03-01', due_on: '2027-03-26' });

    const debts = listDebts(build('2027-03-03'), store.list('lessons'));
    expect(debts).toHaveLength(1);
    expect(debts[0]).toMatchObject({ studentId: school.id, amount: 200, since: '2027-02-26' });
    expect(totalOwed(debts)).toEqual({ amount: 200, isPartial: false });
    undo();
    expect(totalOwed(listDebts(build('2027-03-03'), store.list('lessons'))).amount).toBe(500);
  });

  it('has no debt while the period runs, but knows what is left', () => {
    start();
    payPeriod(school, newest('2027-02-02'), { amount: 100.5, date: '2027-02-02', isLast: false });
    expect(newest('2027-02-02')).toMatchObject({ rest: 699.5, isOver: false });
    expect(listDebts(build('2027-02-02'), store.list('lessons'))).toEqual([]);
  });

  it('learns the total from the last payment', () => {
    const row = start({ days: 1, due_on: '2027-02-01', amount: null });
    checkDays(row, ['2027-02-01']);
    payPeriod(school, newest('2027-02-01'), { amount: 50, date: '2027-02-01', isLast: false });
    expect(newest('2027-02-01')).toMatchObject({ rest: null, isSettled: false });
    expect(totalOwed(listDebts(build('2027-02-01'), store.list('lessons')))).toEqual({ amount: 0, isPartial: true });

    const undo = payPeriod(school, newest('2027-02-01'), { amount: 40, date: '2027-02-03', isLast: true });
    expect(newest('2027-02-03')).toMatchObject({ received: 90, rest: 0, isSettled: true });
    const earned = earnedByLesson(store.list('lessons'), store.list('transactions'), build('2027-02-03'));
    expect([...earned.values()]).toEqual([45, 45]);
    undo();
    expect(newest('2027-02-03').row.amount).toBeNull();
  });

  it('recognises a payment recorded before the period was created', () => {
    store.create('lessons', { student_id: school.id, date: '2027-02-01', minutes: 90 });
    recordPayment(school, store.list('lessons'), { amount: 800, date: '2027-02-02' });
    start();
    expect(newest('2027-02-02')).toMatchObject({ worked: 1, received: 800, isSettled: true });
  });

  it('lists the other unpaid work of each person after the periods', () => {
    const pupil = store.create('students', { name: 'Élève 1' });
    store.create('lessons', { student_id: pupil.id, date: '2027-01-05', minutes: 60, amount: 25 });
    store.create('lessons', { student_id: pupil.id, date: '2027-01-12', minutes: 60, amount: 25 });
    checkDays(start({ days: 1, due_on: '2027-02-01' }), ['2027-02-01']);
    const debts = listDebts(build('2027-02-02'), store.list('lessons'));
    expect(debts.map((debt) => debt.amount)).toEqual([800, 50]);
    expect(workCount(debts[1]!.lessons)).toBe('2 séances');
  });
});

describe('choice of the period', () => {
  it('keeps the running period in front until it is over', () => {
    const first = start({ days: 2, due_on: '2027-02-02' });
    const second = start({ start_on: '2027-02-08', due_on: '2027-02-09', days: 2 });
    checkDays(first, ['2027-02-01']);
    expect(mainPeriod(build('2027-02-01'), '2027-02-01')?.row.id).toBe(first.id);
    checkDays(first, ['2027-02-02']);
    expect(mainPeriod(build('2027-02-02'), '2027-02-02')?.row.id).toBe(second.id);
    expect(mainPeriod([], '2027-02-02')).toBeUndefined();
  });

  it('starts from what is already known', () => {
    const old = { ...school, pay_weeks: 2, week_days: [1, 3], day_lessons: 3 };
    expect(nextPeriod(old, [], [], '2027-02-01')).toMatchObject({ days: 4, day_lessons: 3, due_on: '2027-02-10' });
    store.create('lessons', { student_id: school.id, date: '2027-02-03', minutes: 75 });
    expect(nextPeriod(school, [], store.list('lessons'), '2027-02-10')).toMatchObject({
      start_on: '2027-02-03',
      days: 20,
      day_lessons: 2,
      minutes: 75,
    });
  });
});
