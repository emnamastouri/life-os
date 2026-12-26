import { useState, type PointerEvent } from 'react';
import type { Day } from '@/data/schema';
import { addDays, daysBetween, fullDay, monthYear, shortDay } from '@/lib/dates';
import { kilos, type Cycle, type Weighing } from '@/lib/health';
import { tr } from '@/lib/i18n';
import { cx } from './ui';

/** Round steps that cover the values. A weight never starts at zero: the change would be invisible. */
function scale(low: number, high: number): number[] {
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((size) => (high - low) / size <= 4) ?? 100;
  const first = Math.floor(low / step) * step;
  const count = Math.max(2, Math.ceil((high - first) / step + 0.001));
  return Array.from({ length: count + 1 }, (_, i) => first + i * step);
}

/** Each weighing, and the line of the seven-day mean that tells where the weight is really going. */
export function WeightChart({
  list,
  from,
  to,
  goal,
  cycles,
}: {
  list: Weighing[];
  from: Day;
  to: Day;
  goal: number | null;
  /** Shown behind the line: the weight often rises a little around them. */
  cycles: Cycle[];
}) {
  const [active, setActive] = useState<number | null>(null);
  const shown = list.filter(({ date }) => date >= from && date <= to);
  const values = shown.flatMap(({ kg, mean }) => [kg, mean]);
  const low = Math.min(...values);
  const high = Math.max(...values);
  // A goal still far away would flatten the line: it is then only written above the chart.
  const isGoalNear = goal !== null && goal >= low - Math.max(4, high - low) && goal <= high + Math.max(4, high - low);
  const ticks = scale(isGoalNear ? Math.min(low, goal) : low, isGoalNear ? Math.max(high, goal) : high);
  const [bottom, top] = [ticks[0]!, ticks.at(-1)!];
  const span = Math.max(1, daysBetween(from, to));
  const x = (day: Day): number => (daysBetween(from, day) / span) * 100;
  const y = (kg: number): number => ((kg - bottom) / (top - bottom)) * 100;
  const bands = cycles.filter((cycle) => cycle.end >= from && cycle.row.start_on <= to);
  const marks = [0, 1 / 3, 2 / 3, 1].map((share) => addDays(from, Math.round(span * share)));
  const label = span > 200 ? (day: Day) => monthYear(day).replace(/(\p{L}{4})\p{L}+/u, '$1.') : shortDay;
  const one = active === null ? undefined : shown[active];

  const follow = (event: PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = ((event.clientX - box.left) / box.width) * 100;
    let best = 0;
    shown.forEach(({ date }, i) => {
      if (Math.abs(x(date) - share) < Math.abs(x(shown[best]!.date) - share)) best = i;
    });
    setActive(best);
  };

  return (
    <figure aria-label={tr('Évolution du poids', 'Weight over time')}>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="h-0.5 w-4 rounded bg-(--chart-1)" />
          {tr('Moyenne sur 7 jours', '7-day mean')}
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full border-[1.5px] border-ink-3" />
          {tr('Pesées', 'Weighings')}
        </li>
        {bands.length > 0 && (
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="h-3 w-4 rounded-sm bg-accent-soft" />
            {tr('Règles', 'Period')}
          </li>
        )}
      </ul>
      <div className="flex gap-2">
        <div aria-hidden className="relative h-56 w-9 shrink-0 text-xs text-ink-2">
          {ticks.map((tick) => (
            <span key={tick} className="absolute end-0 translate-y-1/2" style={{ bottom: `${y(tick)}%` }}>
              {tr(String(tick).replace('.', ','), String(tick))}
            </span>
          ))}
        </div>
        <div
          role="group"
          tabIndex={0}
          aria-label={tr('Courbe, flèches pour lire chaque pesée', 'Chart, arrow keys to read each weighing')}
          className="relative h-56 min-w-0 flex-1 rounded-sm"
          onPointerMove={follow}
          onPointerDown={follow}
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={(event) => {
            const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
            if (!move) return;
            event.preventDefault();
            setActive((before) =>
              before === null ? shown.length - 1 : Math.max(0, Math.min(shown.length - 1, before + move)),
            );
          }}
        >
          {bands.map(({ row, end }) => {
            const [left, right] = [Math.max(0, x(row.start_on)), Math.min(100, x(end))];
            return (
              <span
                key={row.id}
                aria-hidden
                className="absolute inset-y-0 min-w-1 rounded-sm bg-accent-soft"
                style={{ left: `${left}%`, width: `${right - left}%` }}
              />
            );
          })}
          {ticks.map((tick) => (
            <span
              key={tick}
              aria-hidden
              className="absolute inset-x-0 h-px bg-line"
              style={{ bottom: `${y(tick)}%` }}
            />
          ))}
          {isGoalNear && (
            <div aria-hidden className="pointer-events-none absolute inset-x-0" style={{ bottom: `${y(goal)}%` }}>
              <span className="block border-t-[1.5px] border-dashed border-ink-2" />
              <span className="absolute start-0 bottom-0.5 rounded bg-surface/90 px-1 text-xs text-ink-2">
                {tr(`Objectif ${kilos(goal)}`, `Goal ${kilos(goal)}`)}
              </span>
            </div>
          )}
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            <polyline
              points={shown.map(({ date, mean }) => `${x(date)},${100 - y(mean)}`).join(' ')}
              fill="none"
              stroke="var(--chart-1)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {shown.map(({ date, kg }, i) => (
            <span
              key={date}
              aria-hidden
              className={cx(
                'absolute -translate-x-1/2 translate-y-1/2 rounded-full border-[1.5px] bg-surface transition-[width,height] duration-150',
                i === active
                  ? 'size-3.5 border-(--chart-1)'
                  : shown.length > 120
                    ? 'size-1 border-ink-3'
                    : 'size-2 border-ink-3',
              )}
              style={{ left: `${x(date)}%`, bottom: `${y(kg)}%` }}
            />
          ))}
          {one && (
            <div
              role="status"
              className="pointer-events-none absolute top-0 z-10 w-max max-w-52 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm shadow-pop"
              style={
                x(one.date) < 50
                  ? { left: `min(${x(one.date)}% + 14px, 100% - 13rem)` }
                  : { right: `min(${100 - x(one.date)}% + 14px, 100% - 13rem)` }
              }
            >
              <p className="text-ink-2">{fullDay(one.date)}</p>
              <p>
                <strong className="font-semibold">{kilos(one.kg)}</strong>
              </p>
              <p className="text-ink-2">{tr(`Moyenne ${kilos(one.mean)}`, `Mean ${kilos(one.mean)}`)}</p>
            </div>
          )}
        </div>
      </div>
      <div aria-hidden className="ms-11 mt-2 flex justify-between text-xs whitespace-nowrap text-ink-2">
        {marks.map((day) => (
          <span key={day}>{label(day)}</span>
        ))}
      </div>
    </figure>
  );
}
