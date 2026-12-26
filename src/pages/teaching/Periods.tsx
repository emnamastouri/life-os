import { CalendarCheck } from 'lucide-react';
import { openDialog } from '@/components/dialogs';
import { Badge, Button, Meter, Panel } from '@/components/ui';
import { useNow } from '@/data/hooks';
import type { LessonRow, StudentRow } from '@/data/schema';
import { mediumDay } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { currentPeriod, earliestEnd } from '@/lib/periods';
import { count } from '@/lib/text';

/** Where each institution that pays by period stands: lessons done, lessons left, and when to ask for the money. */
export function PeriodPanel({ student, lessons }: { student: StudentRow; lessons: LessonRow[] }) {
  const { today } = useNow();
  const period = currentPeriod(student, lessons);
  if (!period) return null;
  const done = period.lessons.length;
  const end = earliestEnd(student, lessons, today);
  const weeks = count(student.pay_weeks ?? 0, tr('semaine', 'week'));

  return (
    <Panel
      title={student.name}
      action={
        period.isOver ? (
          <Badge tone="good">{tr('Paiement à demander', 'Payment due')}</Badge>
        ) : (
          <span className="text-sm text-ink-2">{tr(`Payé toutes les ${weeks}`, `Paid every ${weeks}`)}</span>
        )
      }
    >
      <div className="grid gap-4 px-4 pb-5 sm:px-5">
        <div>
          <p className="mb-1.5">
            <span key={done} className="wide value-in inline-block text-[28px] leading-tight font-semibold">
              {done}
            </span>
            <span className="text-ink-2">{tr(` sur ${period.size} séances`, ` of ${period.size} lessons`)}</span>
          </p>
          <Meter
            value={done}
            max={period.size}
            label={tr(`Séances faites à ${student.name}`, `Lessons given at ${student.name}`)}
          />
          <p className="mt-1.5 text-sm text-ink-2">
            {period.isOver ? (
              <>
                {tr(
                  `Période terminée le ${mediumDay(period.lessons.at(-1)!.date)}.`,
                  `Period completed on ${mediumDay(period.lessons.at(-1)!.date)}.`,
                )}
                {period.next > 0 &&
                  tr(
                    ` ${count(period.next, 'séance compte', 'séances comptent')} déjà pour la suivante.`,
                    ` ${count(period.next, 'lesson already counts', 'lessons already count')} for the next one.`,
                  )}
              </>
            ) : (
              <>
                {tr(`Encore ${count(period.size - done, 'séance')}.`, `${count(period.size - done, 'lesson')} left.`)}
                {end &&
                  tr(` Paiement au plus tôt le ${mediumDay(end)}.`, ` Payment on ${mediumDay(end)} at the earliest.`)}
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            small
            look={period.isOver ? 'plain' : 'primary'}
            icon={CalendarCheck}
            onClick={() => openDialog({ kind: 'workdays', student })}
          >
            {tr('Noter mes séances', 'Log my lessons')}
          </Button>
          {done > 0 && (
            <Button
              small
              look={period.isOver ? 'primary' : 'plain'}
              onClick={() => openDialog({ kind: 'collect', student })}
            >
              {tr('Somme reçue', 'Payment received')}
            </Button>
          )}
        </div>
      </div>
    </Panel>
  );
}
