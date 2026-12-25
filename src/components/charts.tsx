import { useState, type CSSProperties } from 'react';
import { tr } from '@/lib/i18n';
import { cx } from './ui';

export interface BarGroup {
  key: string;
  /** Under the axis: short. */
  label: string;
  /** In the tooltip and the table: complete. */
  title: string;
  values: number[];
}

/** The two series colours were checked for colour blindness on both themes; more series need a new check. */
const SERIES = ['var(--chart-1)', 'var(--chart-2)'];

/** Round steps (1, 2, 2.5, 5 x 10^n) covering the highest value. */
function scale(highest: number): number[] {
  if (highest <= 0) return [0, 1];
  const rough = highest / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
  const ticks = [0];
  while (ticks.at(-1)! < highest) ticks.push(Number((ticks.at(-1)! + step).toPrecision(12)));
  return ticks;
}

export function BarChart({
  title,
  groups,
  series,
  format,
  axis = String,
  target,
}: {
  title: string;
  groups: BarGroup[];
  series: string[];
  /** Full value, for the tooltip and the table. */
  format: (value: number) => string;
  /** Short value, for the axis. */
  axis?: (value: number) => string;
  target?: { value: number; label: string };
}) {
  const [active, setActive] = useState<number | null>(null);
  const ticks = scale(Math.max(target?.value ?? 0, ...groups.flatMap((group) => group.values)));
  const max = ticks.at(-1)!;
  const share = (value: number): string => `${(value / max) * 100}%`;
  const shown = active === null ? undefined : groups[active];

  return (
    <figure aria-label={title}>
      {series.length > 1 && (
        <ul className="mb-3 flex gap-4 text-sm text-ink-2">
          {series.map((name, i) => (
            <li key={name} className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-[4px]" style={{ background: SERIES[i] }} />
              {name}
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <div aria-hidden className="relative h-44 w-10 shrink-0 text-xs text-ink-2">
          {ticks.map((tick) => (
            <span key={tick} className="absolute end-0 translate-y-1/2" style={{ bottom: share(tick) }}>
              {axis(tick)}
            </span>
          ))}
        </div>
        <div className="relative h-44 min-w-0 flex-1" onPointerLeave={() => setActive(null)}>
          {ticks.map((tick) => (
            <span
              key={tick}
              aria-hidden
              className={cx('absolute inset-x-0 h-px', tick === 0 ? 'bg-line-strong' : 'bg-line')}
              style={{ bottom: share(tick) }}
            />
          ))}
          <div className="absolute inset-0 flex">
            {groups.map((group, i) => (
              <button
                key={group.key}
                type="button"
                aria-label={`${group.title}${tr(' : ', ': ')}${group.values.map((value, s) => `${series[s]} ${format(value)}`).join(', ')}`}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="flex h-full min-w-0 flex-1 cursor-default items-end justify-center gap-0.5 rounded-sm px-[1.5px]"
              >
                {group.values.map((value, s) => (
                  <span
                    key={series[s]}
                    className={cx(
                      'grow-up w-full max-w-6 rounded-t-[6px] transition-opacity duration-200',
                      active !== null && active !== i && 'opacity-55',
                    )}
                    style={{ height: share(value), background: SERIES[s], '--i': i } as CSSProperties}
                  />
                ))}
              </button>
            ))}
          </div>
          {target && (
            <div aria-hidden className="pointer-events-none absolute inset-x-0" style={{ bottom: share(target.value) }}>
              <span className="block border-t-[1.5px] border-dashed border-ink-2" />
              <span className="absolute end-0 bottom-0.5 rounded bg-surface/90 px-1 text-xs text-ink-2">
                {target.label}
              </span>
            </div>
          )}
          {shown && active !== null && (
            <div
              aria-hidden
              className="pointer-events-none absolute top-0 z-10 w-max max-w-52 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm shadow-pop"
              // Beside the bar, but never past the edge: 13rem is the widest it can be (max-w-52).
              style={
                active < groups.length / 2
                  ? { left: `min(${((active + 1) / groups.length) * 100}% + 4px, 100% - 13rem)` }
                  : { right: `min(${((groups.length - active) / groups.length) * 100}% + 4px, 100% - 13rem)` }
              }
            >
              <p className="mb-1 text-ink-2">{shown.title}</p>
              {shown.values.map((value, s) => (
                <p key={series[s]} className="flex items-center gap-2">
                  <span className="h-0.5 w-3 rounded" style={{ background: SERIES[s] }} />
                  <strong className="font-semibold">{format(value)}</strong>
                  {series.length > 1 && <span className="text-ink-2">{series[s]}</span>}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
      <div aria-hidden className="ms-12 mt-1.5 flex text-center text-xs text-ink-2">
        {groups.map((group, i) => (
          <span key={group.key} className="relative h-4 flex-1">
            {/* One label out of two is enough when there are many bars. Out of the flow, they never widen the page. */}
            {(groups.length <= 8 || (groups.length - 1 - i) % 2 === 0) && (
              <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{group.label}</span>
            )}
          </span>
        ))}
      </div>
      <details className="mt-3 text-sm">
        <summary className="w-fit rounded text-ink-2 hover:text-ink">
          {tr('Voir les chiffres', 'Show the numbers')}
        </summary>
        <table className="mt-2 w-full max-w-md text-start">
          <thead>
            <tr className="text-ink-2">
              <th className="py-1 text-start font-medium">{tr('Période', 'Period')}</th>
              {series.map((name) => (
                <th key={name} className="py-1 text-end font-medium">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...groups].reverse().map((group) => (
              <tr key={group.key} className="border-t border-line">
                <td className="py-1">{group.title}</td>
                {group.values.map((value, s) => (
                  <td key={series[s]} className="py-1 text-end">
                    {format(value)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
