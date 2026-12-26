import { beforeEach, describe, expect, it } from 'vitest';
import { logLessons, recordPayment } from '@/data/actions';
import type { LessonRow, StudentRow } from '@/data/schema';
import { store } from '@/data/store';
import { workCount } from '@/lib/labels';
import { currentPeriod, earliestEnd, firstDayToFill, periodSize, workDays } from '@/lib/periods';

let school: StudentRow;
const common = { minutes: 90, subject: 'Java', place: 'Salle 3' };
const lessons = (): LessonRow[] => store.list('lessons');
/** Fill every missing lesson between two days, as the window does. */
const fill = (from: string, to: string) =>
  logLessons(
    school,
    workDays(school, lessons(), from, to).map(({ date, missing }) => ({ date, lessons: missing })),
    common,
  );

beforeEach(async () => {
  await store.open(crypto.randomUUID());
  school = store.create('students', {
    name: 'Institut',
    kind: 'institution',
    pay_weeks: 4,
    week_days: [1, 2, 3, 4, 5],
    day_lessons: 2,
  });
});

describe('an institution that pays every 4 weeks worked', () => {
  it('counts 40 lessons, and nothing without a rhythm', () => {
    expect(periodSize(school)).toBe(40);
    expect(periodSize({ ...school, pay_weeks: null })).toBe(0);
    expect(currentPeriod({ ...school, pay_weeks: null }, [])).toBeNull();
  });

  it('fills the working days only: no weekend, no public holiday', () => {
    // Monday 5 to Sunday 11 April 2027: the 9th is a public holiday.
    const days = workDays(school, [], '2027-04-05', '2027-04-11');
    expect(days.map((day) => day.missing)).toEqual([2, 2, 2, 2, 0]);
    expect(days[4]).toMatchObject({ date: '2027-04-09' });
    expect(days[4]!.holiday).toBeTruthy();
    fill('2027-04-05', '2027-04-11');
    expect(lessons()).toHaveLength(8);
    expect(currentPeriod(school, lessons())).toMatchObject({ size: 40, isOver: false, next: 0 });
  });

  it('does not count a week without work', () => {
    fill('2027-02-01', '2027-02-14');
    // The week of the 15th is off.
    fill('2027-02-22', '2027-03-05');
    const period = currentPeriod(school, lessons())!;
    expect(period.lessons).toHaveLength(40);
    expect(period.isOver).toBe(true);
    expect(period.lessons.at(-1)!.date).toBe('2027-03-05');
  });

  it('keeps the extra lessons for the next period, and starts again after the payment', () => {
    fill('2027-02-01', '2027-03-02');
    const period = currentPeriod(school, lessons())!;
    expect([period.lessons.length, period.next]).toEqual([40, 4]);
    recordPayment(school, period.lessons, { amount: 900, date: '2027-03-03' });
    expect(store.list('transactions')[0]!.label).toBe('Institut (40 séances)');
    expect(currentPeriod(school, lessons())).toMatchObject({ isOver: false, next: 0 });
    expect(currentPeriod(school, lessons())!.lessons).toHaveLength(4);
  });

  it('completes a day already started, without counting twice, and can be undone', () => {
    store.create('lessons', { student_id: school.id, date: '2027-02-01', minutes: 90 });
    expect(firstDayToFill(school, lessons(), '2027-02-03')).toBe('2027-02-01');
    const undo = fill('2027-02-01', '2027-02-02');
    expect(lessons()).toHaveLength(4);
    expect(firstDayToFill(school, lessons(), '2027-02-03')).toBe('2027-02-03');
    fill('2027-02-01', '2027-02-02');
    expect(lessons()).toHaveLength(4);
    undo();
    expect(lessons()).toHaveLength(1);
    fill('2027-02-01', '2027-02-02');
    expect(lessons()).toHaveLength(4);
  });

  it('starts with this week when nothing is logged, or when everything is', () => {
    expect(firstDayToFill(school, [], '2027-02-04')).toBe('2027-02-01');
    fill('2027-02-01', '2027-02-04');
    expect(firstDayToFill(school, lessons(), '2027-02-04')).toBe('2027-02-01');
  });

  it('tells the first possible end', () => {
    expect(earliestEnd(school, [], '2027-02-01')).toBe('2027-02-26');
    fill('2027-02-01', '2027-02-01');
    expect(earliestEnd(school, lessons(), '2027-02-01')).toBe('2027-02-26');
    // One public holiday (9 April) moves the end by one working day.
    expect(earliestEnd(school, [], '2027-03-29')).toBe('2027-04-26');
    fill('2027-02-01', '2027-02-26');
    expect(earliestEnd(school, lessons(), '2027-02-26')).toBeNull();
  });
});

describe('exams and online work', () => {
  it('wait for a payment, but do not count towards the 4 weeks', () => {
    store.create('lessons', { student_id: school.id, kind: 'exam', date: '2027-02-01', minutes: 120 });
    store.create('lessons', { student_id: school.id, kind: 'online', date: '2027-02-01', minutes: 60 });
    expect(currentPeriod(school, lessons())!.lessons).toHaveLength(0);
    expect(workDays(school, lessons(), '2027-02-01', '2027-02-01')[0]!.missing).toBe(2);
  });

  it('are named in the totals', () => {
    const rows = (...kinds: LessonRow['kind'][]) => kinds.map((kind) => ({ kind }));
    expect(workCount([])).toBe('0 séance');
    expect(workCount(rows('lesson', 'lesson', 'exam'))).toBe('2 séances, 1 surveillance');
    expect(workCount(rows('online', 'online', 'exam'))).toBe('1 surveillance, 2 travaux en ligne');
  });
});
