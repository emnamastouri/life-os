import { CalendarPlus, ExternalLink, Play, Plus } from 'lucide-react';
import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { lessonIdFor } from '@/data/actions';
import { useNow, useSettings, useTable } from '@/data/hooks';
import type { LessonRow } from '@/data/schema';
import { openDialog } from '@/components/dialogs';
import { BillItem, MeetingItem, MilestoneItem, TaskItem } from '@/components/items';
import { openLessonFor, previousLesson } from '@/components/lessons';
import { Sky } from '@/components/Sky';
import { Badge, Button, cx, DomainTag, Empty, Panel, Ring, Row, useDomains } from '@/components/ui';
import {
  capitalize,
  daysBetween,
  duration,
  longDay,
  range,
  shortWeekday,
  startOfWeek,
  toMinutes,
  toTime,
  weekday,
} from '@/lib/dates';
import { holidayOn } from '@/lib/holidays';
import { tr } from '@/lib/i18n';
import { isOpenMilestone, isUnpaid, workCount } from '@/lib/labels';
import { currentPeriod } from '@/lib/periods';
import { placeSideBySide } from '@/lib/layout';
import { isOn, occurrencesBetween, type Occurrence } from '@/lib/recurrence';
import { count, money, safeUrl } from '@/lib/text';
import { startTimer, useTimer } from '@/lib/timer';

export function Today() {
  const { today, minutes: now } = useNow();
  const settings = useSettings();
  const events = useTable('events');
  const tasks = useTable('tasks');
  const bills = useTable('bills');
  const milestones = useTable('milestones');
  const lessons = useTable('lessons');
  const students = useTable('students');
  const meetings = useTable('meetings');
  const reviews = useTable('reviews');

  const agenda = useMemo(
    () => occurrencesBetween(events, today, today).filter((occurrence) => isOn(occurrence, today)),
    [events, today],
  );

  const open = tasks.filter((task) => task.status === 'todo');
  const important = open
    .filter((task) => (task.due_date !== null && task.due_date <= today) || task.priority === 1)
    .sort((a, b) => (a.due_date ?? '9').localeCompare(b.due_date ?? '9') || (a.priority || 4) - (b.priority || 4));
  const inbox = tasks.filter((task) => task.status === 'inbox').length;

  const dueBills = bills
    .filter((bill) => bill.status === 'pending' && daysBetween(today, bill.due_date) <= 7)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  const dueMilestones = milestones
    .filter((item) => isOpenMilestone(item) && item.due_date !== null && daysBetween(today, item.due_date) <= 21)
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!));

  const nextMeetings = meetings
    .filter((meeting) => meeting.date >= today && daysBetween(today, meeting.date) <= 7)
    .sort((a, b) => a.date.localeCompare(b.date));

  const unpaid = lessons.filter(isUnpaid);
  const known = unpaid.every((lesson) => lesson.amount !== null);
  const duePeriods = students.filter((student) => currentPeriod(student, unpaid)?.isOver);
  const owed = unpaid.reduce((sum, lesson) => sum + (lesson.amount ?? 0), 0);
  const holiday = settings.show_holidays ? holidayOn(today) : null;
  const week = startOfWeek(today);
  const needsReview = weekday(today) >= 5 && !reviews.some((review) => review.week_start === week);

  const summary = [
    agenda.length > 0
      ? count(agenda.length, tr('rendez-vous', 'appointment'), tr('rendez-vous', 'appointments'))
      : tr('Aucun rendez-vous', 'No appointment'),
    important.length > 0 &&
      count(important.length, tr('tâche prioritaire', 'priority task'), tr('tâches prioritaires', 'priority tasks')),
    dueBills.length > 0 &&
      count(dueBills.length, tr('facture proche', 'bill due soon'), tr('factures proches', 'bills due soon')),
  ].filter(Boolean);

  return (
    <>
      <DayHero agenda={agenda} now={now} today={today}>
        <header className="px-5 pt-5 pb-32 text-white sm:px-7 sm:pt-7 sm:pb-36">
          <p className="font-medium">
            {now >= 18 * 60 || now < 4 * 60 ? tr('Bonsoir', 'Good evening') : tr('Bonjour', 'Hello')}
            {settings.name && ` ${settings.name}`}
          </p>
          <h1 className="wide mt-0.5 text-[32px] leading-[1.05] font-bold sm:text-[44px]">
            {capitalize(longDay(today))}
          </h1>
          <p className="mt-2 max-w-md font-medium">
            {summary.join(', ')}
            {holiday && tr(`. Férié : ${holiday}`, `. Public holiday: ${holiday}`)}
          </p>
        </header>
      </DayHero>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="contents lg:grid lg:gap-5">
          <Panel
            title={tr('Programme', 'Schedule')}
            action={
              <Button
                look="quiet"
                small
                icon={Plus}
                onClick={() => openDialog({ kind: 'event', draft: { date: today } })}
              >
                {tr('Ajouter', 'Add')}
              </Button>
            }
          >
            {agenda.length > 0 ? (
              <ul className="pb-2">
                {agenda.map((occurrence) => (
                  <AgendaItem key={occurrence.key} occurrence={occurrence} lessons={lessons} now={now} />
                ))}
              </ul>
            ) : (
              <Empty>{tr("Rien de prévu aujourd'hui.", 'Nothing planned today.')}</Empty>
            )}
          </Panel>

          <Panel
            title={tr('Tâches prioritaires', 'Priority tasks')}
            action={
              inbox > 0 && (
                <Link to="/taches" className="rounded-md px-1 text-sm font-semibold text-accent hover:underline">
                  {count(inbox, tr('élément', 'item'))}
                  {tr(' à trier', ' to sort')}
                </Link>
              )
            }
          >
            {important.length > 0 ? (
              <ul className="pb-1">
                {important.map((task) => (
                  <TaskItem key={task.id} task={task} />
                ))}
              </ul>
            ) : (
              <Empty>
                {open.length > 0
                  ? tr(
                      `Rien d'urgent. ${count(open.length, 'tâche attend', 'tâches attendent')} dans ta liste.`,
                      `Nothing urgent. ${count(open.length, 'task')} waiting in your list.`,
                    )
                  : tr(
                      "Les tâches du jour, en retard ou de priorité haute s'afficheront ici.",
                      'Tasks that are due today, late or high priority will appear here.',
                    )}
              </Empty>
            )}
          </Panel>

          <ResearchPanel week={week} goal={settings.research_goal_hours} today={today} />
        </div>

        <div className="contents lg:grid lg:gap-5">
          <Panel title={tr('Échéances', 'Coming up')}>
            {dueBills.length + dueMilestones.length + nextMeetings.length > 0 ? (
              <ul className="pb-1">
                {nextMeetings.map((meeting) => (
                  <MeetingItem key={meeting.id} meeting={meeting} />
                ))}
                {dueBills.map((bill) => (
                  <BillItem key={bill.id} bill={bill} />
                ))}
                {dueMilestones.map((milestone) => (
                  <MilestoneItem key={milestone.id} milestone={milestone} />
                ))}
              </ul>
            ) : (
              <Empty>
                {tr(
                  'Aucune facture ni réunion dans les 7 jours, aucune étape de thèse dans les 3 semaines.',
                  'No bill or meeting in the next 7 days, no thesis milestone in the next 3 weeks.',
                )}
              </Empty>
            )}
          </Panel>

          {unpaid.length > 0 && (
            <Panel title={tr('En attente de paiement', 'Waiting for payment')}>
              {duePeriods.length > 0 && (
                <ul className="pb-3">
                  {duePeriods.map((student) => (
                    <Row
                      key={student.id}
                      title={student.name}
                      meta={tr(
                        `${count(student.pay_weeks!, 'semaine terminée', 'semaines terminées')}, paiement à demander`,
                        `${count(student.pay_weeks!, 'week')} completed, payment due`,
                      )}
                      end={
                        <Button small onClick={() => openDialog({ kind: 'collect', student })}>
                          {tr('Somme reçue', 'Payment received')}
                        </Button>
                      }
                    />
                  ))}
                </ul>
              )}
              <p className="flex items-baseline justify-between gap-3 px-4 pb-5 sm:px-5">
                <span>
                  <strong className="wide text-2xl font-semibold">
                    {known
                      ? money(owed, settings.currency)
                      : duration(unpaid.reduce((sum, lesson) => sum + lesson.minutes, 0))}
                  </strong>
                  <span className="block text-ink-2">{workCount(unpaid)}</span>
                </span>
                <Link to="/enseignement" className="font-medium text-accent hover:underline">
                  {tr('Voir', 'See')}
                </Link>
              </p>
            </Panel>
          )}

          {needsReview && (
            <Panel title={tr('Revue de semaine', 'Weekly review')} className="max-lg:order-2">
              <p className="px-4 pb-5 text-ink-2 sm:px-5">
                {tr(
                  'Dix minutes pour faire le point et choisir les priorités de la semaine prochaine.',
                  'Ten minutes to look back and choose the priorities for next week.',
                )}{' '}
                <Link to="/revue" className="font-medium text-accent hover:underline">
                  {tr('Commencer', 'Start')}
                </Link>
              </p>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

/** The day at a glance: the light outside, what is taken, what is free, and where we are now. */
function DayHero({
  agenda,
  now,
  today,
  children,
}: {
  agenda: Occurrence[];
  now: number;
  today: string;
  children: ReactNode;
}) {
  const domainOf = useDomains();
  const timed = agenda
    .filter(({ event }) => !event.all_day && event.start_time && event.end_time)
    .map((item) => ({ item, start: toMinutes(item.event.start_time!), end: toMinutes(item.event.end_time!) }));
  const from = Math.min(8 * 60, ...timed.map((block) => Math.floor(block.start / 60) * 60));
  const to = Math.max(20 * 60, ...timed.map((block) => Math.ceil(block.end / 60) * 60));
  const at = (minutes: number): string => `${((minutes - from) / (to - from)) * 100}%`;
  const hours = Array.from({ length: Math.floor((to - from) / 120) + 1 }, (_, i) => from + i * 120);

  // The next free time of at least 45 minutes before 8 p.m.
  let cursor = Math.max(from, Math.ceil(now / 15) * 15);
  let free: { start: number; end: number } | null = null;
  for (const block of [...timed].sort((a, b) => a.start - b.start)) {
    if (block.end <= cursor) continue;
    if (block.start - cursor >= 45) break;
    cursor = Math.max(cursor, block.end);
  }
  const nextStart = Math.min(20 * 60, ...timed.filter((block) => block.start >= cursor).map((block) => block.start));
  if (nextStart - cursor >= 45) free = { start: cursor, end: nextStart };

  return (
    <section
      aria-label={tr("La journée en un coup d'œil", 'The day at a glance')}
      className="enter overflow-hidden rounded-[26px] border border-line bg-surface shadow-soft"
    >
      <Sky day={today} minutes={now} at={(minutes) => (minutes - from) / (to - from)}>
        {children}
      </Sky>
      <div className="px-4 pt-4 pb-3 sm:px-6">
        <div aria-hidden className="relative h-11 rounded-xl bg-sunken">
          {placeSideBySide(timed).map(({ item, start, end, column, columns }, index) => (
            <button
              key={item.key}
              type="button"
              tabIndex={-1}
              title={`${item.event.start_time} ${tr('à', 'to')} ${item.event.end_time}${tr(' : ', ': ')}${item.event.title}`}
              onClick={() => openDialog({ kind: 'event', row: item.event, occurrence: item.date })}
              className={cx(
                'pop-in absolute rounded-lg transition-[filter] hover:brightness-110',
                end <= now && 'opacity-45',
              )}
              style={
                {
                  left: at(start),
                  width: `calc(${((end - start) / (to - from)) * 100}% - 2px)`,
                  top: `${(column / columns) * 100}%`,
                  height: `calc(${100 / columns}% - ${columns > 1 ? 1 : 0}px)`,
                  background: domainOf(item.event.domain).css,
                  '--i': index + 4,
                } as CSSProperties
              }
            />
          ))}
          {now >= from && now <= to && (
            <span
              className="pointer-events-none absolute -inset-y-1.5 w-[3px] -translate-x-1/2 rounded-full bg-hot ring-3 ring-surface"
              style={{ left: at(now) }}
            />
          )}
        </div>
        <div aria-hidden className="relative mt-1.5 h-4 text-xs text-ink-3">
          {hours.map((hour) => (
            <span
              key={hour}
              className={cx('absolute', hour === from ? '' : hour === to ? '-translate-x-full' : '-translate-x-1/2')}
              style={{ left: at(hour) }}
            >
              {hour / 60}
              {tr('h', ':00')}
            </span>
          ))}
        </div>
        {free && (
          <p className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span>
              {tr('Prochain temps libre : ', 'Next free time: ')}
              <strong className="font-semibold">{toTime(free.start)}</strong>
              {tr(' à', ' to')} <strong className="font-semibold">{toTime(free.end)}</strong>
              <span className="text-ink-2"> ({duration(free.end - free.start)})</span>
            </span>
            <Button
              look="quiet"
              small
              icon={CalendarPlus}
              className="-mx-3"
              onClick={() =>
                openDialog({
                  kind: 'event',
                  draft: {
                    title: tr('Bloc de recherche', 'Research block'),
                    domain: 'research',
                    date: today,
                    start_time: toTime(free.start),
                    end_time: toTime(Math.min(free.end, free.start + 120)),
                  },
                })
              }
            >
              {tr('Réserver pour la recherche', 'Book for research')}
            </Button>
          </p>
        )}
      </div>
    </section>
  );
}

function AgendaItem({ occurrence, lessons, now }: { occurrence: Occurrence; lessons: LessonRow[]; now: number }) {
  const { event, date } = occurrence;
  const domain = useDomains()(event.domain);
  const { timer } = useTimer();
  const link = safeUrl(event.url);
  const start = event.start_time ? toMinutes(event.start_time) : null;
  const end = event.end_time ? toMinutes(event.end_time) : null;
  const isPast = end !== null && end <= now;
  const isNow = start !== null && end !== null && start <= now && now < end;
  const isLogged = lessons.some((lesson) => lesson.id === lessonIdFor(event, date));
  const planned = event.student_id ? previousLesson(lessons, event.student_id, date)?.next_step : '';

  return (
    <li
      style={{ '--c': domain.css } as CSSProperties}
      className={cx(
        'row-in relative mx-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-2 py-2.5 sm:px-3',
        isNow && 'bg-[color-mix(in_oklab,var(--c)_13%,var(--surface))]',
      )}
    >
      <span className={cx('w-12 shrink-0 text-sm', isPast ? 'text-ink-3' : 'text-ink-2')}>
        {event.all_day ? (
          tr('Jour', 'All day')
        ) : (
          <>
            <span className={cx('block font-semibold', isPast ? 'text-ink-3' : 'text-ink')}>{event.start_time}</span>
            {event.end_time}
          </>
        )}
      </span>
      <span aria-hidden className="w-1 self-stretch rounded-full bg-(--c)" />
      <button
        type="button"
        className="min-w-0 flex-1 basis-40 rounded-md text-start"
        onClick={() => openDialog({ kind: 'event', row: event, occurrence: date })}
      >
        <span dir="auto" className={cx('block font-semibold wrap-anywhere', isPast && 'text-ink-2')}>
          {event.title}
        </span>
        <span className="flex flex-wrap gap-x-3 text-sm text-ink-2">
          <DomainTag id={event.domain} />
          {event.location && <span>{event.location}</span>}
        </span>
        {planned && !isLogged && (
          <span className="mt-0.5 block text-sm">
            {tr('À préparer : ', 'To prepare: ')}
            {planned}
          </span>
        )}
      </button>
      <span className="flex flex-wrap items-center gap-1.5">
        {isNow && (
          <Badge tone="accent">
            <span aria-hidden className="breathe size-1.5 rounded-full bg-hot" />
            {tr('En cours', 'Now')}
          </Badge>
        )}
        {link && (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-[10px] bg-accent-soft px-3 text-sm font-semibold text-accent transition-[filter,scale] hover:brightness-95 active:scale-96"
          >
            <ExternalLink aria-hidden size={15} />
            {tr('Rejoindre', 'Join')}
          </a>
        )}
        {event.student_id && (start === null || start <= now) && (
          <Button small look={isLogged ? 'quiet' : 'plain'} onClick={() => openLessonFor(occurrence)}>
            {isLogged ? tr('Séance notée', 'Lesson logged') : tr('Noter la séance', 'Log lesson')}
          </Button>
        )}
        {event.domain === 'research' && !timer && !isPast && (
          <Button
            small
            icon={Play}
            onClick={() =>
              startTimer('writing', start !== null && end !== null ? end - Math.max(start, now) : 50, event.title)
            }
          >
            {tr('Démarrer', 'Start')}
          </Button>
        )}
      </span>
    </li>
  );
}

function ResearchPanel({ week, goal, today }: { week: string; goal: number; today: string }) {
  const { timer } = useTimer();
  const sessions = useTable('research_sessions');
  const days = range(week, 7).map((day) => ({
    day,
    minutes: sessions.reduce((sum, session) => (session.date === day ? sum + session.minutes : sum), 0),
  }));
  const done = days.reduce((sum, { minutes }) => sum + minutes, 0);
  const longest = Math.max(60, ...days.map(({ minutes }) => minutes));
  const left = goal * 60 - done;
  return (
    <Panel
      title={tr('Recherche cette semaine', 'Research this week')}
      className="max-lg:order-1"
      action={
        !timer && (
          <Button look="quiet" small icon={Play} onClick={() => startTimer('writing', 50)}>
            50 min
          </Button>
        )
      }
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 px-4 pt-1 pb-5 sm:px-5">
        <Ring value={done / 60} max={goal} label={tr('Heures de recherche cette semaine', 'Research hours this week')}>
          <strong key={done} className="wide value-in text-lg leading-tight font-semibold">
            {duration(done)}
          </strong>
          <span className="text-xs text-ink-2">
            {tr('sur ', 'of ')}
            {goal}
            {' h'}
          </span>
        </Ring>
        <div className="min-w-44 flex-1">
          <ul aria-label={tr('Heures par jour', 'Hours per day')} className="flex items-end gap-1.5">
            {days.map(({ day, minutes }, i) => (
              <li
                key={day}
                title={`${capitalize(longDay(day))}${tr(' : ', ': ')}${duration(minutes)}`}
                className="flex-1 text-center text-xs text-ink-2"
              >
                <span className="sr-only">
                  {longDay(day)}
                  {tr(' : ', ': ')}
                  {duration(minutes)}
                </span>
                <span aria-hidden className="flex h-14 items-end justify-center rounded-md bg-sunken">
                  {minutes > 0 && (
                    <span
                      className="grow-up w-full rounded-md bg-fill"
                      style={{ height: `${Math.max(10, (minutes / longest) * 100)}%`, '--i': i } as CSSProperties}
                    />
                  )}
                </span>
                <span aria-hidden className={cx('mt-1 block', day === today && 'font-bold text-accent')}>
                  {shortWeekday(day).charAt(0).toUpperCase()}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-ink-2">
            {left > 0 ? (
              <>
                {tr('Encore ', 'Another ')}
                <strong className="font-semibold text-ink">{duration(left)}</strong>
                {tr(' pour atteindre ton objectif.', ' to reach your goal.')}
              </>
            ) : (
              tr('Objectif de la semaine atteint.', "This week's goal is reached.")
            )}
          </p>
        </div>
      </div>
    </Panel>
  );
}
