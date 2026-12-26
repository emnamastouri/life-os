import { Check, X } from 'lucide-react';
import { toast } from '@/components/toast';
import { Button, cx } from '@/components/ui';
import { checkDays, uncheckDay } from '@/data/actions';
import type { Day } from '@/data/schema';
import { longDay, shortDay, shortWeekday, startOfWeek, weekday, weekdayName } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import type { Period, PeriodDay } from '@/lib/periods';
import { count } from '@/lib/text';

const LOOKS: Record<PeriodDay['state'], string> = {
  worked: 'border-fill bg-fill text-fill-ink',
  missed: 'border-transparent bg-sunken text-ink-2',
  off: 'border-transparent bg-sunken text-ink-2',
  coming: 'border-line-strong text-ink-2',
};

/** The attendance sheet of a period: one line a week, one box a day. */
export function DayTable({ period, today }: { period: Period; today: Day }) {
  const columns = [...new Set([...period.row.week_days, ...period.days.map((day) => weekday(day.date))])].sort();
  const weeks = [...new Set(period.days.map((day) => startOfWeek(day.date)))];
  const lastWorked = period.days.findLast((day) => day.state === 'worked')?.date ?? '';
  // Days forgotten since the last check, to fill at once. The missed ones before it stay as they are.
  const toFill = period.days.filter(
    (day) => day.date > lastWorked && day.date <= today && (day.state === 'missed' || day.state === 'coming'),
  );

  return (
    <div>
      <table className="w-full table-fixed border-separate border-spacing-1">
        <caption className="sr-only">{tr('Jours travaillés', 'Days worked')}</caption>
        <thead>
          <tr>
            {columns.map((day) => (
              <th key={day} scope="col" className="pb-0.5 text-center text-sm font-medium text-ink-2">
                {weekdayName(day)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week}>
              {columns.map((column) => {
                const day = period.days.find(({ date }) => weekday(date) === column && startOfWeek(date) === week);
                return (
                  <td key={column} className="p-0">
                    {day && (
                      <DayBox
                        day={day}
                        period={period}
                        today={today}
                        isFirst={day === period.days[0]}
                        isNarrow={columns.length > 5}
                      />
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-ink-2">
          {period.missed > 0
            ? tr(
                `${count(period.missed, 'jour manqué', 'jours manqués')}, ${period.missed > 1 ? 'ajoutés' : 'ajouté'} à la fin.`,
                `${count(period.missed, 'missed day')}, added at the end.`,
              )
            : tr(
                "Coche chaque jour travaillé. Un jour manqué s'ajoute à la fin.",
                'Check each day you worked. A missed day is added at the end.',
              )}
        </p>
        {toFill.length > 1 && (
          <Button
            small
            icon={Check}
            onClick={() =>
              toast(
                tr(
                  `${count(toFill.length, 'jour coché', 'jours cochés')}`,
                  `${count(toFill.length, 'day checked', 'days checked')}`,
                ),
                checkDays(
                  period.row,
                  toFill.map((day) => day.date),
                ),
              )
            }
          >
            {tr(`Cocher les ${toFill.length} jours jusqu'ici`, `Check all ${toFill.length} days so far`)}
          </Button>
        )}
      </div>
    </div>
  );
}

function DayBox({
  day,
  period,
  today,
  isFirst,
  isNarrow,
}: {
  day: PeriodDay;
  period: Period;
  today: Day;
  isFirst: boolean;
  /** Six or seven days a week: less room for the month on a phone. */
  isNarrow: boolean;
}) {
  const isWorked = day.state === 'worked';
  const isFuture = day.date > today;
  const isShort = isWorked && day.lessons.length < period.row.day_lessons;
  const number = Number(day.date.slice(8));
  const isDated = isFirst || number === 1;
  const label = [
    longDay(day.date),
    day.holiday,
    day.state === 'missed' && tr('manqué', 'missed'),
    isShort && count(day.lessons.length, tr('séance', 'lesson')),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <label
      title={label}
      className={cx(
        'flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 transition-[background-color,border-color,color,scale] duration-200',
        'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
        LOOKS[day.state],
        day.date === today && !isWorked && 'border-accent text-ink',
        isFuture && !isWorked ? 'border-dashed' : 'cursor-pointer active:scale-95',
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        aria-label={label}
        checked={isWorked}
        disabled={isFuture && !isWorked}
        onChange={() => {
          if (isWorked) {
            toast(
              tr(
                `${shortWeekday(day.date)} ${shortDay(day.date)} décoché`,
                `${shortWeekday(day.date)} ${shortDay(day.date)} unchecked`,
              ),
              uncheckDay(day.lessons),
            );
          } else checkDays(period.row, [day.date]);
        }}
      />
      <span
        className={cx('font-semibold whitespace-nowrap', isDated && isNarrow ? 'text-[11px] sm:text-sm' : 'text-sm')}
      >
        {isDated ? shortDay(day.date) : number}
      </span>
      <span className="flex h-4 items-center text-xs whitespace-nowrap">
        {isWorked ? (
          isShort ? (
            `${day.lessons.length}/${period.row.day_lessons}`
          ) : (
            <Check aria-hidden size={16} strokeWidth={3} className="pop-in" />
          )
        ) : day.state === 'missed' ? (
          <X aria-hidden size={15} />
        ) : day.state === 'off' ? (
          tr('Férié', 'Holiday')
        ) : (
          !isFuture && <span aria-hidden className="size-3.5 rounded-[4px] border-2 border-accent" />
        )}
      </span>
    </label>
  );
}
