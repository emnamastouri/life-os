import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef, type Ref, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { useSettings } from '@/data/hooks';
import type { ColorName, Day, Domain, Priority } from '@/data/schema';
import { countdown, daysBetween } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { PRIORITIES } from '@/lib/labels';
import { isCalm, useMarker } from '@/lib/motion';

export const cx = (...names: (string | false | null | undefined)[]): string => names.filter(Boolean).join(' ');

/* -- buttons ------------------------------------------------------------- */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  look?: 'primary' | 'plain' | 'quiet' | 'danger';
  small?: boolean;
  icon?: LucideIcon;
};

const LOOKS = {
  primary: 'bg-fill text-fill-ink shadow-fill hover:brightness-110',
  plain: 'border border-line-strong bg-surface hover:border-ink-3 hover:bg-sunken',
  quiet: 'text-ink-2 hover:bg-sunken hover:text-ink',
  danger: 'text-bad hover:bg-bad-soft',
};

export function Button({ look = 'plain', small, icon: Icon, className, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex shrink-0 items-center justify-center gap-2 font-semibold whitespace-nowrap transition-[background-color,border-color,color,filter,scale] duration-150 active:scale-[0.96] disabled:opacity-50 disabled:active:scale-100',
        small ? 'min-h-9 rounded-[10px] px-3 text-sm sm:min-h-8' : 'min-h-11 rounded-xl px-4 sm:min-h-10',
        LOOKS[look],
        className,
      )}
    >
      {Icon && <Icon aria-hidden size={small ? 16 : 18} strokeWidth={2} />}
      {children}
    </button>
  );
}

export function IconButton({
  icon: Icon,
  label,
  className,
  size = 18,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; size?: number }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...rest}
      className={cx(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-ink-2 transition-[background-color,color,scale] duration-150 hover:bg-sunken hover:text-ink active:scale-90 disabled:opacity-40 sm:size-9',
        className,
      )}
    >
      <Icon aria-hidden size={size} strokeWidth={2} />
    </button>
  );
}

/* -- layout -------------------------------------------------------------- */

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="enter mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 lg:mb-6">
      <h1 className="wide text-[28px] leading-tight font-bold lg:text-[34px]">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Panel({
  title,
  action,
  children,
  className,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx('enter rounded-card border border-line bg-surface shadow-soft', className)}>
      {(title || action) && (
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 px-4 pt-3 pb-1 sm:px-5">
          <h2 dir="auto" className="text-base font-semibold tracking-[-0.01em]">
            {title}
          </h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** The main figures of a page, on the pink of the menu. One per page at most. */
export function Feature({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cx('enter on-door relative overflow-hidden rounded-card shadow-soft', className)}>
      <Studs className="absolute end-4 top-4 h-72 opacity-25 max-lg:-end-14 max-lg:opacity-10" />
      <div className="relative">{children}</div>
    </section>
  );
}

/** The nails of a door of Sidi Bou Said: three arches and a star. */
export function Studs({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 200 260" className={cx('pointer-events-none', className)} fill="var(--ink)">
      {STUDS.map(([x, y, size]) => (
        <circle key={`${x} ${y}`} cx={x} cy={y} r={size} />
      ))}
    </svg>
  );
}

const STUDS: [number, number, number][] = (() => {
  const dots: [number, number, number][] = [];
  const add = (x: number, y: number, size: number): number =>
    dots.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10, size]);
  for (const [radius, size] of [
    [92, 2.4],
    [78, 1.7],
    [52, 2],
  ] as const) {
    const steps = Math.round((Math.PI * radius) / 11);
    for (let i = 0; i <= steps; i++) {
      const angle = Math.PI - (Math.PI * i) / steps;
      add(100 + radius * Math.cos(angle), 100 - radius * Math.sin(angle), size);
    }
    for (let y = 111; y < 260; y += 11) {
      add(100 - radius, y, size);
      add(100 + radius, y, size);
    }
  }
  for (let i = 0; i < 16; i++) {
    const radius = i % 2 === 0 ? 30 : 17;
    add(
      100 + radius * Math.cos((i * Math.PI) / 8),
      104 + radius * Math.sin((i * Math.PI) / 8),
      i % 2 === 0 ? 2.4 : 1.8,
    );
  }
  add(100, 104, 4);
  for (let y = 158; y < 260; y += 11) add(100, y, 1.7);
  return dots;
})();

/** With an action, the page is still empty: an open door invites to start. */
export function Empty({
  children,
  action,
  icon: Icon,
}: {
  children: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  if (action || Icon) {
    return (
      <div className="flex flex-col items-center gap-4 px-5 pt-5 pb-9 text-center text-ink-2">
        <span className="on-door pop-in relative flex h-24 w-20 items-end justify-center overflow-hidden rounded-t-full rounded-b-lg shadow-soft">
          <Studs className="absolute inset-x-0 top-0 w-full opacity-55" />
          {Icon && (
            <span className="relative mb-3 flex size-11 items-center justify-center rounded-full bg-fill text-fill-ink">
              <Icon aria-hidden size={21} />
            </span>
          )}
        </span>
        <p className="max-w-md">{children}</p>
        {action}
      </div>
    );
  }
  return <p className="max-w-prose px-4 pt-1 pb-5 text-ink-2 sm:px-5">{children}</p>;
}

export function Tabs<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string; count?: number }[];
  onChange: (value: T) => void;
  label: string;
}) {
  const bar = useRef<HTMLDivElement>(null);
  // On a phone, long bars scroll sideways: keep the chosen tab in sight.
  useEffect(() => {
    const chosen = bar.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (chosen) bar.current!.scrollLeft = chosen.offsetLeft - (bar.current!.clientWidth - chosen.offsetWidth) / 2;
  }, [value]);
  const marker = useMarker(bar, '[aria-pressed="true"]', value);
  return (
    <div
      ref={bar}
      role="group"
      aria-label={label}
      className="no-scrollbar relative flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-[14px] bg-sunken p-1"
    >
      {marker && (
        <span
          aria-hidden
          className="absolute left-0 rounded-[10px] bg-raised shadow-sm transition-[translate,width] duration-350 ease-glide"
          style={{ top: marker.top, height: marker.height, width: marker.width, translate: `${marker.left}px` }}
        />
      )}
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cx(
            'relative flex min-h-9 shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-sm font-semibold transition-colors sm:min-h-8 sm:px-3.5',
            option.value === value ? 'text-ink' : 'text-ink-2 hover:text-ink',
          )}
        >
          {option.label}
          {!!option.count && <span className="text-xs text-ink-2">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* -- domains ------------------------------------------------------------- */

export const colorVar = (color: ColorName | undefined): string => `var(--c-${color ?? 'none'})`;

export function useDomains(): (id: string | null | undefined) => Domain & { css: string } {
  const { domains } = useSettings();
  return (id) => {
    const found = domains.find((domain) => domain.id === id);
    return found
      ? { ...found, css: colorVar(found.color) }
      : { id: id ?? '', label: tr('Sans domaine', 'No area'), color: 'blue', css: colorVar(undefined) };
  };
}

export function Dot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx('inline-block size-2.5 shrink-0 rounded-full', className)}
      style={{ background: color }}
    />
  );
}

/** A small coloured tile that says what a line is about. */
export function IconTile({ icon: Icon, color = 'none' }: { icon: LucideIcon; color?: ColorName | 'none' }) {
  return (
    <span
      aria-hidden
      style={{ '--c': `var(--c-${color})` } as CSSProperties}
      className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-[color-mix(in_oklab,var(--c)_16%,var(--surface))] text-[color-mix(in_oklab,var(--c)_72%,var(--ink))]"
    >
      <Icon size={18} strokeWidth={2} />
    </span>
  );
}

export function DomainTag({ id }: { id: string | null }) {
  const domain = useDomains()(id);
  if (!id) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-ink-2">
      <Dot color={domain.css} className="size-2" />
      {domain.label}
    </span>
  );
}

/* -- states -------------------------------------------------------------- */

type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'accent';

const TONES: Record<Tone, string> = {
  neutral: 'bg-sunken text-ink-2',
  good: 'bg-good-soft text-good',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
  accent: 'bg-accent-soft text-accent',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={cx(
        'inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

/** "J-3": red from three days before, amber from seven, plain otherwise. */
export function DueBadge({ day, today }: { day: Day; today: Day }) {
  const gap = daysBetween(today, day);
  return <Badge tone={gap <= 3 ? 'bad' : gap <= 7 ? 'warn' : 'neutral'}>{countdown(day, today)}</Badge>;
}

export function PriorityMark({ value }: { value: Priority }) {
  if (value === 0) return null;
  const tone: Tone = value === 1 ? 'bad' : value === 2 ? 'warn' : 'neutral';
  return <Badge tone={tone}>{PRIORITIES[value]}</Badge>;
}

/** How long a finished line stays before it goes. */
export const LEAVE_MS = 560;

export function CheckCircle({
  checked,
  onChange,
  label,
  color,
  ref,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  color?: string;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={ref}
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className="group -m-2.5 flex size-11 shrink-0 items-center justify-center"
    >
      <span
        style={{ '--mark': color ?? 'var(--line-strong)' } as CSSProperties}
        className={cx(
          'flex size-6 items-center justify-center rounded-full border-2 transition-[background-color,border-color,scale] duration-250 ease-spring group-active:scale-80',
          checked
            ? 'border-fill bg-fill text-fill-ink'
            : 'border-(--mark) group-hover:bg-[color-mix(in_oklab,var(--mark)_18%,transparent)]',
        )}
      >
        <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.6">
          <path
            d="M3 8.6 6.4 12 13 4.6"
            pathLength={1}
            strokeDasharray="1 1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-[stroke-dashoffset] duration-300 ease-glide"
            strokeDashoffset={checked ? 0 : 1.1}
          />
        </svg>
      </span>
    </button>
  );
}

/** A row in a list. The whole title area opens the details; actions stay separate buttons. */
export function Row({
  lead,
  title,
  meta,
  end,
  onOpen,
  done,
  leaving,
}: {
  lead?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  end?: ReactNode;
  onOpen?: () => void;
  done?: boolean;
  /** The line folds before it goes. */
  leaving?: boolean;
}) {
  const line = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!leaving || !line.current || isCalm()) return;
    const height = `${line.current.offsetHeight}px`;
    line.current.style.overflow = 'hidden';
    const fold = line.current.animate(
      [
        { height, minHeight: 0, opacity: 1, offset: 0 },
        { height, minHeight: 0, opacity: 1, offset: 0.5 },
        { height: '0px', minHeight: 0, paddingBlock: '0px', opacity: 0, offset: 1 },
      ],
      { duration: LEAVE_MS, easing: 'ease-in-out', fill: 'forwards' },
    );
    const row = line.current;
    return () => {
      row.style.overflow = '';
      fold.cancel();
    };
  }, [leaving]);
  const body = (
    <>
      <span
        dir="auto"
        className={cx(
          'block w-fit max-w-full font-medium wrap-anywhere decoration-1 transition-colors duration-300',
          (done || leaving) && 'text-ink-3 line-through',
        )}
      >
        {title}
      </span>
      {meta && <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">{meta}</span>}
    </>
  );
  return (
    <li
      ref={line}
      className="row-in relative flex items-center gap-3 px-4 py-2.5 transition-colors duration-150 not-first:before:absolute not-first:before:inset-x-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-line has-[button.row-open:hover]:bg-[color-mix(in_oklab,var(--sunken)_55%,transparent)] sm:px-5 sm:not-first:before:inset-x-5"
    >
      {lead}
      {onOpen ? (
        <button type="button" onClick={onOpen} className="row-open min-w-0 flex-1 rounded-md py-0.5 text-start">
          {body}
        </button>
      ) : (
        <div className="min-w-0 flex-1 py-0.5">{body}</div>
      )}
      {end && <div className="flex shrink-0 items-center gap-1.5">{end}</div>}
    </li>
  );
}

export function Stat({ label, value, note }: { label: string; value: string; note?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-ink-2">{label}</p>
      <p key={value} className="wide value-in text-[26px] leading-tight font-semibold sm:text-[28px]">
        {value}
      </p>
      {note && <p className="text-sm text-ink-2">{note}</p>}
    </div>
  );
}

export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const share = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(max, value)}
      aria-valuenow={value}
      className="h-2.5 overflow-hidden rounded-full bg-accent-soft"
    >
      <div
        className={cx(
          'grow-wide h-full rounded-full transition-[width] duration-700 ease-glide',
          share === 1 ? 'bg-good' : 'bg-fill',
        )}
        style={{ width: `${share * 100}%` }}
      />
    </div>
  );
}

/** Progress towards a goal, with the figure in the middle. */
export function Ring({
  value,
  max,
  label,
  children,
}: {
  value: number;
  max: number;
  label: string;
  children: ReactNode;
}) {
  const share = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(max, value)}
      aria-valuenow={value}
      className="relative size-28 shrink-0"
    >
      <svg aria-hidden viewBox="0 0 100 100" className="-rotate-90" fill="none" strokeWidth="10" strokeLinecap="round">
        <circle cx="50" cy="50" r="44" className="stroke-accent-soft" />
        {share > 0 && (
          <circle
            cx="50"
            cy="50"
            r="44"
            pathLength={1}
            strokeDasharray="1 1"
            strokeDashoffset={1 - share}
            className={cx(
              'draw transition-[stroke-dashoffset] duration-700 ease-glide',
              share === 1 ? 'stroke-good' : 'stroke-fill',
            )}
          />
        )}
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</span>
    </div>
  );
}
