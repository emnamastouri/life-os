import { ChevronLeft, ChevronRight, Droplet, Plus } from 'lucide-react';
import { useState } from 'react';
import { openDialog } from '@/components/dialogs';
import { Switch } from '@/components/fields';
import { dayBefore } from '@/components/HealthDialogs';
import { toast } from '@/components/toast';
import { Button, cx, Empty, Feature, IconButton, Panel, Stat } from '@/components/ui';
import { endCycle, saveSettings, startCycle } from '@/data/actions';
import { useNow, useSettings, useTable } from '@/data/hooks';
import type { Day } from '@/data/schema';
import {
  addDays,
  addMonths,
  capitalize,
  dayAndMonth,
  daysBetween,
  endOfMonth,
  fullDay,
  longDay,
  monthYear,
  period,
  range,
  startOfMonth,
  startOfWeek,
  twoDays,
  weekdayName,
} from '@/lib/dates';
import { readCycles, unfinished, type Cycle, type Cycles } from '@/lib/health';
import { tr } from '@/lib/i18n';
import { count } from '@/lib/text';

const days = (n: number): string => count(n, tr('jour', 'day'));
const SHORT = 8;

export function CycleTab() {
  const { today } = useNow();
  const { cycle_alert } = useSettings();
  const cycles = readCycles(useTable('cycles'), today);
  const forgotten = unfinished(cycles);
  const hasCycles = cycles.status !== 'none';

  return (
    <>
      <Feature className="mb-5">
        <div className="grid gap-5 px-5 py-5 sm:px-6 lg:max-w-[70%]">
          <div>
            <p className="wide value-in text-[34px] leading-[1.1] font-bold sm:text-[46px]">
              {!hasCycles
                ? tr('Quand ont commencé tes dernières règles ?', 'When did your last period start?')
                : cycles.status === 'ongoing'
                  ? tr(`Règles, jour ${cycles.day}`, `Period, day ${cycles.day}`)
                  : tr(`Jour ${cycles.day} du cycle`, `Day ${cycles.day} of the cycle`)}
            </p>
            <p className="mt-2 max-w-[56ch] font-medium text-pretty">{explain(cycles)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {cycles.status === 'ongoing' && cycles.list[0]!.row.end_on === null ? (
              <LastDay cycle={cycles.list[0]!} today={today} />
            ) : (
              <>
                <Button
                  icon={Droplet}
                  onClick={() => toast(tr('Premier jour noté', 'First day noted'), startCycle(today))}
                >
                  {tr("Mes règles commencent aujourd'hui", 'My period starts today')}
                </Button>
                <Button look="quiet" onClick={() => openDialog({ kind: 'cycle' })}>
                  {tr('Un autre jour', 'Another day')}
                </Button>
              </>
            )}
          </div>
          {hasCycles && (
            <div className="flex flex-wrap gap-x-8 gap-y-3 sm:gap-x-12">
              <Stat
                label={tr('Cycle habituel', 'Usual cycle')}
                value={days(cycles.length)}
                note={
                  cycles.extremes &&
                  tr(
                    `entre ${cycles.extremes[0]} et ${cycles.extremes[1]} jours`,
                    `between ${cycles.extremes[0]} and ${cycles.extremes[1]} days`,
                  )
                }
              />
              <Stat label={tr('Durée des règles', 'Length of a period')} value={days(cycles.days)} />
            </div>
          )}
        </div>
      </Feature>

      {forgotten && (
        <div role="status" className="enter mb-5 flex flex-wrap items-center gap-3 rounded-card bg-warn-soft px-5 py-3">
          <p className="me-auto text-warn">
            {tr(
              `Le dernier jour des règles du ${dayAndMonth(forgotten.start_on)} n'est pas noté.`,
              `The last day of the period of ${dayAndMonth(forgotten.start_on)} is not noted.`,
            )}
          </p>
          <Button small onClick={() => openDialog({ kind: 'cycle', row: forgotten })}>
            {tr('Le noter', 'Note it')}
          </Button>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Calendar cycles={cycles} today={today} />
        <div className="grid gap-5">
          <History cycles={cycles} />
          <Panel>
            <div className="px-4 py-3 sm:px-5">
              <Switch
                label={tr('Me prévenir avant mes règles', 'Tell me before my period')}
                checked={cycle_alert}
                onChange={(on) => saveSettings({ cycle_alert: on })}
              />
              <p className="text-sm text-ink-2">
                {tr(
                  "Dans Aujourd'hui et dans le résumé du matin. D'autres personnes peuvent voir ton écran, alors c'est éteint au départ.",
                  'In Today and in the morning summary. Other people may see your screen, so it is off at first.',
                )}
              </p>
            </div>
          </Panel>
          <p className="px-1 text-sm text-pretty text-ink-2">
            {tr(
              'Ces dates sont des estimations, pas un moyen de contraception. Parles-en à un médecin si tes règles manquent 3 mois, durent plus de 7 jours, ou si tes cycles dépassent souvent 35 jours.',
              'These dates are estimates, not a method of contraception. Talk to a doctor if your period is missing for 3 months, lasts more than 7 days, or if your cycles are often longer than 35 days.',
            )}
          </p>
        </div>
      </div>
    </>
  );
}

function explain({ status, next, window: likely }: Cycles): string {
  if (status === 'none' || !next || !likely) {
    return tr(
      'Note ce premier jour, puis les suivants. Après deux ou trois cycles, les prévisions deviennent les tiennes.',
      'Note that first day, then the next ones. After two or three cycles, the forecast becomes your own.',
    );
  }
  const [first, end] = likely;
  switch (status) {
    case 'due':
      return tr(
        `Tes règles peuvent commencer d'un jour à l'autre, jusqu'au ${longDay(end)} environ.`,
        `Your period may start any day now, until about ${longDay(end)}.`,
      );
    case 'late':
      return tr(
        `Plus tard que d'habitude : elles étaient attendues entre ${twoDays(first, end)}. Le stress, la fatigue, un voyage ou un changement de poids suffisent souvent à les décaler.`,
        `Later than usual: it was expected between ${twoDays(first, end)}. Stress, tiredness, a trip or a change of weight is often enough to delay it.`,
      );
    case 'lost':
      return tr(
        'Rien de noté depuis plus de 3 mois. Si tes règles ne sont pas venues, parles-en à un médecin. Sinon, ajoute-les ici.',
        'Nothing noted for more than 3 months. If your period did not come, talk to a doctor. Otherwise, add it here.',
      );
    default:
      return tr(
        `Prochaines règles vers le ${longDay(next)}, entre ${twoDays(first, end)}.`,
        `Next period around ${longDay(next)}, between ${twoDays(first, end)}.`,
      );
  }
}

function LastDay({ cycle, today }: { cycle: Cycle; today: Day }) {
  const yesterday = dayBefore(cycle.row, today);
  const end = (day: Day): void => toast(tr('Dernier jour noté', 'Last day noted'), endCycle(cycle.row, day));
  return (
    <>
      <span className="font-medium">{tr('Dernier jour :', 'Last day:')}</span>
      <Button onClick={() => end(today)}>{tr("Aujourd'hui", 'Today')}</Button>
      {yesterday && <Button onClick={() => end(yesterday)}>{tr('Hier', 'Yesterday')}</Button>}
      <Button look="quiet" onClick={() => openDialog({ kind: 'cycle', row: cycle.row })}>
        {tr('Un autre jour', 'Another day')}
      </Button>
    </>
  );
}

function Calendar({ cycles, today }: { cycles: Cycles; today: Day }) {
  const [month, setMonth] = useState(startOfMonth(today));
  const noted = new Set(
    useTable('health_days')
      .filter((day) => day.flow > 0 || day.symptoms.length > 0 || day.notes)
      .map((day) => day.date),
  );
  const first = startOfWeek(month);
  const weeks = Math.ceil((daysBetween(first, endOfMonth(month)) + 1) / 7);
  const isMaybe = (day: Day): boolean => {
    const [likely] = cycles.forecast;
    return (
      !!likely &&
      !!cycles.window &&
      day > today &&
      day >= cycles.window[0] &&
      day <= addDays(cycles.window[1], cycles.days - 1)
    );
  };

  return (
    <Panel
      title={capitalize(monthYear(month))}
      action={
        <div className="flex items-center">
          {month !== startOfMonth(today) && (
            <Button look="quiet" small onClick={() => setMonth(startOfMonth(today))}>
              {tr("Aujourd'hui", 'Today')}
            </Button>
          )}
          <IconButton
            icon={ChevronLeft}
            label={tr('Mois précédent', 'Previous month')}
            onClick={() => setMonth(addMonths(month, -1))}
          />
          <IconButton
            icon={ChevronRight}
            label={tr('Mois suivant', 'Next month')}
            onClick={() => setMonth(addMonths(month, 1))}
          />
        </div>
      }
    >
      <div className="px-3 pb-4 sm:px-4">
        <div aria-hidden className="grid grid-cols-7 text-center text-xs text-ink-2">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <span key={n} className="py-1.5">
              {weekdayName(n)}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {range(first, weeks * 7).map((day) => {
            if (day.slice(0, 7) !== month.slice(0, 7)) return <span key={day} />;
            const cycle = cycles.list.find((one) => one.row.start_on <= day && one.end >= day);
            const isPlanned = !cycle && cycles.forecast.some(({ start, end }) => start <= day && end >= day);
            const isStart = cycle?.row.start_on === day;
            const isEnd = cycle?.end === day;
            const state = cycle
              ? tr(', règles', ', period')
              : isPlanned
                ? tr(', règles prévues', ', period expected')
                : isMaybe(day)
                  ? tr(', règles possibles', ', period possible')
                  : '';
            return (
              <button
                key={day}
                type="button"
                disabled={day > today}
                aria-label={`${longDay(day)}${state}`}
                aria-current={day === today ? 'date' : undefined}
                className={cx(
                  'relative flex h-11 items-center justify-center font-medium transition-colors',
                  cycle
                    ? cx('bg-fill text-fill-ink', isStart && 'rounded-s-full', isEnd && 'rounded-e-full')
                    : isPlanned
                      ? 'rounded-full border-2 border-dashed border-accent text-accent'
                      : isMaybe(day)
                        ? 'bg-accent-soft text-accent'
                        : cx('rounded-full', day > today ? 'text-ink-3' : 'hover:bg-sunken'),
                )}
                onClick={() => openDialog({ kind: 'health-day', date: day })}
              >
                <span
                  className={cx(
                    'flex size-8 items-center justify-center rounded-full',
                    day === today && 'ring-2 ring-current',
                  )}
                >
                  {Number(day.slice(8))}
                </span>
                {noted.has(day) && <span aria-hidden className="absolute bottom-0.5 size-1 rounded-full bg-current" />}
              </button>
            );
          })}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded-full bg-fill" />
            {tr('Règles', 'Period')}
          </li>
          {cycles.forecast.length > 0 && (
            <>
              <li className="flex items-center gap-1.5">
                <span aria-hidden className="size-3 rounded-full border-[1.5px] border-dashed border-accent" />
                {tr('Prévues', 'Expected')}
              </li>
              <li className="flex items-center gap-1.5">
                <span aria-hidden className="size-3 rounded-full bg-accent-soft" />
                {tr('Possibles', 'Possible')}
              </li>
            </>
          )}
        </ul>
        <p className="mt-2 text-sm text-ink-2">
          {tr(
            'Touche un jour passé pour noter tes règles, tes symptômes ou ton poids.',
            'Tap a past day to note your period, your symptoms or your weight.',
          )}
        </p>
      </div>
    </Panel>
  );
}

/** Each cycle as a line: the days of the period, then the days until the next one. */
function History({ cycles }: { cycles: Cycles }) {
  const [isOpen, setOpen] = useState(false);
  const { list, day } = cycles;
  const longest = Math.max(45, ...list.map((cycle) => cycle.length ?? 0).filter((length) => length <= 60));
  const share = (n: number): string => `${Math.min(100, (n / longest) * 100)}%`;
  return (
    <Panel
      title={tr('Mes cycles', 'My cycles')}
      action={
        <Button look="quiet" small icon={Plus} onClick={() => openDialog({ kind: 'cycle' })}>
          {tr('Ajouter', 'Add')}
        </Button>
      }
    >
      {list.length === 0 ? (
        <Empty>{tr('Tes règles notées apparaîtront ici.', 'The periods you note will appear here.')}</Empty>
      ) : (
        <>
          <ul className="px-2 pb-2 sm:px-3">
            {(isOpen ? list : list.slice(0, SHORT)).map((cycle, i) => {
              const length = cycle.length ?? day;
              const bleeding = daysBetween(cycle.row.start_on, cycle.end) + 1;
              return (
                <li key={cycle.row.id} className={cx(i > 0 && 'border-t border-line')}>
                  <button
                    type="button"
                    className="grid w-full gap-1.5 rounded-lg px-2 py-2.5 text-start hover:bg-sunken"
                    onClick={() => openDialog({ kind: 'cycle', row: cycle.row })}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-medium">
                        {cycle.days
                          ? period(cycle.row.start_on, cycle.end)
                          : tr(`Depuis le ${fullDay(cycle.row.start_on)}`, `Since ${fullDay(cycle.row.start_on)}`)}
                      </span>
                      <span className="shrink-0 text-sm text-ink-2">
                        {cycle.length === null
                          ? tr(`en cours, ${days(length)}`, `current, ${days(length)}`)
                          : tr(`cycle de ${days(length)}`, `${length}-day cycle`)}
                      </span>
                    </span>
                    <span
                      aria-hidden
                      className="flex h-2 overflow-hidden rounded-full bg-accent-soft"
                      style={{ width: share(length) }}
                    >
                      <span
                        className="h-full rounded-full bg-fill"
                        style={{ width: `${Math.min(100, (bleeding / length) * 100)}%` }}
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!isOpen && list.length > SHORT && (
            <Button look="quiet" small className="mb-3 ms-3" onClick={() => setOpen(true)}>
              {tr(`Voir les ${list.length} cycles`, `Show all ${list.length} cycles`)}
            </Button>
          )}
        </>
      )}
    </Panel>
  );
}
