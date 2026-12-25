import { beforeEach, describe, expect, it } from 'vitest';
import type { EventRow } from '@/data/schema';
import { store } from '@/data/store';
import { weekday } from '@/lib/dates';
import { earnedByLesson, hourlyRates } from '@/lib/earnings';
import { startsBetween } from '@/lib/recurrence';
import { buildTimetable, parseTimetable, type Term } from '@/lib/timetable';

beforeEach(async () => {
  await store.open(crypto.randomUUID());
});

describe('what an hour brings', () => {
  it('shares each sum between its lessons, according to their length', () => {
    const income = store.create('transactions', { kind: 'income', amount: 90 });
    const other = store.create('transactions', { kind: 'income', amount: 60 });
    const add = (minutes: number, subject: string, transaction_id: string | null) =>
      store.create('lessons', { student_id: 's', minutes, subject, transaction_id });
    const lessons = [
      add(60, 'Maths', income.id),
      add(120, 'Java', income.id),
      add(60, 'maths ', other.id),
      add(60, 'Java', null),
    ];
    const earned = earnedByLesson(lessons, store.list('transactions'));
    expect(lessons.map((lesson) => earned.get(lesson.id))).toEqual([30, 60, 60, undefined]);
    expect(hourlyRates(lessons, earned, (lesson) => lesson.subject)).toEqual([
      { label: 'Maths', lessons: 2, minutes: 120, perHour: 45 },
      { label: 'Java', lessons: 1, minutes: 120, perHour: 30 },
    ]);
  });

  it('ignores a payment that was deleted', () => {
    const lesson = store.create('lessons', { student_id: 's', minutes: 60, transaction_id: crypto.randomUUID() });
    expect(earnedByLesson([lesson], []).size).toBe(0);
  });
});

describe('weekly timetable', () => {
  it('reads one course per line', () => {
    const text = `Emploi du temps 2027
Lundi 8h30-10h TD Algorithmique salle B12
Mardi : 10h15 - 11h45 | TP Réseaux | Labo 3
Mercredi
08:30 à 10:00 Cours Compilation (Amphi A)
14h Encadrement
sans horaire`;
    expect(parseTimetable(text)).toEqual([
      { day: 1, start: '08:30', end: '10:00', title: 'TD Algorithmique', location: 'Salle B12', weeks: 'all' },
      { day: 2, start: '10:15', end: '11:45', title: 'TP Réseaux', location: 'Labo 3', weeks: 'all' },
      { day: 3, start: '08:30', end: '10:00', title: 'Cours Compilation', location: 'Amphi A', weeks: 'all' },
      { day: 3, start: '14:00', end: '15:30', title: 'Encadrement', location: '', weeks: 'all' },
    ]);
  });

  const term: Term = {
    from: '2027-02-03',
    to: '2027-05-29',
    breakFrom: '2027-03-15',
    breakTo: '2027-03-28',
    skipHolidays: true,
    domain: 'university',
    student_id: null,
  };
  const course = { start: '08:30', end: '10:00', title: 'TD', location: '' };
  const days = (event: object): string[] => startsBetween(event as EventRow, term.from, term.to);

  it('repeats each course until the end of the term, without the days off', () => {
    const [monday, friday] = buildTimetable(
      [
        { ...course, day: 1, weeks: 'all' },
        { ...course, day: 5, weeks: 'all' },
      ],
      term,
    );
    expect(monday).toMatchObject({ date: '2027-02-08', repeat: 'weekly', repeat_until: '2027-05-29' });
    expect(friday).toMatchObject({ date: '2027-02-05' });
    const dates = days(monday!);
    expect(dates.every((day) => weekday(day) === 1)).toBe(true);
    expect(dates).not.toContain('2027-03-15');
    expect(dates).not.toContain('2027-03-22');
    expect(dates).toContain('2027-03-29');
    // The 9th of April is a fixed holiday, and a Friday that year.
    expect(days(friday!)).not.toContain('2027-04-09');
  });

  it('puts A and B weeks one after the other, even when the first day has passed', () => {
    const [a, b] = buildTimetable(
      [
        { ...course, day: 1, weeks: 'A' },
        { ...course, day: 1, weeks: 'B' },
      ],
      term,
    );
    expect([a!.date, b!.date, a!.repeat]).toEqual(['2027-02-15', '2027-02-08', 'biweekly']);
    expect(days(a!).filter((day) => days(b!).includes(day))).toEqual([]);
  });
});
