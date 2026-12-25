import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Field } from '@/components/fields';
import { TaskItem } from '@/components/items';
import { Button, Empty, Feature, IconButton, Meter, PageHeader, Panel, Stat, useDomains } from '@/components/ui';
import { useNow, useSettings, useTable } from '@/data/hooks';
import { deriveId } from '@/data/ids';
import type { Fields } from '@/data/schema';
import { store } from '@/data/store';
import { addDays, duration, mediumDay, period, startOfWeek, toDay } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { occurrencesBetween } from '@/lib/recurrence';
import { count, money } from '@/lib/text';

const QUESTIONS: { key: 'wins' | 'blockers' | 'focus'; label: string; hint: string }[] = [
  {
    key: 'wins',
    label: tr('Ce qui a bien marché', 'What went well'),
    hint: tr('Avancées, bonnes surprises, choses à refaire', 'Progress, good surprises, things to do again'),
  },
  {
    key: 'blockers',
    label: tr('Ce qui a bloqué', 'What got in the way'),
    hint: tr(
      'Retards, distractions, points à demander aux encadrants',
      'Delays, distractions, points to raise with supervisors',
    ),
  },
  {
    key: 'focus',
    label: tr('Mes trois priorités de la semaine prochaine', 'My three priorities for next week'),
    hint: tr('Une ligne chacune', 'One line each'),
  },
];

/** The figures are computed; only the three answers are written, and saved while typing. */
export function Review() {
  const { today } = useNow();
  const { currency, research_goal_hours: goal } = useSettings();
  const domainOf = useDomains();
  const [week, setWeek] = useState(startOfWeek(today));
  const end = addDays(week, 6);

  const tasks = useTable('tasks');
  const events = useTable('events');
  const sessions = useTable('research_sessions');
  const lessons = useTable('lessons');
  const transactions = useTable('transactions');
  const reviews = useTable('reviews');

  const id = deriveId('review', week);
  const review = reviews.find((row) => row.id === id);
  const previousFocus = reviews.find((row) => row.week_start === addDays(week, -7))?.focus;

  const inWeek = (day: string | null): boolean => day !== null && day >= week && day <= end;
  const research = sessions.filter((row) => inWeek(row.date)).reduce((sum, row) => sum + row.minutes, 0);
  const taught = lessons.filter((row) => inWeek(row.date));
  const finished = tasks.filter((row) => row.done_at !== null && inWeek(toDay(new Date(row.done_at)))).length;
  const balance = transactions
    .filter((row) => inWeek(row.date))
    .reduce((sum, row) => sum + (row.kind === 'income' ? row.amount : -row.amount), 0);
  const late = tasks.filter((row) => row.status === 'todo' && row.due_date !== null && row.due_date < today);
  const inbox = tasks.filter((row) => row.status === 'inbox').length;
  const next = useMemo(() => occurrencesBetween(events, addDays(week, 7), addDays(week, 13)), [events, week]);
  const isCurrent = week === startOfWeek(today);

  const write = (patch: Partial<Fields<'reviews'>>): void => {
    if (review) store.update('reviews', id, patch);
    else store.create('reviews', { week_start: week, ...patch }, id);
  };

  return (
    <>
      <PageHeader title={tr('Revue de semaine', 'Weekly review')} />
      <div className="mb-4 flex flex-wrap items-center gap-1">
        <IconButton
          icon={ChevronLeft}
          label={tr('Semaine précédente', 'Previous week')}
          onClick={() => setWeek(addDays(week, -7))}
        />
        <IconButton
          icon={ChevronRight}
          label={tr('Semaine suivante', 'Next week')}
          disabled={isCurrent}
          onClick={() => setWeek(addDays(week, 7))}
        />
        <h2 className="ms-1 text-lg font-semibold">{period(week, end)}</h2>
        {!isCurrent && (
          <Button small className="ms-auto" onClick={() => setWeek(startOfWeek(today))}>
            {tr('Cette semaine', 'This week')}
          </Button>
        )}
      </div>

      <Feature className="mb-5">
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 p-5 sm:p-6 lg:grid-cols-4 lg:pe-64">
          <div>
            <Stat
              label={tr('Recherche', 'Research')}
              value={duration(research)}
              note={tr(`sur ${goal} h`, `of ${goal} h`)}
            />
            <div className="mt-2">
              <Meter value={research / 60} max={goal} label={tr('Heures de recherche', 'Research hours')} />
            </div>
          </div>
          <Stat
            label={tr('Enseignement', 'Teaching')}
            value={duration(taught.reduce((sum, row) => sum + row.minutes, 0))}
            note={count(taught.length, tr('séance notée', 'lesson logged'), tr('séances notées', 'lessons logged'))}
          />
          <Stat label={tr('Tâches terminées', 'Tasks done')} value={String(finished)} />
          <Stat
            label={tr('Solde', 'Balance')}
            value={`${balance < 0 ? '−' : ''}${money(Math.abs(balance), currency)}`}
          />
        </div>
      </Feature>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title={tr('Bilan', 'Looking back')}>
          <div className="grid gap-4 px-4 sm:px-5 pb-4">
            {previousFocus && (
              <div className="rounded-lg bg-sunken px-3 py-2.5">
                <p className="text-sm text-ink-2">
                  {tr('Les priorités que tu avais choisies', 'The priorities you had chosen')}
                </p>
                <p dir="auto" className="whitespace-pre-line">
                  {previousFocus}
                </p>
              </div>
            )}
            {QUESTIONS.map(({ key, label, hint }) => (
              <Field key={`${week}-${key}`} label={label}>
                {(control) => (
                  <textarea
                    {...control}
                    dir="auto"
                    rows={3}
                    placeholder={hint}
                    className="field field-sizing-content min-h-20"
                    value={review?.[key] ?? ''}
                    onChange={(event) => write({ [key]: event.target.value })}
                  />
                )}
              </Field>
            ))}
            <p className="text-sm text-ink-2">{tr('Enregistré pendant la saisie.', 'Saved as you type.')}</p>
          </div>
        </Panel>

        {isCurrent && (
          <div className="grid gap-5">
            <Panel
              title={tr('À remettre au clair', 'To clear up')}
              action={
                inbox > 0 && (
                  <Link to="/taches?onglet=inbox" className="text-sm font-medium text-accent hover:underline">
                    {count(inbox, tr('élément', 'item'))}
                    {tr(" dans l'Inbox", ' in the Inbox')}
                  </Link>
                )
              }
            >
              {late.length === 0 ? (
                <Empty>{tr('Aucune tâche en retard.', 'No late task.')}</Empty>
              ) : (
                <ul className="pb-1">
                  {late.map((task) => (
                    <TaskItem key={task.id} task={task} />
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title={tr('La semaine prochaine', 'Next week')}>
              {next.length === 0 ? (
                <Empty>
                  {tr(
                    "Rien n'est encore prévu. C'est le bon moment pour réserver tes blocs de recherche.",
                    'Nothing is planned yet. It is the right time to book your research blocks.',
                  )}
                </Empty>
              ) : (
                <ul className="px-4 sm:px-5 pb-4">
                  {next.map(({ key, event, date }) => (
                    <li key={key} className="flex items-baseline gap-3 py-1">
                      <span className="w-24 shrink-0 text-sm text-ink-2">{mediumDay(date)}</span>
                      <span className="w-11 shrink-0 text-sm">{event.start_time ?? tr('Jour', 'All day')}</span>
                      <span className="min-w-0 flex-1">
                        {event.title} <span className="text-sm text-ink-2">{domainOf(event.domain).label}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        )}
      </div>
    </>
  );
}
