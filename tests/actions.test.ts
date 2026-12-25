import { beforeEach, describe, expect, it } from 'vitest';
import {
  convertTask,
  lessonAmount,
  lessonIdFor,
  meetingTaskId,
  payBill,
  recordPayment,
  saveSettings,
  syncMeetingTasks,
  toggleTask,
  unpayBill,
  unpayLesson,
} from '@/data/actions';
import { readSettings } from '@/data/defaults';
import { deriveId } from '@/data/ids';
import { TABLES, type AnyRow } from '@/data/schema';
import { store } from '@/data/store';
import { isUnpaid } from '@/lib/labels';

const total = (): number => store.list('transactions').reduce((sum, row) => sum + row.amount, 0);

// The store works in memory here: node has no IndexedDB.
beforeEach(async () => {
  await store.open(crypto.randomUUID());
});

describe('bills', () => {
  it('records the expense and prepares the next one, on the same day of the month', () => {
    const first = store.create('bills', {
      title: 'Loyer',
      amount: 400,
      due_date: '2027-01-31',
      repeat: 'monthly',
      anchor_day: 31,
    });
    payBill(first, { amount: 410, date: '2027-01-30' });
    const [second] = store.list('bills').filter((bill) => bill.status === 'pending');
    expect(second).toMatchObject({ due_date: '2027-02-28', amount: 400, anchor_day: 31 });
    payBill(second!, { amount: 400, date: '2027-02-28' });
    const [third] = store.list('bills').filter((bill) => bill.status === 'pending');
    expect(third?.due_date).toBe('2027-03-31');
    expect(total()).toBe(810);
  });

  it('can be undone at once, or later', () => {
    const bill = store.create('bills', {
      title: 'Internet',
      amount: 45,
      due_date: '2027-01-05',
      repeat: 'monthly',
      anchor_day: 5,
    });
    const undo = payBill(bill, { amount: 50, date: '2027-01-04' });
    undo();
    expect(store.list('bills')).toHaveLength(1);
    expect(store.get('bills', bill.id)).toMatchObject({ status: 'pending', amount: 45, paid_on: null });
    expect(total()).toBe(0);

    payBill(store.get('bills', bill.id)!, { amount: 45, date: '2027-01-05' });
    expect([store.list('bills').length, total()]).toEqual([2, 45]);
    unpayBill(store.get('bills', bill.id)!);
    expect([store.list('bills').length, total()]).toEqual([1, 0]);
  });

  it('does not create a next bill when it does not repeat', () => {
    const bill = store.create('bills', { title: 'Amende', amount: 20, due_date: '2027-01-05' });
    payBill(bill, { amount: 20, date: '2027-01-05' });
    expect(store.list('bills')).toHaveLength(1);
  });
});

describe('lessons', () => {
  it('computes the amount from the usual rate, and leaves it unknown without one', () => {
    const free = store.create('students', { name: 'C' });
    expect(lessonAmount(free, 90)).toBeNull();
    const hourly = store.create('students', { name: 'A', rate: 30, rate_unit: 'hour' });
    const fixed = store.create('students', { name: 'B', rate: 25, rate_unit: 'session' });
    expect([
      lessonAmount(hourly, 90),
      lessonAmount(hourly, 50),
      lessonAmount(fixed, 90),
      lessonAmount(undefined, 60),
    ]).toEqual([45, 25, 25, null]);
  });

  it('collects several lessons as one income, and frees them all when cancelled', () => {
    const student = store.create('students', { name: 'Institut', kind: 'institution' });
    const lessons = [null, null, 30.5].map((amount) => store.create('lessons', { student_id: student.id, amount }));
    expect(lessons.every(isUnpaid)).toBe(true);
    recordPayment(student, lessons, { amount: 120.5, date: '2027-01-10' });
    expect(store.list('transactions')).toMatchObject([
      { kind: 'income', amount: 120.5, category: 'university', student_id: student.id },
    ]);
    expect(store.list('lessons').every((lesson) => lesson.paid_on === '2027-01-10')).toBe(true);
    expect(unpayLesson(store.list('lessons')[0]!)).toBe(3);
    expect(store.list('transactions')).toEqual([]);
    expect(store.list('lessons').every((lesson) => lesson.paid_on === null)).toBe(true);
  });

  it('accepts a sum without any lesson, and undoes a payment', () => {
    const student = store.create('students', { name: 'D', kind: 'private' });
    recordPayment(student, [], { amount: 80, date: '2027-01-10' });
    const lesson = store.create('lessons', { student_id: student.id, minutes: 60 });
    const undo = recordPayment(student, [lesson], { amount: 40, date: '2027-01-11' });
    expect(total()).toBe(120);
    undo();
    expect(total()).toBe(80);
    expect(store.list('lessons').every(isUnpaid)).toBe(true);
  });

  it('gives the same id to the same lesson on every device', () => {
    const event = store.create('events', { title: 'Cours' });
    expect(lessonIdFor(event, '2027-01-10')).toBe(lessonIdFor(event, '2027-01-10'));
    expect(lessonIdFor(event, '2027-01-10')).not.toBe(lessonIdFor(event, '2027-01-17'));
  });
});

it('derived ids are valid and do not collide', () => {
  const ids = new Set<string>();
  for (let i = 0; i < 20_000; i++) ids.add(deriveId('lesson', 'a', String(i)));
  expect(ids.size).toBe(20_000);
  expect([...ids].every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/.test(id))).toBe(
    true,
  );
});

it('moves an Inbox line to another list, and back', () => {
  const task = store.create('tasks', { title: 'Lire https://arxiv.org/abs/1 vite', tags: ['ia'] });
  const undo = convertTask(task, 'papers');
  expect(store.list('papers')).toMatchObject([
    { title: 'Lire  vite'.trim(), url: 'https://arxiv.org/abs/1', tags: ['ia'] },
  ]);
  expect(store.list('tasks')).toEqual([]);
  undo();
  expect([store.list('papers').length, store.list('tasks').length]).toEqual([0, 1]);
});

it('completes a task and undoes it', () => {
  const task = store.create('tasks', { title: 'T', status: 'todo' });
  const undo = toggleTask(task);
  expect(store.get('tasks', task.id)?.done_at).not.toBeNull();
  undo();
  expect(store.get('tasks', task.id)).toMatchObject({ status: 'todo', done_at: null });
});

it('keeps one settings row', () => {
  saveSettings({ name: 'Test' });
  saveSettings({ currency: '€' });
  expect(store.list('settings')).toHaveLength(1);
  expect(readSettings(store.list('settings'))).toMatchObject({ name: 'Test', currency: '€', research_goal_hours: 15 });
});

it('starts empty for every table', () => {
  expect(TABLES.flatMap((table): AnyRow[] => store.list(table))).toEqual([]);
});

it('turns the actions of a meeting into tasks, and keeps them in step', () => {
  const first = store.create('meetings', {
    actions: [
      { id: 'a', title: 'Refaire la figure 3', due: '2027-01-15' },
      { id: 'b', title: 'Envoyer le plan', due: null },
    ],
  });
  syncMeetingTasks(first, undefined);
  const task = (id: string) => store.get('tasks', meetingTaskId(first.id, id));
  expect(task('a')).toMatchObject({ title: 'Refaire la figure 3', due_date: '2027-01-15', domain: 'research' });

  // A task changed by hand keeps its changes as long as the action itself does not move.
  store.update('tasks', meetingTaskId(first.id, 'b'), { due_date: '2027-02-01' });
  store.update('meetings', first.id, {
    actions: [
      { id: 'b', title: 'Envoyer le plan', due: null },
      { id: 'c', title: 'Relire', due: null },
    ],
  });
  syncMeetingTasks(store.get('meetings', first.id)!, first);
  expect([task('a'), task('b')?.due_date, task('c')?.title]).toEqual([undefined, '2027-02-01', 'Relire']);

  // Finished work is never removed.
  const second = store.get('meetings', first.id)!;
  toggleTask(task('b')!);
  store.update('meetings', first.id, { actions: [] });
  syncMeetingTasks(store.get('meetings', first.id)!, second);
  expect([task('b')?.status, task('c')]).toEqual(['done', undefined]);
});
