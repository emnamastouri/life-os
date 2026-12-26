import { useState } from 'react';
import { moveSavings, nextDueDate, payBill, recordPayment } from '@/data/actions';
import { useSettings, useTable } from '@/data/hooks';
import type { BillRow, LessonRow, StudentRow } from '@/data/schema';
import { duration, fullDay, mediumDay, period, today } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { isUnpaid, WORK_KINDS, workCount } from '@/lib/labels';
import { currentPeriod } from '@/lib/periods';
import { money, roundMoney } from '@/lib/text';
import { Dialog } from './Dialog';
import { AmountInput, Field } from './fields';
import { toast } from './toast';
import { Button } from './ui';

export function PayDialog({ bill, onClose }: { bill: BillRow; onClose: () => void }) {
  const [amount, setAmount] = useState<number | null>(bill.amount);
  const [date, setDate] = useState(today());
  const next = nextDueDate(bill);
  const isValid = amount !== null && !Number.isNaN(amount) && date !== '';

  return (
    <Dialog
      title={tr(`Payer ${bill.title}`, `Pay ${bill.title}`)}
      onClose={onClose}
      onSubmit={() => {
        if (!isValid) return;
        toast(
          tr('Facture payée et ajoutée aux dépenses', 'Bill paid and added to your expenses'),
          payBill(bill, { amount, date }),
        );
        onClose();
      }}
      footer={
        <Button look="primary" type="submit" disabled={!isValid}>
          {tr('Marquer comme payée', 'Mark as paid')}
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Field label={tr('Montant payé', 'Amount paid')}>
          {(control) => <AmountInput {...control} value={amount} onChange={setAmount} />}
        </Field>
        <Field label={tr('Payée le', 'Paid on')}>
          {(control) => (
            <input
              {...control}
              type="date"
              className="field"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          )}
        </Field>
        {next && (
          <p className="col-span-2 text-sm text-ink-2">
            {tr('Prochaine échéance : ', 'Next due date: ')}
            {fullDay(next)}.
          </p>
        )}
      </div>
    </Dialog>
  );
}

/**
 * What a sum probably pays for. An institution with a rhythm pays one period at a time, and the rest separately.
 * Otherwise, everything that is waiting.
 */
function paidWith(student: StudentRow | undefined, waiting: LessonRow[], extras: boolean): string[] {
  const period = student && currentPeriod(student, waiting);
  const other = waiting.filter((lesson) => lesson.kind !== 'lesson');
  const rows = !period ? waiting : extras || period.lessons.length === 0 ? other : period.lessons;
  return rows.map((lesson) => lesson.id);
}

/** Beyond this, the list is folded: checking 40 lines one by one is rarely needed. */
const LONG_LIST = 8;

/** A sum was received: how much, from whom, and which lessons it pays for. */
export function CollectDialog({
  student,
  extras = false,
  onClose,
}: {
  student?: StudentRow;
  extras?: boolean;
  onClose: () => void;
}) {
  const { currency } = useSettings();
  const students = useTable('students');
  const [studentId, setStudentId] = useState(student?.id ?? '');
  const lessons = useTable('lessons')
    .filter((lesson) => lesson.student_id === studentId && isUnpaid(lesson))
    .sort((a, b) => a.date.localeCompare(b.date));
  const [picked, setPicked] = useState<string[] | null>(null);
  const [isListOpen, setListOpen] = useState(false);
  const [date, setDate] = useState(today());
  const [typed, setTyped] = useState<number | null | undefined>(undefined);
  const goals = useTable('savings_goals').filter((goal) => goal.status === 'open');
  const [goalId, setGoalId] = useState('');
  const [aside, setAside] = useState<number | null>(null);

  const payer = students.find((candidate) => candidate.id === studentId);
  const paid = picked ?? paidWith(payer, lessons, extras);
  const chosen = lessons.filter((lesson) => paid.includes(lesson.id));
  const minutes = chosen.reduce((sum, lesson) => sum + lesson.minutes, 0);
  // When every amount is known, the total is proposed. What the person types always wins.
  const known = chosen.length > 0 && chosen.every((lesson) => lesson.amount !== null);
  const total = known ? roundMoney(chosen.reduce((sum, lesson) => sum + (lesson.amount ?? 0), 0)) : null;
  const amount = typed === undefined ? total : typed;
  const goal = goals.find((candidate) => candidate.id === goalId);
  const isAsideRight = !goal || (aside !== null && aside > 0 && aside <= (amount ?? 0));
  const isValid = amount !== null && amount > 0 && studentId !== '' && date !== '' && isAsideRight;

  return (
    <Dialog
      title={
        student
          ? tr(`Somme reçue de ${student.name}`, `Payment received from ${student.name}`)
          : tr('Somme reçue', 'Payment received')
      }
      onClose={onClose}
      unsaved={typed !== undefined}
      onSubmit={() => {
        if (!isValid || !payer) return;
        const undoPayment = recordPayment(payer, chosen, { amount, date });
        const undoSaving = goal && aside ? moveSavings(goal, { amount: aside, date }) : undefined;
        toast(tr('Somme ajoutée aux revenus', 'Payment added to your income'), () => {
          undoPayment();
          undoSaving?.();
        });
        onClose();
      }}
      footer={
        <Button look="primary" type="submit" disabled={!isValid}>
          {tr('Enregistrer', 'Save')}
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        {!student && (
          <Field label={tr('De la part de', 'From')} className="col-span-2">
            {(control) => (
              <select
                {...control}
                className="field"
                value={studentId}
                onChange={(event) => {
                  setStudentId(event.target.value);
                  setPicked(null);
                }}
              >
                <option value="">{tr('Choisir…', 'Choose…')}</option>
                {[...students]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
              </select>
            )}
          </Field>
        )}
        <Field
          label={tr('Somme', 'Amount')}
          hint={
            isValid && minutes > 0
              ? tr(
                  `Environ ${money((amount / minutes) * 60, currency)} de l'heure pour ${duration(minutes)}`,
                  `About ${money((amount / minutes) * 60, currency)} an hour for ${duration(minutes)}`,
                )
              : undefined
          }
        >
          {(control) => <AmountInput {...control} data-autofocus value={amount} onChange={setTyped} />}
        </Field>
        <Field label={tr('Reçue le', 'Received on')}>
          {(control) => (
            <input
              {...control}
              type="date"
              className="field"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          )}
        </Field>
        {studentId !== '' && lessons.length === 0 && (
          <p className="col-span-2 text-ink-2">
            {tr(
              'Aucun travail en attente de paiement. La somme sera simplement ajoutée aux revenus.',
              'No work is waiting for payment. The amount will simply be added to your income.',
            )}
          </p>
        )}
        {lessons.length > 0 && (
          <fieldset className="col-span-2">
            <legend className="text-sm font-medium text-ink-2">
              {tr('Payé avec cette somme', 'Paid with this amount')}
            </legend>
            {lessons.length > LONG_LIST && (
              <div className="flex items-center justify-between gap-3 py-1">
                <p>
                  {workCount(chosen)}
                  {chosen.length > 0 && (
                    <span className="block text-sm text-ink-2">{period(chosen[0]!.date, chosen.at(-1)!.date)}</span>
                  )}
                </p>
                <Button small aria-expanded={isListOpen} onClick={() => setListOpen(!isListOpen)}>
                  {isListOpen ? tr('Replier', 'Hide') : tr('Choisir', 'Choose')}
                </Button>
              </div>
            )}
            <ul className="divide-y divide-line" hidden={lessons.length > LONG_LIST && !isListOpen}>
              {lessons.map((lesson) => (
                <li key={lesson.id}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 py-1">
                    <input
                      type="checkbox"
                      className="size-5 accent-(--accent)"
                      checked={paid.includes(lesson.id)}
                      onChange={(event) =>
                        setPicked(event.target.checked ? [...paid, lesson.id] : paid.filter((id) => id !== lesson.id))
                      }
                    />
                    <span className="min-w-0 flex-1">
                      {mediumDay(lesson.date)}{' '}
                      <span className="text-ink-2">
                        {[
                          lesson.kind !== 'lesson' && WORK_KINDS[lesson.kind],
                          duration(lesson.minutes),
                          lesson.subject,
                          lesson.place,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </span>
                    {lesson.amount !== null && <span className="font-medium">{money(lesson.amount, currency)}</span>}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        {goals.length > 0 && (
          <Field
            label={tr('En mettre une partie de côté', 'Set part of it aside')}
            className={goal ? '' : 'col-span-2'}
          >
            {(control) => (
              <select {...control} className="field" value={goalId} onChange={(event) => setGoalId(event.target.value)}>
                <option value="">{tr('Non', 'None')}</option>
                {goals.map(({ id, title }) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        {goal && (
          <Field
            label={tr('Somme de côté', 'Amount set aside')}
            error={
              aside !== null && amount !== null && aside > amount
                ? tr('Plus que la somme reçue.', 'More than the amount received.')
                : undefined
            }
          >
            {(control) => <AmountInput {...control} value={aside} onChange={setAside} />}
          </Field>
        )}
      </div>
    </Dialog>
  );
}
