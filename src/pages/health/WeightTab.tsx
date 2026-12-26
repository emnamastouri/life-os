import { Scale, Target } from 'lucide-react';
import { useState } from 'react';
import { openDialog } from '@/components/dialogs';
import { AmountInput, Field } from '@/components/fields';
import { isWeight, weightHint } from '@/components/HealthDialogs';
import { toast } from '@/components/toast';
import { Button, Empty, Feature, Meter, Panel, Stat, Tabs } from '@/components/ui';
import { WeightChart } from '@/components/WeightChart';
import { saveHealthDay } from '@/data/actions';
import { useNow, useSettings, useTable } from '@/data/hooks';
import type { Day } from '@/data/schema';
import { store } from '@/data/store';
import { addDays, capitalize, dayAndMonth, daysBetween, fullDay, mediumDay, monthYear, relativeDay } from '@/lib/dates';
import { FAST, kilos, lowestWeight, readCycles, readWeight, signedKilos, type Weighing } from '@/lib/health';
import { tr } from '@/lib/i18n';
import { petals } from '@/lib/motion';

const RANGES = { month: 30, quarter: 91, year: 365, all: null };
type Range = keyof typeof RANGES;
const SHORT = 8;

export function WeightTab() {
  const { today } = useNow();
  const { weight_goal: goal } = useSettings();
  const days = useTable('health_days');
  const cycles = readCycles(useTable('cycles'), today);
  const weight = readWeight(days, goal);
  const { list, last, start, change, pace, left, share, step, arrival } = weight;

  // Around a period the body holds water: a rise then says nothing about the way made.
  const isWatery =
    cycles.status === 'ongoing' || (cycles.next !== null && Math.abs(daysBetween(today, cycles.next)) <= 5);
  const isUp = list.length > 1 && last!.kg > list.at(-2)!.kg;
  const lowest = goal?.height ? lowestWeight(goal.height) : null;
  const notice =
    lowest !== null && last && last.mean < lowest
      ? tr(
          `Pour ta taille, un poids sain commence vers ${kilos(lowest)}. Avant d'aller plus loin, parles-en à un médecin.`,
          `For your height, a healthy weight starts around ${kilos(lowest)}. Before going further, talk to a doctor.`,
        )
      : pace !== null && pace < -FAST
        ? tr(
            "Plus d'un kilo par semaine, c'est rapide : cela fatigue et peut dérégler le cycle. Ralentir un peu aide à tenir. Si ce n'est pas voulu, parles-en à un médecin.",
            'More than one kilo a week is fast: it is tiring and can disturb the cycle. Slowing down helps to last. If you did not intend it, talk to a doctor.',
          )
        : isWatery && isUp
          ? tr(
              "Le poids monte souvent un peu autour des règles. C'est surtout de l'eau : regarde plutôt la moyenne.",
              'Weight often rises a little around a period. It is mostly water: look at the mean instead.',
            )
          : null;

  return (
    <>
      {last && start && (
        <Feature className="mb-5">
          <div className="grid gap-5 px-5 py-5 sm:px-6 lg:max-w-[70%]">
            <div>
              <p className="font-medium">
                {tr(
                  `Dernière pesée, ${relativeDay(last.date, today)}`,
                  `Last weighing, ${relativeDay(last.date, today)}`,
                )}
              </p>
              <p key={last.kg} className="wide value-in text-[44px] leading-[1.1] font-bold sm:text-[56px]">
                {kilos(last.kg)}
              </p>
              {list.length > 1 && (
                <p className="mt-1 font-medium">
                  {tr(
                    `${signedKilos(change)} depuis le ${dayAndMonth(start.date)}`,
                    `${signedKilos(change)} since ${dayAndMonth(start.date)}`,
                  )}
                </p>
              )}
            </div>
            {goal && (
              <div className="grid gap-2">
                <Meter
                  value={Math.round(share * 100)}
                  max={100}
                  label={tr('Chemin parcouru, en %', 'Way made, in %')}
                />
                <p className="font-medium">
                  {left === 0
                    ? tr(
                        `Objectif de ${kilos(goal.goal)} atteint. Bravo !`,
                        `You reached your goal of ${kilos(goal.goal)}. Well done!`,
                      )
                    : tr(
                        `Encore ${kilos(left)} avant ${kilos(goal.goal)}.`,
                        `${kilos(left)} left before ${kilos(goal.goal)}.`,
                      )}
                </p>
              </div>
            )}
            <div className="flex flex-wrap gap-x-8 gap-y-3 sm:gap-x-12">
              {step.next !== null && step.next !== goal?.goal && (
                <Stat label={tr('Prochaine petite étape', 'Next small step')} value={kilos(step.next)} />
              )}
              {pace !== null && (
                <Stat
                  label={tr('Rythme par semaine', 'Pace per week')}
                  value={signedKilos(pace)}
                  note={arrival && tr(`Objectif vers ${monthYear(arrival)}`, `Goal around ${monthYear(arrival)}`)}
                />
              )}
            </div>
          </div>
        </Feature>
      )}

      {notice && (
        <p role="status" className="enter mb-5 rounded-card bg-warn-soft px-5 py-4 text-warn">
          {notice}
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <div className="grid gap-5">
          <WeighingPanel today={today} />
          <Panel>
            <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
              <p className="me-auto font-medium">
                {goal
                  ? tr(`Objectif : ${kilos(goal.goal)}`, `Goal: ${kilos(goal.goal)}`)
                  : tr("Pas encore d'objectif", 'No goal yet')}
              </p>
              <Button small icon={Target} onClick={() => openDialog({ kind: 'weight-goal' })}>
                {goal ? tr('Modifier', 'Edit') : tr('Fixer un objectif', 'Set a goal')}
              </Button>
            </div>
          </Panel>
        </div>
        {last ? (
          <div className="grid gap-5">
            {list.length > 1 && <ChartPanel list={list} today={today} goal={goal?.goal ?? null} cycles={cycles.list} />}
            <History list={list} />
          </div>
        ) : (
          <Panel className="pt-4">
            <Empty icon={Scale}>
              {tr(
                "Une pesée par semaine suffit : le matin, dans les mêmes conditions. La courbe montre la moyenne, car le poids bouge d'un jour à l'autre sans que cela compte.",
                'One weighing a week is enough: in the morning, in the same conditions. The chart shows the mean, because weight moves from day to day without meaning anything.',
              )}
            </Empty>
          </Panel>
        )}
      </div>
    </>
  );
}

function WeighingPanel({ today }: { today: Day }) {
  const { weight_goal: goal } = useSettings();
  const [date, setDate] = useState<Day>(today);
  const [kg, setKg] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  const known = useTable('health_days').find((day) => day.date === date)?.weight;

  const save = (): void => {
    if (!isWeight(kg)) return setError(weightHint);
    const before = readWeight(store.list('health_days'), goal).step.reached;
    const undo = saveHealthDay(date, { weight: kg });
    const after = readWeight(store.list('health_days'), goal);
    if (after.step.reached > before) {
      petals(null, 34);
      toast(
        after.left === 0
          ? tr('Objectif atteint. Quel chemin !', 'Goal reached. What a journey!')
          : tr('Une étape de plus. Bravo !', 'One more step. Well done!'),
        undo,
      );
    } else toast(tr('Poids noté', 'Weight noted'), undo);
    setKg(null);
    setDate(today);
  };

  return (
    <Panel title={tr('Noter mon poids', 'Note my weight')}>
      <form
        noValidate
        className="grid grid-cols-2 items-start gap-3 px-4 pb-5 sm:px-5"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field label={tr('Poids', 'Weight')} error={error}>
          {(control) => (
            <AmountInput
              {...control}
              unit="kg"
              placeholder={known ? String(known).replace('.', ',') : undefined}
              value={kg}
              onChange={(value) => {
                setKg(value);
                setError(undefined);
              }}
            />
          )}
        </Field>
        <Field label={tr('Jour', 'Day')}>
          {(control) => (
            <input
              {...control}
              type="date"
              max={today}
              className="field"
              value={date}
              onChange={(event) =>
                setDate(event.target.value && event.target.value <= today ? event.target.value : today)
              }
            />
          )}
        </Field>
        <Button look="primary" type="submit" className="col-span-2">
          {known ? tr('Remplacer', 'Replace') : tr('Enregistrer', 'Save')}
        </Button>
      </form>
    </Panel>
  );
}

function ChartPanel({
  list,
  today,
  goal,
  cycles,
}: {
  list: Weighing[];
  today: Day;
  goal: number | null;
  cycles: ReturnType<typeof readCycles>['list'];
}) {
  const [range, setRange] = useState<Range>('quarter');
  const first = list[0]!.date;
  const length = RANGES[range];
  // Never an empty stretch before the first weighing.
  const from = length === null || addDays(today, -length) < first ? first : addDays(today, -length);
  const count = list.filter(({ date }) => date >= from).length;
  return (
    <Panel
      title={tr('Évolution', 'Over time')}
      action={
        <Tabs
          label={tr('Durée', 'Range')}
          value={range}
          onChange={setRange}
          options={[
            { value: 'month', label: tr('1 mois', '1 month') },
            { value: 'quarter', label: tr('3 mois', '3 months') },
            { value: 'year', label: tr('1 an', '1 year') },
            { value: 'all', label: tr('Tout', 'All') },
          ]}
        />
      }
    >
      <div className="px-4 pt-2 pb-5 sm:px-5">
        {count > 1 ? (
          <WeightChart
            list={list}
            from={from}
            to={list.at(-1)!.date > today ? list.at(-1)!.date : today}
            goal={goal}
            cycles={cycles}
          />
        ) : (
          <Empty>{tr('Pas assez de pesées sur cette durée.', 'Not enough weighings over this time.')}</Empty>
        )}
      </div>
    </Panel>
  );
}

function History({ list }: { list: Weighing[] }) {
  const [isOpen, setOpen] = useState(false);
  const rows = list.map((one, i) => ({ ...one, change: i > 0 ? one.kg - list[i - 1]!.kg : null })).reverse();
  return (
    <Panel title={tr('Mes pesées', 'My weighings')}>
      <div className="px-2 pb-3 sm:px-3">
        <table className="w-full">
          <thead className="text-sm text-ink-2">
            <tr>
              <th className="px-2 py-1 text-start font-medium">{tr('Jour', 'Day')}</th>
              <th className="px-2 py-1 text-end font-medium">{tr('Poids', 'Weight')}</th>
              <th className="px-2 py-1 text-end font-medium">{tr('Écart', 'Change')}</th>
            </tr>
          </thead>
          <tbody>
            {(isOpen ? rows : rows.slice(0, SHORT)).map(({ date, kg, change }) => (
              <tr key={date} className="border-t border-line">
                <td className="p-0">
                  <button
                    type="button"
                    aria-label={tr(`Modifier le ${fullDay(date)}`, `Edit ${fullDay(date)}`)}
                    className="min-h-11 w-full rounded-lg px-2 text-start font-medium hover:bg-sunken sm:min-h-10"
                    onClick={() => openDialog({ kind: 'health-day', date })}
                  >
                    {capitalize(mediumDay(date))}
                    {date.slice(0, 4) !== list.at(-1)!.date.slice(0, 4) && ` ${date.slice(0, 4)}`}
                  </button>
                </td>
                <td className="px-2 text-end font-semibold tabular-nums">{kilos(kg)}</td>
                <td className="px-2 text-end text-ink-2 tabular-nums">{change === null ? '' : signedKilos(change)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!isOpen && rows.length > SHORT && (
          <Button look="quiet" small className="mt-2 ms-1" onClick={() => setOpen(true)}>
            {tr(`Voir les ${rows.length} pesées`, `Show all ${rows.length} weighings`)}
          </Button>
        )}
      </div>
    </Panel>
  );
}
