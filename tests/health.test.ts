import { beforeEach, describe, expect, it } from 'vitest';
import { endCycle, saveHealthDay, startCycle } from '@/data/actions';
import type { CycleRow, HealthDayRow, WeightGoal } from '@/data/schema';
import { store } from '@/data/store';
import { addDays } from '@/lib/dates';
import { kilos, lowestWeight, readCycles, readWeight, signedKilos, unfinished } from '@/lib/health';
import { morningSummary } from '@/lib/reminders';

const cycle = (start_on: string, end_on: string | null = null): CycleRow => ({
  id: start_on,
  created_at: '',
  updated_at: '',
  deleted: false,
  start_on,
  end_on,
  notes: '',
});
const weighed = (...list: [date: string, kg: number][]): HealthDayRow[] =>
  list.map(([date, weight]) => ({
    id: date,
    created_at: '',
    updated_at: '',
    deleted: false,
    date,
    weight,
    flow: 0,
    symptoms: [],
    notes: '',
  }));

describe('cycle', () => {
  it('says nothing without data, and guesses 28 days after a first period', () => {
    expect(readCycles([], '2027-02-10')).toMatchObject({ status: 'none', next: null, forecast: [] });
    const first = readCycles([cycle('2027-02-01', '2027-02-05')], '2027-02-10');
    expect(first).toMatchObject({
      status: 'waiting',
      day: 10,
      length: 28,
      next: '2027-03-01',
      margin: 3,
      extremes: null,
    });
    expect(first.forecast[0]).toEqual({ start: '2027-03-01', end: '2027-03-05' });
  });

  it('learns from the recent cycles, across a change of year', () => {
    const rows = [
      cycle('2026-11-01', '2026-11-04'),
      cycle('2026-11-30', '2026-12-05'),
      cycle('2026-12-31', '2027-01-05'),
      cycle('2027-01-29', '2027-02-03'),
    ];
    const read = readCycles(rows, '2027-02-10');
    expect(read.list.map(({ length, days }) => [length, days])).toEqual([
      [null, 6],
      [29, 6],
      [31, 6],
      [29, 4],
    ]);
    expect(read).toMatchObject({ length: 29, days: 6, extremes: [29, 31], margin: 1, next: '2027-02-27', day: 13 });
  });

  it('ignores a gap where a period was not noted', () => {
    const rows = [cycle('2026-10-01'), cycle('2026-10-31'), cycle('2027-01-02'), cycle('2027-02-01')];
    expect(readCycles(rows, '2027-02-20').length).toBe(30);
  });

  it('follows a period that lasts, then asks for the end that was forgotten', () => {
    const rows = [cycle('2027-02-01')];
    expect(readCycles(rows, '2027-02-04')).toMatchObject({ status: 'ongoing', day: 4 });
    expect(readCycles(rows, '2027-02-04').list[0]!.end).toBe('2027-02-04');
    const later = readCycles(rows, '2027-02-15');
    expect(later.status).toBe('waiting');
    expect(later.list[0]).toMatchObject({ end: '2027-02-05', days: null });
    expect(unfinished(later)?.start_on).toBe('2027-02-01');
    expect(unfinished(readCycles(rows, '2027-02-04'))).toBeUndefined();
  });

  it('tells when it is late, and when it is time to ask a doctor', () => {
    const rows = [cycle('2027-02-01', '2027-02-05')];
    const at = (day: string) => readCycles(rows, day);
    expect(at('2027-02-25')).toMatchObject({ status: 'waiting', window: ['2027-02-26', '2027-03-04'] });
    expect(at('2027-02-26').status).toBe('due');
    expect(at('2027-03-04')).toMatchObject({ status: 'due', next: '2027-03-01', forecast: [] });
    expect(at('2027-03-05').status).toBe('late');
    expect(readCycles(rows, '2027-05-10').status).toBe('lost');
  });

  it('is careful with irregular cycles: a wide window, and only the next period', () => {
    const starts = ['2026-08-01', '2026-08-30', '2026-10-14', '2026-11-15', '2026-12-30'];
    const read = readCycles(
      starts.map((day) => cycle(day, addDays(day, 4))),
      '2027-01-20',
    );
    expect(read).toMatchObject({ length: 39, extremes: [29, 45], margin: 7, next: '2027-02-07', status: 'waiting' });
    expect(read.window).toEqual(['2027-01-31', '2027-02-14']);
    expect(read.forecast).toHaveLength(1);
  });

  it('is only announced to the person who asked for it, two days before', () => {
    const nothing = { events: [], tasks: [], bills: [], milestones: [], meetings: [] };
    const cycles = ['2026-12-05', '2027-01-02', '2027-01-30'].map((day) => cycle(day, addDays(day, 4)));
    expect(morningSummary({ ...nothing, cycles }, '2027-02-25')).toBe('Règles attendues vers le 27 févr.');
    expect(morningSummary({ ...nothing, cycles }, '2027-02-26')).toBeNull();
    expect(morningSummary(nothing, '2027-02-25')).toBeNull();
    // Irregular: on the first likely day.
    expect(morningSummary({ ...nothing, cycles: [cycle('2027-02-01', '2027-02-05')] }, '2027-02-26')).toMatch(/1 mars/);
  });
});

describe('weight', () => {
  const goal: WeightGoal = { start: 74, goal: 66, since: '2027-01-01', height: 165 };

  it('hides daily ups and downs with the mean of seven days', () => {
    const { list } = readWeight(weighed(['2027-01-08', 73], ['2027-01-01', 74], ['2027-01-02', 75]), null);
    expect(list.map(({ mean }) => mean)).toEqual([74, 74.5, 74]);
  });

  it('counts the way made, the next small step and the day of arrival', () => {
    const days = Array.from({ length: 5 }, (_, week): [string, number] => [
      addDays('2027-01-01', week * 7),
      74 - week * 0.6,
    ]);
    const read = readWeight(weighed(...days), goal);
    expect(read).toMatchObject({ change: -2.4, left: 5.6, step: { next: 70, reached: 1 } });
    expect(read.pace).toBeCloseTo(-0.6);
    expect(read.share).toBeCloseTo(0.3);
    expect(read.arrival).toBe(addDays('2027-01-29', 65));
  });

  it('does not promise a date when the pace is unknown, reversed or too fast', () => {
    const at = (...kg: number[]) =>
      readWeight(weighed(...kg.map((value, week): [string, number] => [addDays('2027-01-01', week * 7), value])), goal);
    expect(at(74, 73.5)).toMatchObject({ pace: null, arrival: null });
    expect(at(74, 74.4, 74.9)).toMatchObject({ arrival: null, share: 0, left: 8.9 });
    expect(at(74, 72, 70)).toMatchObject({ arrival: null });
    expect(at(66.4, 66, 65.8)).toMatchObject({ share: 1, left: 0, step: { next: null, reached: 4 }, arrival: null });
  });

  it('also follows someone who wants to gain weight', () => {
    const read = readWeight(weighed(['2027-01-10', 51]), { start: 50, goal: 54, since: '2027-01-01', height: null });
    expect(read).toMatchObject({ change: 1, left: 3, step: { next: 52, reached: 1 } });
  });

  it('knows the lowest healthy weight and writes kilograms', () => {
    expect(lowestWeight(165)).toBe(50.4);
    expect([kilos(72), signedKilos(-1.25), signedKilos(0.3), signedKilos(0.02)]).toEqual([
      '72,0\u00a0kg',
      '−1,3\u00a0kg',
      '+0,3\u00a0kg',
      '0,0\u00a0kg',
    ]);
  });
});

describe('noting a day', () => {
  beforeEach(async () => {
    await store.open(`health-${Math.random()}`);
  });

  it('keeps one row per day, and none for an empty day', () => {
    saveHealthDay('2027-02-01', { weight: 72.4 });
    const undo = saveHealthDay('2027-02-01', { symptoms: ['tired'], flow: 2 });
    expect(store.list('health_days')).toMatchObject([{ weight: 72.4, flow: 2, symptoms: ['tired'] }]);
    undo();
    expect(store.list('health_days')).toMatchObject([{ weight: 72.4, flow: 0, symptoms: [] }]);
    const back = saveHealthDay('2027-02-01', { weight: null });
    expect(store.list('health_days')).toHaveLength(0);
    back();
    expect(store.list('health_days')).toMatchObject([{ weight: 72.4 }]);
  });

  it('starts and ends a period, and undoes both', () => {
    const cancel = startCycle('2027-02-01');
    startCycle('2027-02-01');
    expect(store.list('cycles')).toHaveLength(1);
    const reopen = endCycle(store.list('cycles')[0]!, '2027-02-05');
    expect(store.list('cycles')[0]!.end_on).toBe('2027-02-05');
    reopen();
    expect(store.list('cycles')[0]!.end_on).toBeNull();
    cancel();
    expect(store.list('cycles')).toHaveLength(0);
  });
});
