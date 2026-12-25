import { beforeEach, expect, it } from 'vitest';
import { moveSavings, reopenSavings, spendSavings } from '@/data/actions';
import { store } from '@/data/store';
import { goalDate, savedByGoal, savingPace } from '@/lib/savings';

beforeEach(async () => {
  await store.open(crypto.randomUUID());
});

const saved = (id: string): number => savedByGoal(store.list('savings_moves')).get(id) ?? 0;
const expenses = (): number[] => store.list('transactions').map((row) => row.amount);

it('adds and takes back money, without creating an expense', () => {
  const goal = store.create('savings_goals', { title: 'Voyage', target: 800 });
  moveSavings(goal, { amount: 100.1, date: '2027-01-05' });
  moveSavings(goal, { amount: 50.2, date: '2027-01-20' });
  const undo = moveSavings(goal, { amount: -30, date: '2027-02-01' });
  expect(saved(goal.id)).toBe(120.3);
  undo();
  expect(saved(goal.id)).toBe(150.3);
  expect(expenses()).toEqual([]);
});

it('pays with the savings: one expense, nothing left aside, the wish is done', () => {
  const wish = store.create('wishes', { title: 'Clavier', price: 180 });
  const goal = store.create('savings_goals', { title: 'Clavier', target: 180, wish_id: wish.id });
  moveSavings(goal, { amount: 150, date: '2027-01-05' });
  const undo = spendSavings(goal, { amount: 170, date: '2027-02-01', category: 'leisure' });
  expect([expenses(), saved(goal.id)]).toEqual([[170], 0]);
  expect(store.get('wishes', wish.id)).toMatchObject({ status: 'done', done_on: '2027-02-01' });
  expect(store.get('savings_goals', goal.id)?.status).toBe('done');
  undo();
  expect([expenses(), saved(goal.id)]).toEqual([[], 150]);
  expect(store.get('wishes', wish.id)).toMatchObject({ status: 'open', done_on: null });

  // Paid again, then cancelled later from the list.
  spendSavings(goal, { amount: 160, date: '2027-02-03', category: 'leisure' });
  expect([expenses(), saved(goal.id)]).toEqual([[160], 0]);
  reopenSavings(store.get('savings_goals', goal.id)!);
  expect([expenses(), saved(goal.id)]).toEqual([[], 150]);
});

it('follows the date of the event, and keeps the last known one if it is deleted', () => {
  const event = store.create('events', { title: 'Mariage', date: '2027-06-12' });
  const goal = store.create('savings_goals', { title: 'Mariage', event_id: event.id, target_date: '2027-06-12' });
  store.update('events', event.id, { date: '2027-07-03' });
  expect(goalDate(goal, store.list('events'))).toBe('2027-07-03');
  store.remove('events', event.id);
  expect(goalDate(goal, store.list('events'))).toBe('2027-06-12');
});

it('advises a regular sum only when there is time to spread it', () => {
  expect(savingPace(450, '2027-01-01', '2027-07-01')).toEqual({ amount: 76, every: 'month' });
  expect(savingPace(100, '2027-01-01', '2027-01-29')).toEqual({ amount: 25, every: 'week' });
  expect(savingPace(100, '2027-01-01', '2027-01-08')).toBeNull();
  expect(savingPace(100, '2027-01-01', null)).toBeNull();
  expect(savingPace(0, '2027-01-01', '2027-07-01')).toBeNull();
});
