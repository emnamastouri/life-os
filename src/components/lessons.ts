import { checkedLessonId, lessonIdFor } from '@/data/actions';
import type { LessonRow } from '@/data/schema';
import { store } from '@/data/store';
import { toMinutes } from '@/lib/dates';
import type { Occurrence } from '@/lib/recurrence';
import { plain } from '@/lib/text';
import { openDialog } from './dialogs';

/** The latest lesson with the same student before a given day: what was planned for this time. */
export function previousLesson(lessons: LessonRow[], studentId: string, before: string): LessonRow | undefined {
  let latest: LessonRow | undefined;
  for (const lesson of lessons) {
    if (lesson.student_id !== studentId || lesson.kind !== 'lesson' || lesson.date >= before) continue;
    if (!latest || lesson.date > latest.date) latest = lesson;
  }
  return latest;
}

const isExam = ({ event }: Occurrence): boolean => /\b(surveill|exam|invigil)/.test(plain(event.title));

/** The lesson already logged for a calendar event, here or by checking its day in a pay period. */
export function loggedLesson(occurrence: Occurrence, lessons: LessonRow[]): LessonRow | undefined {
  const { event, date } = occurrence;
  const id = lessonIdFor(event, date);
  const checked = event.student_id && !isExam(occurrence) ? checkedLessonId(event.student_id, date) : null;
  return lessons.find((lesson) => lesson.id === id) ?? lessons.find((lesson) => lesson.id === checked);
}

/** Log the lesson of a calendar event, or open it when it was already logged. */
export function openLessonFor(occurrence: Occurrence): void {
  const { event, date } = occurrence;
  if (!event.student_id) return;
  const existing = loggedLesson(occurrence, store.list('lessons'));
  if (existing) {
    openDialog({ kind: 'lesson', row: existing });
    return;
  }
  const exam = isExam(occurrence);
  const minutes = event.start_time && event.end_time ? toMinutes(event.end_time) - toMinutes(event.start_time) : 60;
  openDialog({
    kind: 'lesson',
    id: lessonIdFor(event, date),
    draft: {
      student_id: event.student_id,
      kind: exam ? 'exam' : 'lesson',
      date,
      minutes,
      event_id: event.id,
      place: event.location,
      topic: exam ? '' : (previousLesson(store.list('lessons'), event.student_id, date)?.next_step ?? ''),
    },
  });
}
