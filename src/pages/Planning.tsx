import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Flag,
  ListTodo,
  PartyPopper,
  PiggyBank,
  Plus,
  ReceiptText,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState, type CSSProperties, type MouseEvent } from 'react';
import { openDialog } from '@/components/dialogs';
import { Button, cx, Dot, Empty, IconButton, PageHeader, Panel, Tabs, useDomains } from '@/components/ui';
import { useMedia, useNow, useSettings, useTable } from '@/data/hooks';
import type { Day } from '@/data/schema';
import {
  addDays,
  addMonths,
  capitalize,
  daysBetween,
  duration,
  endOfMonth,
  period,
  longDay,
  monthOf,
  monthYear,
  range,
  shortWeekday,
  startOfMonth,
  startOfWeek,
  toMinutes,
  toTime,
} from '@/lib/dates';
import { holidayOn } from '@/lib/holidays';
import { tr } from '@/lib/i18n';
import { count } from '@/lib/text';
import { isOpenMilestone } from '@/lib/labels';
import { placeSideBySide } from '@/lib/layout';
import { isOn, occurrencesBetween, type Occurrence } from '@/lib/recurrence';
import { usePersisted } from '@/lib/usePersisted';

type View = 'day' | 'week' | 'month';

/** A dated thing that is not an event: a task, a bill, a thesis step, a meeting. */
interface Deadline {
  key: string;
  day: Day;
  title: string;
  icon: LucideIcon;
  open: () => void;
}

interface CalendarProps {
  occurrences: Occurrence[];
  deadlines: Deadline[];
  holidays: Map<Day, string>;
  today: Day;
}

export function Planning() {
  const { today } = useNow();
  const { domains, show_holidays } = useSettings();
  const isWide = useMedia('(min-width: 48rem)');
  const [view, setView] = usePersisted<View>('calendar-view', isWide ? 'week' : 'day');
  const [hidden, setHidden] = usePersisted<string[]>('calendar-hidden', []);
  const [cursor, setCursor] = useState(today);

  const events = useTable('events');
  const tasks = useTable('tasks');
  const bills = useTable('bills');
  const meetings = useTable('meetings');
  const goals = useTable('savings_goals');
  const milestones = useTable('milestones');

  const days = useMemo(() => {
    if (view === 'day') return [cursor];
    if (view === 'week') return range(startOfWeek(cursor), 7);
    const first = startOfWeek(startOfMonth(cursor));
    const weeks = Math.ceil((daysBetween(first, endOfMonth(cursor)) + 1) / 7);
    return range(first, weeks * 7);
  }, [view, cursor]);
  const from = days[0]!;
  const to = days.at(-1)!;

  const occurrences = useMemo(
    () => occurrencesBetween(events, from, to).filter(({ event }) => !hidden.includes(event.domain)),
    [events, from, to, hidden],
  );

  const deadlines = useMemo(() => {
    if (hidden.includes('deadlines')) return [];
    const inside = (day: Day | null): day is Day => day !== null && day >= from && day <= to;
    const list: Deadline[] = [];
    for (const row of milestones) {
      if (inside(row.due_date) && isOpenMilestone(row)) {
        list.push({
          key: row.id,
          day: row.due_date,
          title: row.title,
          icon: Flag,
          open: () => openDialog({ kind: 'milestone', row }),
        });
      }
    }
    for (const row of meetings) {
      if (inside(row.date)) {
        const title = row.people
          ? tr(`Réunion, ${row.people}`, `Meeting, ${row.people}`)
          : tr("Réunion d'encadrement", 'Supervision meeting');
        list.push({ key: row.id, day: row.date, title, icon: Users, open: () => openDialog({ kind: 'meeting', row }) });
      }
    }
    for (const row of bills) {
      if (inside(row.due_date) && row.status === 'pending') {
        list.push({
          key: row.id,
          day: row.due_date,
          title: row.title,
          icon: ReceiptText,
          open: () => openDialog({ kind: 'bill', row }),
        });
      }
    }
    for (const row of goals) {
      // When the goal is for an event, the event itself is already there.
      const isShown = events.some((event) => event.id === row.event_id);
      if (inside(row.target_date) && row.status === 'open' && !isShown) {
        list.push({
          key: row.id,
          day: row.target_date,
          title: row.title,
          icon: PiggyBank,
          open: () => openDialog({ kind: 'goal', row }),
        });
      }
    }
    for (const row of tasks) {
      if (inside(row.due_date) && row.status !== 'done') {
        list.push({
          key: row.id,
          day: row.due_date,
          title: row.title,
          icon: ListTodo,
          open: () => openDialog({ kind: 'task', row }),
        });
      }
    }
    return list;
  }, [milestones, meetings, bills, goals, events, tasks, from, to, hidden]);

  const holidays = useMemo(() => {
    const map = new Map<Day, string>();
    if (show_holidays) {
      for (const day of days) {
        const name = holidayOn(day);
        if (name) map.set(day, name);
      }
    }
    return map;
  }, [days, show_holidays]);

  const move = (step: number): void =>
    setCursor(
      view === 'day'
        ? addDays(cursor, step)
        : view === 'week'
          ? addDays(cursor, step * 7)
          : addMonths(startOfMonth(cursor), step),
    );

  const title = view === 'day' ? longDay(cursor) : view === 'week' ? period(from, to) : monthYear(cursor);
  const booked = occurrences.reduce(
    (sum, { event }) =>
      event.all_day || !event.start_time || !event.end_time
        ? sum
        : sum + toMinutes(event.end_time) - toMinutes(event.start_time),
    0,
  );
  const calendar: CalendarProps = { occurrences, deadlines, holidays, today };

  return (
    <>
      <PageHeader title={tr('Planning', 'Planner')}>
        <Tabs
          label={tr('Vue', 'View')}
          value={view}
          onChange={setView}
          options={[
            { value: 'day', label: tr('Jour', 'Day') },
            { value: 'week', label: tr('Semaine', 'Week') },
            { value: 'month', label: tr('Mois', 'Month') },
          ]}
        />
        <Button look="primary" icon={Plus} onClick={() => openDialog({ kind: 'event', draft: { date: cursor } })}>
          {tr('Événement', 'Event')}
        </Button>
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-x-1 gap-y-2">
        <IconButton icon={ChevronLeft} label={tr('Précédent', 'Previous')} onClick={() => move(-1)} />
        <IconButton icon={ChevronRight} label={tr('Suivant', 'Next')} onClick={() => move(1)} />
        <h2 key={title} className="wide value-in ms-1 text-lg font-semibold">
          {capitalize(title)}
        </h2>
        {booked > 0 && view !== 'month' && (
          <span className="ms-2 text-sm text-ink-2">
            {duration(booked)}
            {tr(' prévues', ' planned')}
          </span>
        )}
        <div className="ms-auto flex gap-1.5">
          {(today < from || today > to || (view === 'month' && monthOf(cursor) !== monthOf(today))) && (
            <Button small onClick={() => setCursor(today)}>
              {tr("Aujourd'hui", 'Today')}
            </Button>
          )}
          <Button look="quiet" small icon={CalendarRange} onClick={() => openDialog({ kind: 'timetable' })}>
            {tr('Semaine type', 'Weekly timetable')}
          </Button>
        </div>
      </div>

      <Filters
        options={[
          ...domains.map(({ id, label, color }) => ({ id, label, color: `var(--c-${color})` })),
          { id: 'deadlines', label: tr('Échéances et tâches', 'Deadlines and tasks'), color: 'var(--ink-3)' },
        ]}
        hidden={hidden}
        onChange={setHidden}
      />

      {view === 'month' ? (
        <Month
          {...calendar}
          days={days}
          month={monthOf(cursor)}
          isWide={isWide}
          onOpenDay={(day) => {
            setCursor(day);
            setView('day');
          }}
        />
      ) : view === 'week' && !isWide ? (
        <div className="grid gap-3">
          {days.map((day) => (
            <DayList key={day} {...calendar} day={day} />
          ))}
        </div>
      ) : (
        <TimeGrid {...calendar} days={days} />
      )}
    </>
  );
}

function Filters({
  options,
  hidden,
  onChange,
}: {
  options: { id: string; label: string; color: string }[];
  hidden: string[];
  onChange: (hidden: string[]) => void;
}) {
  return (
    <div
      role="group"
      aria-label={tr('Domaines affichés', 'Areas shown')}
      className="no-scrollbar -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      {options.map(({ id, label, color }) => {
        const isShown = !hidden.includes(id);
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isShown}
            onClick={() => onChange(isShown ? [...hidden, id] : hidden.filter((other) => other !== id))}
            className={cx(
              'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-[background-color,color,scale] active:scale-95 sm:min-h-8',
              isShown ? 'border-line bg-surface shadow-soft' : 'border-line text-ink-3 line-through',
            )}
          >
            <Dot color={isShown ? color : 'var(--line-strong)'} />
            {label}
          </button>
        );
      })}
    </div>
  );
}

const openOccurrence = ({ event, date }: Occurrence): void =>
  openDialog({ kind: 'event', row: event, occurrence: date });

/** A small line for the things without a time. */
function Pill({ occurrence, deadline }: { occurrence?: Occurrence; deadline?: Deadline }) {
  const domain = useDomains()(occurrence?.event.domain);
  const Icon = deadline?.icon;
  return (
    <button
      type="button"
      onClick={() => (occurrence ? openOccurrence(occurrence) : deadline?.open())}
      style={{ '--c': domain.css } as CSSProperties}
      className={cx(
        'flex min-h-6 w-full min-w-0 items-center gap-1 rounded-[7px] px-1.5 text-start text-xs font-medium transition-[filter,scale] hover:brightness-95 active:scale-98',
        occurrence ? 'bg-[color-mix(in_oklab,var(--c)_17%,var(--surface))]' : 'border border-line bg-surface',
      )}
    >
      {Icon ? (
        <Icon aria-hidden size={12} className="shrink-0 text-ink-2" />
      ) : (
        <Dot color={domain.css} className="size-2" />
      )}
      <span dir="auto" className="truncate">
        {occurrence && !occurrence.event.all_day && <span className="font-medium">{occurrence.event.start_time} </span>}
        {occurrence?.event.title ?? deadline?.title}
      </span>
    </button>
  );
}

const HOUR = 50;

function TimeGrid({ days, occurrences, deadlines, holidays, today }: CalendarProps & { days: Day[] }) {
  const { minutes: now } = useNow();
  const domainOf = useDomains();
  const timed = occurrences.filter(({ event }) => !event.all_day && event.start_time && event.end_time);
  const first = Math.min(7, ...timed.map(({ event }) => Math.floor(toMinutes(event.start_time!) / 60)));
  const last = Math.max(21, ...timed.map(({ event }) => Math.ceil(toMinutes(event.end_time!) / 60)));
  const top = (minutes: number): number => ((minutes - first * 60) / 60) * HOUR;
  const isWeek = days.length > 1;
  const columns = { gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))` };
  const allDay = days.map((day) => ({
    day,
    events: occurrences.filter((occurrence) => occurrence.event.all_day && isOn(occurrence, day)),
    deadlines: deadlines.filter((deadline) => deadline.day === day),
    holiday: holidays.get(day),
  }));
  const hasAllDay = allDay.some((cell) => cell.events.length + cell.deadlines.length > 0 || cell.holiday);

  const createAt = (day: Day, event: MouseEvent<HTMLDivElement>): void => {
    if (event.target !== event.currentTarget) return;
    const offset = event.clientY - event.currentTarget.getBoundingClientRect().top;
    const start = Math.min(first * 60 + Math.floor(offset / (HOUR / 2)) * 30, 23 * 60);
    openDialog({
      kind: 'event',
      draft: { date: day, start_time: toTime(start), end_time: toTime(start + 60) },
    });
  };

  return (
    <div className="overflow-hidden enter rounded-card border border-line bg-surface shadow-soft">
      {isWeek && (
        <div className="grid border-b border-line" style={columns}>
          <span />
          {days.map((day) => (
            <p key={day} className="border-s border-line py-2 text-center text-sm text-ink-2">
              {shortWeekday(day)}{' '}
              <span
                className={cx(
                  'inline-flex size-7 items-center justify-center rounded-full font-semibold',
                  day === today ? 'bg-fill text-fill-ink shadow-fill' : 'text-ink',
                )}
              >
                {Number(day.slice(8))}
              </span>
            </p>
          ))}
        </div>
      )}
      {hasAllDay && (
        <div className="grid border-b border-line" style={columns}>
          <span />
          {allDay.map((cell) => (
            <div key={cell.day} className="flex min-w-0 flex-col gap-1 border-s border-line p-1">
              {cell.holiday && (
                <p className="flex items-start gap-1 px-1 text-xs text-ink-2">
                  <PartyPopper aria-hidden size={12} className="mt-0.5 shrink-0" />
                  {cell.holiday}
                </p>
              )}
              {cell.events.map((occurrence) => (
                <Pill key={occurrence.key} occurrence={occurrence} />
              ))}
              {cell.deadlines.map((deadline) => (
                <Pill key={deadline.key} deadline={deadline} />
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="grid" style={columns}>
        <div aria-hidden className="relative" style={{ height: (last - first) * HOUR }}>
          {range(today, last - first).map((_, i) =>
            i === 0 ? null : (
              <span key={i} className="absolute end-2 -translate-y-1/2 text-xs text-ink-3" style={{ top: i * HOUR }}>
                {first + i}
                {tr('h', ':00')}
              </span>
            ),
          )}
        </div>
        {days.map((day, dayIndex) => (
          <div
            key={day}
            className={cx(
              'relative border-s border-line',
              isWeek && day === today && 'bg-[color-mix(in_oklab,var(--accent-soft)_38%,transparent)]',
            )}
            style={{
              height: (last - first) * HOUR,
              backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${HOUR - 1}px, var(--line) ${HOUR - 1}px ${HOUR}px)`,
            }}
            onClick={(event) => createAt(day, event)}
          >
            {placeSideBySide(
              timed
                .filter((occurrence) => occurrence.date === day)
                .map((item) => ({
                  item,
                  start: toMinutes(item.event.start_time!),
                  end: toMinutes(item.event.end_time!),
                })),
            ).map(({ item, start, end, column, columns: total }) => {
              const height = Math.max(20, top(end) - top(start) - 2);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => openOccurrence(item)}
                  style={
                    {
                      '--c': domainOf(item.event.domain).css,
                      '--i': column + dayIndex,
                      top: top(start),
                      height,
                      left: `calc(${(column / total) * 100}% + 2px)`,
                      width: `calc(${100 / total}% - 4px)`,
                    } as CSSProperties
                  }
                  className={cx(
                    'pop-in absolute flex flex-col items-start overflow-hidden hyphens-auto rounded-[10px] bg-[color-mix(in_oklab,var(--c)_17%,var(--surface))] py-1 text-start leading-tight transition-[filter,box-shadow] before:absolute before:inset-y-1.5 before:start-1 before:w-[3px] before:rounded-full before:bg-(--c) hover:z-10 hover:shadow-pop',
                    isWeek && total > 1 ? 'ps-2.5 pe-0.5 text-[11.5px] tracking-tight' : 'ps-3 pe-1.5 text-[13px]',
                  )}
                >
                  <span className="sr-only">{domainOf(item.event.domain).label}, </span>
                  <span dir="auto" className={cx('w-full font-semibold wrap-anywhere', height < 40 && 'truncate')}>
                    {item.event.title}
                  </span>
                  {height >= 40 && (
                    <span className="text-xs text-ink-2">
                      {item.event.start_time}
                      {tr(' à ', ' to ')}
                      {item.event.end_time}
                    </span>
                  )}
                  {height >= 66 && item.event.location && (
                    <span dir="auto" className="w-full truncate text-xs text-ink-2">
                      {item.event.location}
                    </span>
                  )}
                </button>
              );
            })}
            {day === today && now >= first * 60 && now <= last * 60 && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-hot before:absolute before:-top-1 before:-left-1 before:size-2.5 before:rounded-full before:bg-hot"
                style={{ top: top(now) }}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function DayList({ day, occurrences, deadlines, holidays, today }: CalendarProps & { day: Day }) {
  const domainOf = useDomains();
  const events = occurrences.filter((occurrence) => isOn(occurrence, day));
  const due = deadlines.filter((deadline) => deadline.day === day);
  const holiday = holidays.get(day);
  const isEmpty = events.length + due.length === 0;
  return (
    <Panel
      title={
        <span className={cx(day === today && 'text-accent')}>
          {capitalize(longDay(day))}
          {holiday && <span className="block text-sm font-normal text-ink-2">{holiday}</span>}
        </span>
      }
      action={
        <IconButton
          icon={Plus}
          label={tr(`Ajouter le ${longDay(day)}`, `Add on ${longDay(day)}`)}
          onClick={() => openDialog({ kind: 'event', draft: { date: day } })}
        />
      }
    >
      {!isEmpty && (
        <ul className="px-2 pb-2">
          {events.map((occurrence) => (
            <li key={occurrence.key}>
              <button
                type="button"
                onClick={() => openOccurrence(occurrence)}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-start transition-colors hover:bg-sunken sm:px-3"
              >
                <span className="w-11 shrink-0 text-sm">
                  {occurrence.event.all_day ? tr('Jour', 'All day') : occurrence.event.start_time}
                </span>
                <span
                  aria-hidden
                  className="h-7 w-1 shrink-0 rounded-full"
                  style={{ background: domainOf(occurrence.event.domain).css }}
                />
                <span className="min-w-0">
                  <span dir="auto" className="block w-fit max-w-full font-medium wrap-anywhere">
                    {occurrence.event.title}
                  </span>
                  <span className="text-sm text-ink-2">
                    {domainOf(occurrence.event.domain).label}
                    {occurrence.event.location && `, ${occurrence.event.location}`}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {due.map((deadline) => (
            <li key={deadline.key} className="p-1">
              <Pill deadline={deadline} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Month({
  days,
  month,
  isWide,
  onOpenDay,
  ...calendar
}: CalendarProps & { days: Day[]; month: string; isWide: boolean; onOpenDay: (day: Day) => void }) {
  const { occurrences, deadlines, holidays, today } = calendar;
  const domainOf = useDomains();
  const [picked, setPicked] = useState<Day | null>(null);
  const selected = picked && picked.startsWith(month) ? picked : today.startsWith(month) ? today : `${month}-01`;

  return (
    <>
      <div className="overflow-hidden enter rounded-card border border-line bg-surface shadow-soft">
        <div className="grid grid-cols-7 border-b border-line text-center text-sm text-ink-2">
          {days.slice(0, 7).map((day) => (
            <p key={day} className="py-2">
              {shortWeekday(day)}
            </p>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day, index) => {
            const events = occurrences.filter((occurrence) => isOn(occurrence, day));
            const due = deadlines.filter((deadline) => deadline.day === day);
            const total = events.length + due.length;
            const isOutside = monthOf(day) !== month;
            const number = (
              <span
                className={cx(
                  'inline-flex size-7 items-center justify-center rounded-full text-sm',
                  day === today ? 'bg-fill font-semibold text-fill-ink' : isOutside && 'text-ink-3',
                )}
              >
                {Number(day.slice(8))}
              </span>
            );
            const border = cx('border-line', index % 7 !== 0 && 'border-s', index >= 7 && 'border-t');

            if (!isWide) {
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={day === selected}
                  aria-label={tr(
                    `${longDay(day)}, ${count(total, 'élément')}`,
                    `${longDay(day)}, ${count(total, 'item')}`,
                  )}
                  onClick={() => setPicked(day)}
                  className={cx(
                    'flex h-14 flex-col items-center gap-1 pt-1',
                    border,
                    day === selected && 'bg-accent-soft',
                  )}
                >
                  {number}
                  <span className="flex gap-0.5">
                    {[
                      ...new Set([
                        ...events.map(({ event }) => domainOf(event.domain).css),
                        ...(due.length > 0 ? ['var(--ink-3)'] : []),
                      ]),
                    ]
                      .slice(0, 4)
                      .map((color) => (
                        <Dot key={color} color={color} className="size-1.5" />
                      ))}
                  </span>
                </button>
              );
            }

            const room = total > 4 ? 3 : 4;
            const shown = events.slice(0, room);
            const shownDue = due.slice(0, room - shown.length);
            const more = total - shown.length - shownDue.length;
            return (
              <div key={day} className={cx('flex min-h-32 min-w-0 flex-col gap-0.5 p-1', border, isOutside && 'bg-bg')}>
                <button
                  type="button"
                  aria-label={tr(`Ouvrir le ${longDay(day)}`, `Open ${longDay(day)}`)}
                  onClick={() => onOpenDay(day)}
                  className="flex items-center gap-1 self-stretch rounded text-start hover:bg-sunken"
                >
                  {number}
                  <span className="truncate text-xs text-ink-2">{holidays.get(day)?.replace(/ \(.+\)$/, ' ?')}</span>
                </button>
                {shown.map((occurrence) => (
                  <Pill key={occurrence.key} occurrence={occurrence} />
                ))}
                {shownDue.map((deadline) => (
                  <Pill key={deadline.key} deadline={deadline} />
                ))}
                {more > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenDay(day)}
                    className="rounded px-1.5 text-start text-xs font-medium text-ink-2 hover:bg-sunken"
                  >
                    {more}
                    {tr(' de plus', ' more')}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {!isWide && (
        <div className="mt-4">
          <DayList {...calendar} day={selected} />
          {!occurrences.some((item) => isOn(item, selected)) && !deadlines.some((item) => item.day === selected) && (
            <div className="pt-3">
              <Empty>{tr('Rien de prévu ce jour-là.', 'Nothing planned on that day.')}</Empty>
            </div>
          )}
        </div>
      )}
    </>
  );
}
