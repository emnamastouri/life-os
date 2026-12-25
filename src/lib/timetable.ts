import type { Day, EventRow, Fields, Time } from '@/data/schema';
import { parseCapture, WEEKDAYS } from './capture';
import { addDays, startOfWeek, toMinutes, toTime, weekday } from './dates';
import { isFixedHoliday } from './holidays';
import { tr } from './i18n';
import { startsBetween } from './recurrence';
import { plain } from './text';

/** One line of a weekly timetable. */
export interface Course {
  /** 1 = Monday. */
  day: number;
  start: Time;
  end: Time;
  title: string;
  location: string;
  /** Every week, or one week out of two starting with the first (A) or the second (B) week. */
  weeks: 'all' | 'A' | 'B';
}

export const WEEKDAY_NAMES = tr(
  ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'],
  ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
);

/** "salle B12", "(Lab 3)": a word for a room and a code with a digit. */
const NUMBERED_ROOM =
  / *(?:,|\()? *\b(?:en |in )?(salle|amphi|labo|bloc|room|lab|hall|building)\b *((?=[\p{L}.\-/]*\d)[\p{L}\d.\-/]+) *\)?/iu;
/** "Amphi Ibn Khaldoun", "Salle C". "Lab" and "hall" alone are more often part of the title. */
const NAMED_ROOM = / *(?:,|\()? *\b(?:en |in )?(salle|amphi|labo|bloc|room)\b *([\p{L}\d][\p{L}\d.\-/]*)? *\)?/iu;

/** Any Monday: only the name of the day matters when reading a timetable. */
const MONDAY = '2026-01-05';

/**
 * Read a timetable copied from a PDF or a message, one course per line: "Mardi 8h30-10h TD Algorithmique salle B12".
 * A line with only a day name applies to the lines below it. Lines without a time are ignored.
 */
export function parseTimetable(text: string): Course[] {
  const courses: Course[] = [];
  let heading: number | null = null;
  for (const line of text.split(/\r?\n/)) {
    const words = line
      .replace(/[|;•\t]|:(?=\s|$)|\s[-–](?=\s)(?!\s*\d)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!words) continue;
    const name = WEEKDAYS.indexOf(plain(words));
    if (name >= 0) {
      heading = (name % 7) + 1;
      continue;
    }
    // "8h30 - 10h00" and "8h30 à 10h00" are read like "8h30-10h00".
    const read = parseCapture(words, [], MONDAY);
    const day = read.date ? weekday(read.date) : heading;
    if (!read.start || !day) continue;
    const room = NUMBERED_ROOM.exec(read.title) ?? NAMED_ROOM.exec(read.title);
    const location = room
      ? `${room[1]!.charAt(0).toUpperCase()}${room[1]!.slice(1).toLowerCase()} ${room[2] ?? ''}`.trim()
      : '';
    const title = (room ? read.title.replace(room[0], ' ') : read.title)
      .replace(/\s+/g, ' ')
      .replace(/^[\s,.-]+|[\s,.-]+$/g, '');
    const end = read.end ?? toTime(Math.min(toMinutes(read.start) + 90, 23 * 60 + 59));
    courses.push({ day, start: read.start, end, title: title || tr('Cours', 'Class'), location, weeks: 'all' });
  }
  return courses;
}

export interface Term {
  from: Day;
  to: Day;
  /** Days without classes. */
  breakFrom: Day | null;
  breakTo: Day | null;
  skipHolidays: boolean;
  domain: string;
  student_id: string | null;
}

/** One repeating event per course, from the first to the last week of the term. */
export function buildTimetable(courses: Course[], term: Term): Partial<Fields<'events'>>[] {
  return courses.flatMap((course) => {
    let date = addDays(startOfWeek(term.from), course.day - 1 + (course.weeks === 'B' ? 7 : 0));
    const step = course.weeks === 'all' ? 7 : 14;
    while (date < term.from) date = addDays(date, step);
    if (date > term.to) return [];
    const event: Partial<Fields<'events'>> = {
      title: course.title.trim(),
      location: course.location.trim(),
      domain: term.domain,
      student_id: term.student_id,
      date,
      start_time: course.start,
      end_time: course.end,
      repeat: step === 7 ? 'weekly' : 'biweekly',
      repeat_until: term.to,
    };
    const { breakFrom, breakTo } = term;
    const days = startsBetween({ ...event, exdates: [] } as unknown as EventRow, date, term.to);
    const isOff = (day: Day): boolean =>
      (breakFrom !== null && breakTo !== null && day >= breakFrom && day <= breakTo) ||
      (term.skipHolidays && isFixedHoliday(day));
    return [{ ...event, exdates: days.filter(isOff) }];
  });
}
