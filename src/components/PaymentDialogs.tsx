import { useState } from 'react';
import { moveSavings, nextDueDate, payBill, payPeriod, recordPayment } from '@/data/actions';
import { usePeriods, useSettings, useTable } from '@/data/hooks';
import type { BillRow, StudentRow } from '@/data/schema';
import { own } from '@/lib/arabic';
import { duration, fullDay, mediumDay, period, today } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { WORK_KINDS, workCount } from '@/lib/labels';
import { workOutside } from '@/lib/periods';
import { money, roundMoney } from '@/lib/text';
import { Dialog } from './Dialog';
import { AmountInput, Field, Switch } from './fields';
import { toast } from './toast';
import { Button } from './ui';

export function PayDialog({ bill, onClose }: { bill: BillRow; onClose: () => void }) {
  const [amount, setAmount] = useState<number | null>(bill.amount);
  const [date, setDate] = useState(today());
  const next = nextDueDate(bill);
  const isValid = amount !== null && !Number.isNaN(amount) && date !== '';

  return (
    <Dialog
      title={tr(`Payer ${own(bill.title)}`, `Pay ${own(bill.title)}`)}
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

/** Beyond this, the list is folded: checking 40 lines one by one is rarely needed. */
const LONG_LIST = 8;

/** The sum pays for work outside any period. */
const WORK = 'work';

/** A sum was received: how much, from whom, and what it pays for: a period, or some lessons. */
export function CollectDialog({
  student,
  target,
  onClose,
}: {
  student?: StudentRow;
  target?: string;
  onClose: () => void;
}) {
  const { currency } = useSettings();
  const students = useTable('students');
  const [studentId, setStudentId] = useState(student?.id ?? '');
  const periods = usePeriods();
  const waiting = workOutside(useTable('lessons'), periods)
    .filter((lesson) => lesson.student_id === studentId)
    .sort((a, b) => a.date.localeCompare(b.date));
  // The oldest first: a sum pays what was owed before.
  const unpaid = periods.filter(({ row, isSettled }) => row.student_id === studentId && !isSettled).reverse();
  const [pickedTarget, setPickedTarget] = useState(target);
  const targetId = pickedTarget ?? unpaid[0]?.row.id ?? WORK;
  const paidPeriod = unpaid.find(({ row }) => row.id === targetId);
  const lessons = paidPeriod ? [] : waiting;
  const [isLast, setLast] = useState(false);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [isListOpen, setListOpen] = useState(false);
  const [date, setDate] = useState(today());
  const [typed, setTyped] = useState<number | null | undefined>(undefined);
  const goals = useTable('savings_goals').filter((goal) => goal.status === 'open');
  const [goalId, setGoalId] = useState('');
  const [aside, setAside] = useState<number | null>(null);

  const payer = students.find((candidate) => candidate.id === studentId);
  const paid = picked ?? lessons.map((lesson) => lesson.id);
  const chosen = lessons.filter((lesson) => paid.includes(lesson.id));
  const minutes = chosen.reduce((sum, lesson) => sum + lesson.minutes, 0);
  // When every amount is known, the total is proposed. What the person types always wins.
  const known = chosen.length > 0 && chosen.every((lesson) => lesson.amount !== null);
  const total = known ? roundMoney(chosen.reduce((sum, lesson) => sum + (lesson.amount ?? 0), 0)) : null;
  const amount = typed === undefined ? (paidPeriod?.isOver ? paidPeriod.rest : total) : typed;
  const left = paidPeriod && paidPeriod.rest !== null && amount !== null ? roundMoney(paidPeriod.rest - amount) : null;
  const closes = !!paidPeriod && isLast && left !== 0;
  const goal = goals.find((candidate) => candidate.id === goalId);
  const isAsideRight = !goal || (aside !== null && aside > 0 && aside <= (amount ?? 0));
  const isValid = amount !== null && amount > 0 && studentId !== '' && date !== '' && isAsideRight;

  return (
    <Dialog
      title={
        student
          ? tr(`Somme reçue : ${own(student.name)}`, `Payment received from ${own(student.name)}`)
          : tr('Somme reçue', 'Payment received')
      }
      onClose={onClose}
      unsaved={typed !== undefined}
      onSubmit={() => {
        if (!isValid || !payer) return;
        const undoPayment = paidPeriod
          ? payPeriod(payer, paidPeriod, { amount, date, isLast: closes })
          : recordPayment(payer, chosen, { amount, date });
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
                  setPickedTarget(undefined);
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
        {unpaid.length > 0 && (
          <Field label={tr('Pour', 'For')} className="col-span-2">
            {(control) => (
              <select
                {...control}
                className="field"
                value={paidPeriod ? targetId : WORK}
                onChange={(event) => setPickedTarget(event.target.value)}
              >
                {unpaid.map(({ row, lastDay, rest }) => (
                  <option key={row.id} value={row.id}>
                    {tr('Période du ', 'Period ')}
                    {period(row.start_on, lastDay)}
                    {rest !== null && tr(`, reste ${money(rest, currency)}`, `, ${money(rest, currency)} left`)}
                  </option>
                ))}
                <option value={WORK}>
                  {waiting.length > 0
                    ? tr(`Autre travail (${workCount(waiting)})`, `Other work (${workCount(waiting)})`)
                    : tr('Autre travail', 'Other work')}
                </option>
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
        {paidPeriod && (
          <div className="col-span-2 grid gap-2">
            {isValid && (
              <p className="text-ink-2" role="status">
                {closes
                  ? tr(
                      `La période vaut donc ${money(paidPeriod.received + amount, currency)} en tout.`,
                      `The period is then worth ${money(paidPeriod.received + amount, currency)} in total.`,
                    )
                  : left === null
                    ? tr(
                        "Le total de cette période n'est pas encore indiqué.",
                        'The total of this period is not filled in yet.',
                      )
                    : left > 0
                      ? tr(
                          `Il restera ${money(left, currency)} à recevoir.`,
                          `${money(left, currency)} will be left to receive.`,
                        )
                      : left === 0
                        ? tr('La période sera entièrement payée.', 'The period will be fully paid.')
                        : tr(
                            `C'est ${money(-left, currency)} de plus que prévu.`,
                            `This is ${money(-left, currency)} more than expected.`,
                          )}
              </p>
            )}
            {left !== 0 && (
              <Switch
                label={tr("C'est le dernier paiement de cette période", 'This is the last payment for this period')}
                checked={isLast}
                onChange={setLast}
              />
            )}
          </div>
        )}
        {studentId !== '' && !paidPeriod && lessons.length === 0 && (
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
