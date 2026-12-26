import { lessonIdFor } from '@/data/actions';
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

/** Log the lesson of a calendar event, or open it when it was already logged. */
export function openLessonFor({ event, date }: Occurrence): void {
  if (!event.student_id) return;
  const id = lessonIdFor(event, date);
  const existing = store.get('lessons', id);
  if (existing) {
    openDialog({ kind: 'lesson', row: existing });
    return;
  }
  const isExam = /\b(surveill|exam|invigil)/.test(plain(event.title));
  const minutes = event.start_time && event.end_time ? toMinutes(event.end_time) - toMinutes(event.start_time) : 60;
  openDialog({
    kind: 'lesson',
    id,
    draft: {
      student_id: event.student_id,
      kind: isExam ? 'exam' : 'lesson',
      date,
      minutes,
      event_id: event.id,
      place: event.location,
      topic: isExam ? '' : (previousLesson(store.list('lessons'), event.student_id, date)?.next_step ?? ''),
    },
  });
}
