import type { CycleRow, Day, HealthDayRow, WeightGoal } from '@/data/schema';
import { addDays, daysBetween } from './dates';
import { lang } from './i18n';

// -- cycle -------------------------------------------------------------------

const USUAL = { length: 28, days: 5 };
/** Outside these, a period was probably not noted: it says nothing about the usual length. */
const PLAUSIBLE = { from: 15, to: 60 };
/** With a wider margin than this, only the next period can be foreseen. */
const REGULAR = 4;
/** The body changes: only the latest cycles tell about the next one. */
const RECENT = 6;
/** After this many days without an end, the end was forgotten. */
const LONGEST = 10;
/** Three months without a period deserve a doctor's opinion. */
const LOST = 90;

export interface Cycle {
  row: CycleRow;
  /** Last day: the one noted, today while it lasts, or an estimate when it was forgotten. */
  end: Day;
  /** Days of bleeding, once the end is known. */
  days: number | null;
  /** Days until the next start, once there is one. */
  length: number | null;
}

export interface Cycles {
  /** The latest first. */
  list: Cycle[];
  /** 'due' between the first and the last likely days, 'late' only after them. */
  status: 'none' | 'ongoing' | 'waiting' | 'due' | 'late' | 'lost';
  /** Day of the current cycle: 1 is the first day of the period. */
  day: number;
  /** Usual length of a cycle and of a period. */
  length: number;
  days: number;
  /** Shortest and longest of the recent cycles. Null before two whole cycles. */
  extremes: [number, number] | null;
  /** How many days earlier or later the next period may come. */
  margin: number;
  /** Most likely start of the next period, even when it has passed. */
  next: Day | null;
  /** First and last likely days of this start. */
  window: [Day, Day] | null;
  /** The next periods, for the calendar. Irregular cycles only allow the first one, and nothing once its day has passed. */
  forecast: { start: Day; end: Day }[];
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : Math.round((sorted[middle - 1]! + sorted[middle]!) / 2);
}

export function readCycles(rows: CycleRow[], today: Day): Cycles {
  const sorted = rows
    .filter((row) => row.start_on <= today)
    .sort((a, b) => b.start_on.localeCompare(a.start_on) || a.id.localeCompare(b.id));
  const noted = sorted
    .filter((row) => row.end_on !== null)
    .slice(0, RECENT)
    .map((row) => daysBetween(row.start_on, row.end_on!) + 1);
  const days = noted.length > 0 ? median(noted) : USUAL.days;

  const list = sorted.map((row, i): Cycle => {
    const isNow = i === 0 && daysBetween(row.start_on, today) < LONGEST;
    const following = sorted[i - 1];
    const guess = addDays(row.start_on, days - 1);
    return {
      row,
      end: row.end_on ?? (isNow ? today : guess),
      days: row.end_on === null ? null : daysBetween(row.start_on, row.end_on) + 1,
      length: following ? daysBetween(row.start_on, following.start_on) : null,
    };
  });

  const lengths = list
    .map((cycle) => cycle.length)
    .filter((length) => length !== null && length >= PLAUSIBLE.from && length <= PLAUSIBLE.to)
    .slice(0, RECENT) as number[];
  const length = lengths.length > 0 ? median(lengths) : USUAL.length;
  const extremes: Cycles['extremes'] = lengths.length > 1 ? [Math.min(...lengths), Math.max(...lengths)] : null;
  const margin = extremes ? Math.min(7, Math.max(1, Math.ceil((extremes[1] - extremes[0]) / 2))) : 3;

  const last = list[0];
  const common = { list, length, days, extremes, margin };
  if (!last) return { ...common, status: 'none', day: 0, next: null, window: null, forecast: [] };

  const day = daysBetween(last.row.start_on, today) + 1;
  const next = addDays(last.row.start_on, length);
  const isOngoing = last.row.end_on === null ? day <= LONGEST : last.row.end_on >= today;
  const window: [Day, Day] = [addDays(next, -margin), addDays(next, margin)];
  const status = isOngoing
    ? 'ongoing'
    : day > LOST
      ? 'lost'
      : today > window[1]
        ? 'late'
        : today >= window[0]
          ? 'due'
          : 'waiting';
  const forecast =
    next < today
      ? []
      : (margin > REGULAR ? [0] : [0, 1, 2]).map((n) => {
          const start = addDays(next, n * length);
          return { start, end: addDays(start, days - 1) };
        });
  return { ...common, status, day, next, window, forecast };
}

/** Two days before the expected start, or on the first likely day when the cycles are irregular. */
export const noticeDay = ({ next, margin }: Cycles): Day | null => next && addDays(next, -Math.max(2, margin));

/** The period that was open too long: its end was forgotten. */
export const unfinished = ({ list, status }: Cycles): CycleRow | undefined =>
  list.find((cycle, i) => cycle.row.end_on === null && !(i === 0 && status === 'ongoing'))?.row;

// -- weight ------------------------------------------------------------------

const DAYS_OF_MEAN = 7;
const DAYS_OF_PACE = 28;
/** Under the lowest healthy weight for the height (World Health Organization), a goal is worth a second look. */
const LOWEST_INDEX = 18.5;
/** Kilograms a week. Faster than this is tiring and does not last. */
export const FAST = 1;

export interface Weighing {
  date: Day;
  kg: number;
  /** Mean of the last seven days: it hides the ups and downs of water, salt and meals. */
  mean: number;
}

export interface Weight {
  /** The oldest first. */
  list: Weighing[];
  last: Weighing | undefined;
  /** Where the change is counted from. */
  start: { kg: number; date: Day } | undefined;
  /** Negative when weight was lost. */
  change: number;
  /** Kilograms a week over the last four weeks. Null when there is too little to tell. */
  pace: number | null;
  /** Between 0 and 1. */
  share: number;
  /** Kilograms left before the goal, 0 once reached. */
  left: number;
  /** Small steps on the way to the goal. */
  step: { next: number | null; reached: number };
  /** Day of the goal at the present pace, when that makes sense. */
  arrival: Day | null;
}

/** One decimal, the same way on both sides of zero. */
const round = (value: number): number => (Math.sign(value) * Math.round(Math.abs(value) * 10)) / 10 || 0;

/** Slope of the line that fits the latest weighings best. */
function weeklyPace(list: Weighing[]): number | null {
  const last = list.at(-1);
  if (!last) return null;
  const recent = list.filter((one) => daysBetween(one.date, last.date) <= DAYS_OF_PACE);
  if (recent.length < 3 || daysBetween(recent[0]!.date, last.date) < 13) return null;
  const x = recent.map((one) => daysBetween(recent[0]!.date, one.date));
  const mx = x.reduce((sum, value) => sum + value, 0) / x.length;
  const my = recent.reduce((sum, one) => sum + one.kg, 0) / x.length;
  const up = recent.reduce((sum, one, i) => sum + (x[i]! - mx) * (one.kg - my), 0);
  const down = x.reduce((sum, value) => sum + (value - mx) ** 2, 0);
  return (up / down) * 7;
}

export function readWeight(days: HealthDayRow[], goal: WeightGoal | null): Weight {
  const noted = days.filter((day) => day.weight !== null).sort((a, b) => a.date.localeCompare(b.date));
  const list = noted.map(({ date, weight }, i): Weighing => {
    const near = noted.slice(0, i + 1).filter((other) => daysBetween(other.date, date) < DAYS_OF_MEAN);
    return { date, kg: weight!, mean: near.reduce((sum, other) => sum + other.weight!, 0) / near.length };
  });
  const last = list.at(-1);
  const first = list[0];
  const start = goal ? { kg: goal.start, date: goal.since } : first && { kg: first.kg, date: first.date };
  const change = last && start ? round(last.mean - start.kg) : 0;
  const pace = weeklyPace(list);

  const none: Weight['step'] = { next: null, reached: 0 };
  if (!goal || !last || goal.goal === goal.start) {
    return { list, last, start, change, pace, share: 0, left: 0, step: none, arrival: null };
  }
  const way = Math.sign(goal.goal - goal.start);
  const total = Math.abs(goal.goal - goal.start);
  const made = Math.max(0, round((last.mean - goal.start) * way));
  const left = Math.max(0, round((goal.goal - last.mean) * way));
  const size = total > 6 ? 2 : 1;
  const reached = Math.floor(Math.min(made, total) / size);
  const next = left > 0 ? goal.start + way * Math.min(total, (reached + 1) * size) : null;
  const towards = pace === null ? 0 : pace * way;
  const weeks = left / towards;
  const arrival =
    left > 0 && towards >= 0.1 && towards <= FAST && weeks <= 104 ? addDays(last.date, Math.round(weeks * 7)) : null;
  return {
    list,
    last,
    start,
    change,
    pace,
    share: Math.min(1, made / total),
    left,
    step: { next: next && round(next), reached: left === 0 ? Math.ceil(total / size) : reached },
    arrival,
  };
}

/** Lowest healthy weight for a height in centimetres. */
export const lowestWeight = (height: number): number => round(LOWEST_INDEX * (height / 100) ** 2);

const decimal = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "72,4 kg", "72.4 kg" */
export function kilos(value: number): string {
  const text = decimal.format(Math.abs(round(value)));
  return `${round(value) < 0 ? '−' : ''}${lang === 'fr' ? text : text.replace(',', '.')}\u00a0kg`;
}

/** "−1,2 kg", "+0,3 kg", "0,0 kg" */
export const signedKilos = (value: number): string => (round(value) > 0 ? '+' : '') + kilos(value);
