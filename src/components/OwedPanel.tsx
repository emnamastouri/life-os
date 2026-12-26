import type { ReactNode } from 'react';
import { useNow, usePeriods, useSettings, useTable } from '@/data/hooks';
import { daysBetween, duration, mediumDay, period as span } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { workCount } from '@/lib/labels';
import { listDebts, totalOwed, type Period } from '@/lib/periods';
import { count, money } from '@/lib/text';
import { openDialog } from './dialogs';
import { Button, Panel, Row } from './ui';

/** Everything the person worked for and has not received yet. It stays in sight until the last dinar. */
export function OwedPanel({ action }: { action?: ReactNode }) {
  const { today } = useNow();
  const { currency } = useSettings();
  const lessons = useTable('lessons');
  const students = useTable('students');
  const debts = listDebts(usePeriods(), lessons);
  if (debts.length === 0) return null;
  const { amount, isPartial } = totalOwed(debts);

  return (
    <Panel title={tr('On te doit', 'Owed to you')} action={action}>
      {amount > 0 && (
        <p className="px-4 pb-1 sm:px-5">
          {isPartial && <span className="text-ink-2">{tr('Au moins ', 'At least ')}</span>}
          <strong key={amount} className="wide value-in inline-block text-[28px] leading-tight font-semibold">
            {money(amount, currency)}
          </strong>
        </p>
      )}
      <ul className="pb-1">
        {debts.map((debt) => {
          const student = students.find(({ id }) => id === debt.studentId);
          const late = debt.period ? daysBetween(debt.since, today) : 0;
          return (
            <Row
              key={debt.period?.row.id ?? debt.studentId}
              title={student?.name ?? tr('Fiche supprimée', 'Record deleted')}
              meta={
                debt.period ? (
                  <>
                    <span>{span(debt.period.row.start_on, debt.period.lastDay)}</span>
                    <span>{receivedSoFar(debt.period, currency)}</span>
                    {late > 0 && (
                      <span className="font-medium text-bad">
                        {tr(`en retard de ${count(late, 'jour')}`, `${count(late, 'day')} late`)}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <span>
                      {workCount(debt.lessons)},{' '}
                      {duration(debt.lessons.reduce((total, lesson) => total + lesson.minutes, 0))}
                    </span>
                    <span>
                      {tr('depuis le ', 'since ')}
                      {mediumDay(debt.since)}
                    </span>
                  </>
                )
              }
              end={
                <>
                  {debt.amount !== null && debts.length > 1 && (
                    <span className="font-semibold">{money(debt.amount, currency)}</span>
                  )}
                  {student && (
                    <Button
                      small
                      onClick={() => openDialog({ kind: 'collect', student, target: debt.period?.row.id ?? 'work' })}
                    >
                      {tr('Somme reçue', 'Payment received')}
                    </Button>
                  )}
                </>
              }
            />
          );
        })}
      </ul>
    </Panel>
  );
}

function receivedSoFar({ row, received }: Period, currency: string): string {
  if (row.amount === null) {
    return received > 0
      ? tr(
          `${money(received, currency)} reçus, total à indiquer`,
          `${money(received, currency)} received, total to fill in`,
        )
      : tr('total à indiquer', 'total to fill in');
  }
  return received > 0
    ? tr(
        `${money(received, currency)} reçus sur ${money(row.amount, currency)}`,
        `${money(received, currency)} received of ${money(row.amount, currency)}`,
      )
    : tr('rien reçu', 'nothing received');
}
