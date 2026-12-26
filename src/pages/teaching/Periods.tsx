import { HandCoins, Pencil, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { openDialog } from '@/components/dialogs';
import { Badge, Button, IconButton, Meter, Panel } from '@/components/ui';
import { useNow, useSettings } from '@/data/hooks';
import type { StudentRow } from '@/data/schema';
import { fullDay, mediumDay, period as span } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { mainPeriod, type Period } from '@/lib/periods';
import { count, money, roundMoney } from '@/lib/text';
import { DayTable } from './DayTable';

/** The periods of one institution: days worked, sums received, and what is still owed. */
export function PeriodPanel({ student, periods }: { student: StudentRow; periods: Period[] }) {
  const { today } = useNow();
  const { currency } = useSettings();
  const [picked, setPicked] = useState<string | null>(null);
  const period = periods.find(({ row }) => row.id === picked) ?? mainPeriod(periods, today) ?? periods[0]!;
  const { row, worked, received, rest, payments, isOver, isSettled } = period;
  // What the older periods still owe: it stays in sight while a new one runs.
  const before = roundMoney(
    periods
      .filter((other) => other.isOver && other.row.start_on < row.start_on)
      .reduce((total, other) => total + (other.rest ?? 0), 0),
  );
  const isLate = isOver && !isSettled && period.expectedOn < today;

  return (
    <Panel
      title={student.name}
      action={
        <Button
          small
          icon={Plus}
          onClick={() => openDialog({ kind: 'period', studentId: student.id, onSaved: (id) => setPicked(id) })}
        >
          {tr('Nouvelle période', 'New period')}
        </Button>
      }
    >
      <div className="grid gap-5 px-4 pt-1 pb-5 sm:px-5">
        <div className="flex items-end gap-2">
          {periods.length > 1 ? (
            <label className="min-w-0 flex-1 sm:max-w-sm">
              <span className="mb-1 block text-sm font-medium text-ink-2">{tr('Période', 'Period')}</span>
              <select className="field" value={row.id} onChange={(event) => setPicked(event.target.value)}>
                {periods.map((other) => (
                  <option key={other.row.id} value={other.row.id}>
                    {span(other.row.start_on, other.lastDay)}
                    {other.isSettled
                      ? tr(', payée', ', paid')
                      : other.isOver && other.rest !== null
                        ? tr(`, reste ${money(other.rest, currency)}`, `, ${money(other.rest, currency)} left`)
                        : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="flex-1 py-2 font-medium">{span(row.start_on, period.lastDay)}</p>
          )}
          <IconButton
            icon={Pencil}
            label={tr('Modifier la période', 'Edit the period')}
            onClick={() => openDialog({ kind: 'period', studentId: student.id, row })}
          />
        </div>

        <div>
          <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
            <p>
              <span key={worked} className="wide value-in inline-block text-[28px] leading-tight font-semibold">
                {worked}
              </span>
              <span className="text-ink-2">
                {tr(
                  ` sur ${count(row.days, 'jour travaillé', 'jours travaillés')}`,
                  ` of ${count(row.days, 'day')} worked`,
                )}
              </span>
            </p>
            {isSettled ? (
              <Badge tone="good">{tr('Tout est payé', 'Fully paid')}</Badge>
            ) : isLate ? (
              <Badge tone="bad">{tr('Paiement en retard', 'Payment late')}</Badge>
            ) : (
              isOver && <Badge tone="warn">{tr('Paiement à demander', 'Payment due')}</Badge>
            )}
          </div>
          <Meter
            value={worked}
            max={row.days}
            label={tr(`Jours travaillés à ${student.name}`, `Days worked at ${student.name}`)}
          />
          <p className="mt-1.5 text-sm text-ink-2">
            {tr('Début : ', 'Start: ')}
            {fullDay(row.start_on)}. {tr('Paiement estimé : ', 'Estimated payment: ')}
            <span className="font-medium text-ink">{fullDay(period.expectedOn)}</span>
            {period.expectedOn > row.due_on &&
              tr(` (prévu au départ le ${mediumDay(row.due_on)})`, ` (first planned on ${mediumDay(row.due_on)})`)}
            .
          </p>
        </div>

        <DayTable period={period} today={today} />

        <div>
          <dl className="grid grid-cols-3 gap-3 border-t border-line pt-4">
            <Figure label="Total">
              {row.amount === null ? (
                <button
                  type="button"
                  className="text-start text-base font-semibold text-accent hover:underline"
                  onClick={() => openDialog({ kind: 'period', studentId: student.id, row })}
                >
                  {tr('À indiquer', 'To fill in')}
                </button>
              ) : (
                money(row.amount, currency)
              )}
            </Figure>
            <Figure label={tr('Reçu', 'Received')}>{money(received, currency)}</Figure>
            <Figure label={tr('Reste', 'Left')}>{rest === null ? '?' : money(rest, currency)}</Figure>
          </dl>
          {before > 0 && (
            <p className="mt-3 rounded-xl bg-warn-soft px-3.5 py-2.5 font-medium text-warn">
              {tr(
                `Plus ${money(before, currency)} des périodes d'avant`,
                `And ${money(before, currency)} from earlier periods`,
              )}
              {rest !== null &&
                tr(` : ${money(before + rest, currency)} en tout.`, `: ${money(before + rest, currency)} in total.`)}
              {rest === null && '.'}
            </p>
          )}
          {payments.length > 0 && (
            <ul className="mt-3 divide-y divide-line">
              {payments.map((payment) => (
                <li key={payment.id} className="flex min-h-11 items-center gap-3">
                  <span className="flex-1">
                    {tr('Reçu le ', 'Received on ')}
                    {mediumDay(payment.date)}
                  </span>
                  <span className="font-semibold">{money(payment.amount, currency)}</span>
                  <IconButton
                    icon={Pencil}
                    size={16}
                    label={tr(
                      `Modifier la somme du ${mediumDay(payment.date)}`,
                      `Edit the payment of ${mediumDay(payment.date)}`,
                    )}
                    onClick={() => openDialog({ kind: 'transaction', row: payment })}
                  />
                </li>
              ))}
            </ul>
          )}
          {!isSettled && (
            <Button
              className="mt-3"
              look={isOver ? 'primary' : 'plain'}
              icon={HandCoins}
              onClick={() => openDialog({ kind: 'collect', student, target: row.id })}
            >
              {isOver ? tr('Somme reçue', 'Payment received') : tr('Ajouter un acompte', 'Add an advance')}
            </Button>
          )}
        </div>
      </div>
    </Panel>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="wide text-lg font-semibold sm:text-xl">{children}</dd>
    </div>
  );
}
