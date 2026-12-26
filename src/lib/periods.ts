import type { Day, LessonRow, StudentRow } from '@/data/schema';
import { addDays, daysBetween, range, startOfWeek, weekday } from './dates';
import { holidayOn } from './holidays';
import { isUnpaid } from './labels';

/**
 * Some institutions pay after a number of weeks really worked. Counting the lessons gives the same answer without
 * any calendar: 4 weeks of 5 days with 2 lessons are 40 lessons, and a day off simply moves the end.
 */
export const periodSize = ({
  pay_weeks,
  week_days,
  day_lessons,
}: Pick<StudentRow, 'pay_weeks' | 'week_days' | 'day_lessons'>): number =>
  (pay_weeks ?? 0) * week_days.length * day_lessons;

const isRegular = (student: StudentRow, lesson: LessonRow): boolean =>
  lesson.student_id === student.id && lesson.kind === 'lesson';

export interface Period {
  /** Lessons in a full period. */
  size: number;
  /** The unpaid lessons of the oldest period, at most `size`. */
  lessons: LessonRow[];
  isOver: boolean;
  /** Unpaid lessons that already belong to the next period. */
  next: number;
}

export function currentPeriod(student: StudentRow, lessons: LessonRow[]): Period | null {
  const size = periodSize(student);
  if (size === 0) return null;
  const waiting = lessons
    .filter((lesson) => isRegular(student, lesson) && isUnpaid(lesson))
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    size,
    lessons: waiting.slice(0, size),
    isOver: waiting.length >= size,
    next: Math.max(0, waiting.length - size),
  };
}

function lessonsByDay(student: StudentRow, lessons: LessonRow[]): Map<Day, number> {
  const days = new Map<Day, number>();
  for (const lesson of lessons) if (isRegular(student, lesson)) days.set(lesson.date, (days.get(lesson.date) ?? 0) + 1);
  return days;
}

/** The first day on which the period can be complete, when every coming day is worked except public holidays. */
export function earliestEnd(student: StudentRow, lessons: LessonRow[], today: Day): Day | null {
  const period = currentPeriod(student, lessons);
  if (!period || period.isOver) return null;
  const logged = lessonsByDay(student, lessons);
  let missing = period.size - period.lessons.length;
  for (const day of range(today, 800)) {
    if (!student.week_days.includes(weekday(day)) || holidayOn(day)) continue;
    missing -= Math.max(0, student.day_lessons - (logged.get(day) ?? 0));
    if (missing <= 0) return day;
  }
  return null;
}

export interface WorkDay {
  date: Day;
  logged: number;
  holiday: string | null;
  /** Lessons that are probably missing: none on a public holiday. */
  missing: number;
}

/** The longest stretch that can be filled at once. */
const MAX_DAYS = 70;

/** The working days between two dates, with what is already logged. */
export function workDays(student: StudentRow, lessons: LessonRow[], from: Day, to: Day): WorkDay[] {
  const logged = lessonsByDay(student, lessons);
  const start = daysBetween(from, to) >= MAX_DAYS ? addDays(to, 1 - MAX_DAYS) : from;
  return range(start, Math.max(0, daysBetween(start, to) + 1))
    .filter((day) => student.week_days.includes(weekday(day)))
    .map((date) => {
      const done = logged.get(date) ?? 0;
      const holiday = holidayOn(date);
      return { date, logged: done, holiday, missing: holiday ? 0 : Math.max(0, student.day_lessons - done) };
    });
}

/** Where to start filling: the last logged day, or this week when there is nothing yet. */
export function firstDayToFill(student: StudentRow, lessons: LessonRow[], today: Day): Day {
  const logged = lessonsByDay(student, lessons);
  const last = [...logged.keys()]
    .filter((day) => day <= today)
    .sort()
    .at(-1);
  if (!last) return startOfWeek(today);
  const next = logged.get(last)! < student.day_lessons ? last : addDays(last, 1);
  return next <= today ? next : startOfWeek(today);
}
