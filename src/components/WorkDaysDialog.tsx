import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { logLessons } from '@/data/actions';
import { useTable } from '@/data/hooks';
import type { Day, StudentRow } from '@/data/schema';
import { capitalize, mediumDay, today } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { firstDayToFill, workDays } from '@/lib/periods';
import { count } from '@/lib/text';
import { Dialog } from './Dialog';
import { Field, IntegerInput } from './fields';
import { previousLesson } from './lessons';
import { toast } from './toast';
import { Button, IconButton } from './ui';

const MAX_A_DAY = 12;

/** Log the lessons of several days at once: the usual ones are proposed, only the exceptions are typed. */
export function WorkDaysDialog({ student, onClose }: { student: StudentRow; onClose: () => void }) {
  const lessons = useTable('lessons');
  const last = previousLesson(lessons, student.id, '9999');
  const now = today();
  const [from, setFrom] = useState<Day>(() => firstDayToFill(student, lessons, now));
  const [to, setTo] = useState<Day>(now);
  const [typed, setTyped] = useState<Record<Day, number>>({});
  const [minutes, setMinutes] = useState<number | null>(last?.minutes ?? 90);
  const [subject, setSubject] = useState(last?.subject || student.subject);
  const [place, setPlace] = useState(last?.place ?? '');

  const days = from && to ? workDays(student, lessons, from, to) : [];
  const toAdd = days.map(({ date, missing }) => ({ date, lessons: typed[date] ?? missing }));
  const total = toAdd.reduce((sum, day) => sum + day.lessons, 0);
  const isValid = total > 0 && !!minutes;

  return (
    <Dialog
      title={tr(`Séances faites à ${student.name}`, `Lessons given at ${student.name}`)}
      onClose={onClose}
      unsaved={Object.keys(typed).length > 0}
      onSubmit={() => {
        if (!isValid) return;
        const undo = logLessons(student, toAdd, { minutes, subject: subject.trim(), place: place.trim() });
        toast(
          tr(
            `${count(total, 'séance ajoutée', 'séances ajoutées')}`,
            `${count(total, 'lesson added', 'lessons added')}`,
          ),
          undo,
        );
        onClose();
      }}
      footer={
        <Button look="primary" type="submit" disabled={!isValid}>
          {total > 0
            ? tr(`Ajouter ${count(total, 'séance')}`, `Add ${count(total, 'lesson')}`)
            : tr('Rien à ajouter', 'Nothing to add')}
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Field label={tr('Du', 'From')}>
          {(control) => (
            <input
              {...control}
              type="date"
              className="field"
              max={to || now}
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          )}
        </Field>
        <Field label={tr('Au', 'To')}>
          {(control) => (
            <input
              {...control}
              type="date"
              className="field"
              min={from}
              max={now}
              value={to}
              onChange={(event) => setTo(event.target.value > now ? now : event.target.value)}
            />
          )}
        </Field>
        <fieldset className="col-span-2">
          <legend className="text-sm font-medium text-ink-2">
            {tr('Séances à ajouter chaque jour', 'Lessons to add each day')}
          </legend>
          {days.length === 0 ? (
            <p className="py-2 text-ink-2">
              {tr('Aucun jour travaillé entre ces deux dates.', 'No working day between these two dates.')}
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {days.map(({ date, logged, holiday, missing }) => {
                const value = typed[date] ?? missing;
                const name = mediumDay(date);
                const change = (next: number): void => setTyped((before) => ({ ...before, [date]: next }));
                return (
                  <li key={date} className="flex min-h-13 items-center gap-2 py-1">
                    <span className="min-w-0 flex-1">
                      {capitalize(name)}
                      {(holiday || logged > 0) && (
                        <span className="block text-sm text-ink-2">
                          {[
                            holiday,
                            logged > 0 &&
                              count(logged, tr('déjà notée', 'already logged'), tr('déjà notées', 'already logged')),
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      )}
                    </span>
                    <IconButton
                      icon={Minus}
                      label={tr(`Une séance de moins, ${name}`, `One lesson less, ${name}`)}
                      disabled={value === 0}
                      onClick={() => change(value - 1)}
                    />
                    <output className={value === 0 ? 'w-6 text-center text-ink-3' : 'w-6 text-center font-semibold'}>
                      {value}
                    </output>
                    <IconButton
                      icon={Plus}
                      label={tr(`Une séance de plus, ${name}`, `One lesson more, ${name}`)}
                      disabled={value + logged >= MAX_A_DAY}
                      onClick={() => change(value + 1)}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>
        <Field label={tr("Durée d'une séance (minutes)", 'Length of a lesson (minutes)')} className="col-span-2">
          {(control) => <IntegerInput {...control} value={minutes} onChange={setMinutes} />}
        </Field>
        <Field label={tr('Matière', 'Subject')}>
          {(control) => (
            <input
              {...control}
              dir="auto"
              className="field"
              autoComplete="off"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
            />
          )}
        </Field>
        <Field label={tr('Lieu', 'Place')}>
          {(control) => (
            <input
              {...control}
              dir="auto"
              className="field"
              autoComplete="off"
              value={place}
              onChange={(event) => setPlace(event.target.value)}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}
