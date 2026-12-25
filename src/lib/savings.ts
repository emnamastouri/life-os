import type { Day, EventRow, SavingsGoalRow, SavingsMoveRow } from '@/data/schema';
import { daysBetween } from './dates';
import { roundMoney } from './text';

/** Money set aside for each goal. */
export function savedByGoal(moves: SavingsMoveRow[]): Map<string, number> {
  const sums = new Map<string, number>();
  for (const { goal_id, amount } of moves) sums.set(goal_id, roundMoney((sums.get(goal_id) ?? 0) + amount));
  return sums;
}

/** When the money is needed. A goal linked to an event follows it, even if the event is moved. */
export const goalDate = (goal: SavingsGoalRow, events: EventRow[]): Day | null =>
  events.find((event) => event.id === goal.event_id)?.date ?? goal.target_date;

/** What to set aside regularly to be ready in time, or null when it makes no sense to spread the sum. */
export function savingPace(
  missing: number,
  today: Day,
  date: Day | null,
): { amount: number; every: 'week' | 'month' } | null {
  if (!date || missing <= 0) return null;
  const days = daysBetween(today, date);
  if (days < 14) return null;
  const every = days < 60 ? 'week' : 'month';
  return { amount: Math.ceil(missing / (days / (every === 'week' ? 7 : 30.44))), every };
}
