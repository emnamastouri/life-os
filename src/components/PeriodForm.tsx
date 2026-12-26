import { useState } from 'react';
import { useNow, usePeriods, useSettings, useTable } from '@/data/hooks';
import type { Fields, PayPeriodRow } from '@/data/schema';
import { mediumDay } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { listDebts, nextPeriod, plannedEnd } from '@/lib/periods';
import { money } from '@/lib/text';
import { RowForm } from './RowForm';
import { toast } from './toast';

const clamp = (value: number | null, min: number, max: number): number => Math.min(max, Math.max(min, value ?? min));

/** The first day, the day the money should come, and what was agreed. */
export function PeriodForm({
  row,
  studentId,
  onSaved,
  onClose,
}: {
  row?: PayPeriodRow;
  studentId?: string;
  onSaved?: (id: string) => void;
  onClose: () => void;
}) {
  const { today } = useNow();
  const { currency } = useSettings();
  const students = useTable('students');
  const lessons = useTable('lessons');
  const periods = usePeriods();
  // The payment date follows the first day until the person types one.
  const [typed] = useState({ due: !!row });
  const choices = students
    .filter(({ id, kind, active }) => (kind === 'institution' && active) || id === (row?.student_id ?? studentId))
    .sort((a, b) => a.name.localeCompare(b.name));
  const fill = (id: string): Partial<Fields<'pay_periods'>> => {
    const student = students.find((candidate) => candidate.id === id);
    return student ? nextPeriod(student, periods, lessons, today) : {};
  };
  const first = studentId ?? (choices.length === 1 ? choices[0]!.id : '');
  const [draft] = useState(() => ({
    days: 20,
    week_days: [1, 2, 3, 4, 5],
    day_lessons: 2,
    minutes: 90,
    ...fill(first),
  }));

  return (
    <RowForm
      table="pay_periods"
      row={row}
      draft={{ ...draft, student_id: first }}
      onClose={onClose}
      titles={{
        create: tr('Nouvelle période', 'New period'),
        edit: tr('Modifier la période', 'Edit the period'),
        removed: tr('Période supprimée', 'Period deleted'),
      }}
      fields={[
        {
          key: 'student_id',
          label: tr('Établissement', 'Institution'),
          type: 'select',
          options: Object.fromEntries(choices.map(({ id, name }) => [id, name])),
          required: true,
          when: () => choices.length > 1,
        },
        { key: 'start_on', label: tr('Date de début', 'Start date'), type: 'date', required: true, half: true },
        {
          key: 'due_on',
          label: tr('Paiement estimé le', 'Estimated payment on'),
          type: 'date',
          required: true,
          half: true,
        },
        {
          key: 'amount',
          label: tr('Total prévu', 'Expected total'),
          type: 'amount',
          hint: tr('Laisse vide si tu ne le connais pas encore.', 'Leave empty if you do not know it yet.'),
        },
        { key: 'days', label: tr('Jours à travailler', 'Days to work'), type: 'integer', required: true, half: true },
        {
          key: 'day_lessons',
          label: tr('Séances par jour', 'Lessons a day'),
          type: 'integer',
          required: true,
          half: true,
        },
        {
          key: 'week_days',
          label: tr('Jours de la semaine', 'Days of the week'),
          type: 'weekdays',
          required: true,
          hint: (v) =>
            v.start_on && v.days && v.week_days.length > 0
              ? tr(
                  `Dernier jour si tu n'en manques aucun : ${mediumDay(plannedEnd({ ...v, days: clamp(v.days, 1, 366) }))}`,
                  `Last day if you miss none: ${mediumDay(plannedEnd({ ...v, days: clamp(v.days, 1, 366) }))}`,
                )
              : undefined,
        },
        {
          key: 'minutes',
          label: tr("Durée d'une séance (minutes)", 'Length of a lesson (minutes)'),
          type: 'integer',
          required: true,
        },
        { key: 'notes', label: 'Notes', type: 'long' },
      ]}
      derive={(values, changed) => {
        if (changed === 'student_id' && !row) return fill(values.student_id);
        if (changed === 'due_on') typed.due = true;
        const moves = changed === 'start_on' || changed === 'days' || changed === 'week_days';
        if (typed.due || !moves || !values.start_on || !values.days || values.week_days.length === 0) return {};
        return { due_on: plannedEnd({ ...values, days: clamp(values.days, 1, 366) }) };
      }}
      prepare={(values) => ({
        ...values,
        days: clamp(values.days, 1, 366),
        day_lessons: clamp(values.day_lessons, 1, 12),
        minutes: clamp(values.minutes, 1, 1440),
        amount: values.amount || null,
        due_on: values.due_on < values.start_on ? values.start_on : values.due_on,
      })}
      extra={(values) => {
        const debt = listDebts(periods, []).filter(({ studentId: id }) => id === values.student_id && !row);
        const rest = debt.reduce((total, { amount }) => total + (amount ?? 0), 0);
        return (
          rest > 0 && (
            <p className="rounded-xl bg-warn-soft px-3.5 py-2.5 font-medium text-warn">
              {tr(
                `Il reste ${money(rest, currency)} à recevoir d'avant. Ce reste s'affichera jusqu'au paiement.`,
                `${money(rest, currency)} is still owed from before. It stays in sight until it is paid.`,
              )}
            </p>
          )
        );
      }}
      onSaved={({ id }, isNew) => {
        onSaved?.(id);
        if (isNew) toast(tr('Période créée', 'Period created'));
      }}
    />
  );
}
