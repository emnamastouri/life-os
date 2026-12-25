import { PiggyBank, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useSettings, useTable } from '@/data/hooks';
import { blankFields, type Day, type EventRow, type Fields, type Repeat, type StudentRow } from '@/data/schema';
import { store } from '@/data/store';
import { addDays, fullDay, longDay, today, toMinutes, toTime } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { REPEATS } from '@/lib/labels';
import { savedByGoal } from '@/lib/savings';
import { money } from '@/lib/text';
import { Dialog } from './Dialog';
import { openDialog } from './dialogs';
import { DomainChoice, Field, GroupField, Switch } from './fields';
import { toast } from './toast';
import { Button, Tabs } from './ui';

type Values = Fields<'events'>;
type Scope = 'one' | 'all';

const KIND_BY_DOMAIN: Record<string, StudentRow['kind']> = {
  private: 'private',
  online: 'online',
  university: 'institution',
};

/** A repeating event can be changed for one day only, or as a whole. */
export function EventDialog({
  row,
  occurrence,
  draft,
  onClose,
  onSaved,
}: {
  row?: EventRow;
  /** The day that was clicked, for a repeating event. */
  occurrence?: Day;
  draft?: Partial<Values>;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const students = useTable('students');
  const day = occurrence ?? row?.date ?? today();
  const isSeries = !!row && row.repeat !== 'none';
  const [scope, setScope] = useState<Scope>(isSeries ? 'one' : 'all');
  const [values, setValues] = useState<Values>(() => {
    if (!row) return { ...blankFields('events', today()), start_time: '09:00', end_time: '10:00', ...draft };
    return { ...structuredClone(row), date: isSeries ? day : row.date };
  });
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const set = (patch: Partial<Values>): void => {
    setTouched(true);
    setError(null);
    setValues((before) => ({ ...before, ...patch }));
  };
  const errorOn = (field: string): string | undefined => (error?.field === field ? error.text : undefined);

  const changeScope = (next: Scope): void => {
    setScope(next);
    if (row) setValues((before) => ({ ...before, date: next === 'all' ? row.date : day }));
  };

  /** Moving the start keeps the length. */
  const changeStart = (start: string): void => {
    if (!start) return set({ start_time: null });
    const length =
      values.start_time && values.end_time ? toMinutes(values.end_time) - toMinutes(values.start_time) : 60;
    set({ start_time: start, end_time: toTime(toMinutes(start) + Math.max(15, length)) });
  };

  const kind = KIND_BY_DOMAIN[values.domain];
  const possibleStudents = students.filter(
    (student) => student.id === values.student_id || (student.active && student.kind === kind),
  );

  const save = (): void => {
    if (!values.title.trim())
      return setError({ field: 'title', text: tr('Donne un titre à cet événement.', 'Give this event a title.') });
    if (!values.date) return setError({ field: 'date', text: tr('Choisis une date.', 'Choose a date.') });
    if (values.all_day) {
      if (values.end_date && values.end_date < values.date) {
        return setError({ field: 'end_date', text: tr('La fin est avant le début.', 'The end is before the start.') });
      }
    } else {
      if (!values.start_time)
        return setError({ field: 'start', text: tr("Choisis l'heure de début.", 'Choose the start time.') });
      if (!values.end_time || values.end_time <= values.start_time) {
        return setError({
          field: 'end',
          text: tr('La fin doit être après le début.', 'The end must be after the start.'),
        });
      }
    }
    const repeats = values.repeat !== 'none' && !(isSeries && scope === 'one');
    if (repeats && values.repeat_until && values.repeat_until < values.date) {
      return setError({
        field: 'until',
        text: tr('La répétition se termine avant de commencer.', 'The repetition ends before it starts.'),
      });
    }

    const ready: Values = {
      ...values,
      title: values.title.trim(),
      start_time: values.all_day ? null : values.start_time,
      end_time: values.all_day ? null : values.end_time,
      end_date: values.all_day && values.end_date && values.end_date > values.date ? values.end_date : null,
      repeat_until: repeats ? values.repeat_until : null,
      student_id: kind ? values.student_id : null,
    };

    if (!row) store.create('events', ready);
    else if (isSeries && scope === 'one') {
      // Take this day out of the series, and create an independent event in its place.
      store.update('events', row.id, { exdates: [...row.exdates, day] });
      store.create('events', { ...onlyFields(ready), repeat: 'none', repeat_until: null, exdates: [] });
    } else store.update('events', row.id, onlyFields(ready));
    onSaved?.();
    onClose();
  };

  const remove = (what: 'one' | 'following' | 'all'): void => {
    if (!row) return;
    const before = { exdates: row.exdates, repeat_until: row.repeat_until };
    if (what === 'all' || (what === 'following' && day === row.date)) {
      store.remove('events', row.id);
      toast(tr('Événement supprimé', 'Event deleted'), () => store.restore('events', row.id));
    } else {
      store.update(
        'events',
        row.id,
        what === 'one' ? { exdates: [...row.exdates, day] } : { repeat_until: addDays(day, -1) },
      );
      toast(what === 'one' ? tr('Séance retirée', 'Occurrence removed') : tr('Série arrêtée', 'Series stopped'), () =>
        store.update('events', row.id, before),
      );
    }
    onClose();
  };

  if (deleting) {
    return (
      <Dialog title={tr('Supprimer', 'Delete')} onClose={onClose}>
        <p className="mb-4">
          <strong>{row?.title}</strong>
          {tr(' se répète. Que veux-tu supprimer ?', ' repeats. What do you want to delete?')}
        </p>
        <div className="grid gap-2">
          <Button onClick={() => remove('one')}>
            {tr('Seulement ', 'Only ')}
            {longDay(day)}
          </Button>
          <Button onClick={() => remove('following')}>
            {tr('Cette séance et les suivantes', 'This one and the following ones')}
          </Button>
          <Button look="danger" onClick={() => remove('all')}>
            {tr('Toute la série', 'The whole series')}
          </Button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      title={row ? tr("Modifier l'événement", 'Edit event') : tr('Nouvel événement', 'New event')}
      onClose={onClose}
      onSubmit={save}
      unsaved={touched}
      footer={
        <>
          {row && (
            <Button
              look="danger"
              icon={Trash2}
              className="me-auto"
              onClick={() => (isSeries ? setDeleting(true) : remove('all'))}
            >
              {tr('Supprimer', 'Delete')}
            </Button>
          )}
          <Button look="primary" type="submit">
            {row ? tr('Enregistrer', 'Save') : tr('Ajouter', 'Add')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        {isSeries && (
          <div className="col-span-2">
            <Tabs
              label={tr('Ce que tu modifies', 'What you are changing')}
              value={scope}
              onChange={changeScope}
              options={[
                { value: 'one', label: tr('Cette séance seulement', 'This one only') },
                { value: 'all', label: tr('Toute la série', 'The whole series') },
              ]}
            />
          </div>
        )}
        <Field label={tr('Titre', 'Title')} className="col-span-2" error={errorOn('title')}>
          {(control) => (
            <input
              {...control}
              dir="auto"
              className="field"
              data-autofocus={!row || undefined}
              autoComplete="off"
              value={values.title}
              onChange={(event) => set({ title: event.target.value })}
            />
          )}
        </Field>
        <GroupField label={tr('Domaine', 'Area')} className="col-span-2">
          <DomainChoice value={values.domain} onChange={(domain) => set({ domain, student_id: null })} />
        </GroupField>
        {kind && (
          <Field
            label={
              kind === 'institution' ? tr('Établissement', 'Institution') : tr('Élève ou groupe', 'Student or group')
            }
            className="col-span-2"
            hint={
              possibleStudents.length > 0
                ? tr(
                    'Sert à compter la séance et ce qui reste à encaisser.',
                    'Used to count the lesson and what is still to be paid.',
                  )
                : tr(
                    'Crée d’abord une fiche dans Enseignement pour suivre les séances et les paiements.',
                    'First create a student in Teaching to keep track of lessons and payments.',
                  )
            }
          >
            {(control) => (
              <select
                {...control}
                className="field"
                disabled={possibleStudents.length === 0}
                value={values.student_id ?? ''}
                onChange={(event) => {
                  const student = students.find((item) => item.id === event.target.value);
                  set({ student_id: student?.id ?? null, title: values.title || (student?.name ?? '') });
                }}
              >
                <option value="">{tr('Aucun', 'None')}</option>
                {possibleStudents.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        <div className="col-span-2">
          <Switch
            label={tr('Toute la journée', 'All day')}
            checked={values.all_day}
            onChange={(all_day) => set({ all_day })}
          />
        </div>
        <Field
          label={scope === 'all' && isSeries ? tr('Première séance', 'First one') : 'Date'}
          className={values.all_day ? '' : 'col-span-2'}
          error={errorOn('date')}
        >
          {(control) => (
            <input
              {...control}
              type="date"
              className="field"
              value={values.date}
              onChange={(event) => set({ date: event.target.value })}
            />
          )}
        </Field>
        {values.all_day ? (
          <Field label={tr("Jusqu'au (facultatif)", 'Until (optional)')} error={errorOn('end_date')}>
            {(control) => (
              <input
                {...control}
                type="date"
                className="field"
                min={values.date}
                value={values.end_date ?? ''}
                onChange={(event) => set({ end_date: event.target.value || null })}
              />
            )}
          </Field>
        ) : (
          <>
            <Field label={tr('Début', 'Start')} error={errorOn('start')}>
              {(control) => (
                <input
                  {...control}
                  type="time"
                  className="field"
                  value={values.start_time ?? ''}
                  onChange={(event) => changeStart(event.target.value)}
                />
              )}
            </Field>
            <Field label={tr('Fin', 'End')} error={errorOn('end')}>
              {(control) => (
                <input
                  {...control}
                  type="time"
                  className="field"
                  value={values.end_time ?? ''}
                  onChange={(event) => set({ end_time: event.target.value || null })}
                />
              )}
            </Field>
          </>
        )}
        {!(isSeries && scope === 'one') && (
          <>
            <Field label={tr('Se répète', 'Repeats')} className={values.repeat === 'none' ? 'col-span-2' : ''}>
              {(control) => (
                <select
                  {...control}
                  className="field"
                  value={values.repeat}
                  onChange={(event) => set({ repeat: event.target.value as Repeat })}
                >
                  {Object.entries(REPEATS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            {values.repeat !== 'none' && (
              <Field
                label={tr("Jusqu'au", 'Until')}
                error={errorOn('until')}
                hint={tr('Fin du semestre, par exemple', 'The end of the semester, for example')}
              >
                {(control) => (
                  <input
                    {...control}
                    type="date"
                    className="field"
                    min={values.date}
                    value={values.repeat_until ?? ''}
                    onChange={(event) => set({ repeat_until: event.target.value || null })}
                  />
                )}
              </Field>
            )}
            {isSeries && row.exdates.length > 0 && (
              <p className="col-span-2 text-sm text-ink-2">
                {tr('Séances retirées : ', 'Removed dates: ')}
                {[...row.exdates].sort().map(fullDay).join(', ')}
              </p>
            )}
          </>
        )}
        <Field label={tr('Lieu', 'Place')} className="col-span-2 sm:col-span-1">
          {(control) => (
            <input
              {...control}
              dir="auto"
              className="field"
              autoComplete="off"
              value={values.location}
              onChange={(event) => set({ location: event.target.value })}
            />
          )}
        </Field>
        <Field label={tr('Lien de visioconférence', 'Video call link')} className="col-span-2 sm:col-span-1">
          {(control) => (
            <input
              {...control}
              inputMode="url"
              className="field"
              autoComplete="off"
              value={values.url}
              onChange={(event) => set({ url: event.target.value })}
            />
          )}
        </Field>
        <Field label="Notes" className="col-span-2">
          {(control) => (
            <textarea
              {...control}
              dir="auto"
              rows={2}
              className="field field-sizing-content"
              value={values.notes}
              onChange={(event) => set({ notes: event.target.value })}
            />
          )}
        </Field>
        {row && row.repeat === 'none' && row.date >= today() && <SaveForEvent event={row} />}
      </div>
    </Dialog>
  );
}

/** An event often costs money: a trip, a wedding, a conference. */
function SaveForEvent({ event }: { event: EventRow }) {
  const { currency } = useSettings();
  const goal = useTable('savings_goals').find((item) => item.event_id === event.id && item.status === 'open');
  const saved = savedByGoal(useTable('savings_moves')).get(goal?.id ?? '') ?? 0;
  return (
    <div className="col-span-2 flex flex-wrap items-center gap-3">
      <Button
        small
        icon={PiggyBank}
        onClick={() =>
          openDialog(
            goal
              ? { kind: 'save', goal, direction: 'in' }
              : { kind: 'goal', draft: { event_id: event.id, title: event.title, target_date: event.date } },
          )
        }
      >
        {goal ? tr('Mettre de côté', 'Set aside') : tr('Épargner pour cet événement', 'Save for this event')}
      </Button>
      {goal && (
        <span className="text-ink-2">
          {money(saved, currency)}
          {goal.target !== null && tr(` sur ${money(goal.target, currency)}`, ` of ${money(goal.target, currency)}`)}
        </span>
      )}
    </div>
  );
}

/** Keep the columns of the event, without the id and dates of the row it was copied from. */
function onlyFields(values: Values): Values {
  const keys = Object.keys(blankFields('events', values.date)) as (keyof Values)[];
  return Object.fromEntries(keys.map((key) => [key, values[key]])) as unknown as Values;
}
