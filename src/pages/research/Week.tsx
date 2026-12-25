import { CalendarArrowUp, Clock, Play } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BarChart } from '@/components/charts';
import { openDialog } from '@/components/dialogs';
import { Choice, Field, GroupField } from '@/components/fields';
import { TaskItem } from '@/components/items';
import { toast } from '@/components/toast';
import { Button, Empty, IconButton, IconTile, Panel, Row, Stat } from '@/components/ui';
import { useNow, useSettings, useTable } from '@/data/hooks';
import type { ResearchActivity, TaskRow } from '@/data/schema';
import { store } from '@/data/store';
import { addDays, dueFor, duration, mediumDay, shortDay, startOfWeek, type When } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { ACTIVITIES } from '@/lib/labels';
import { startTimer, useTimer } from '@/lib/timer';

/* -- tasks ------------------------------------------------------------------ */

function WeekTasks() {
  const { today } = useNow();
  const tasks = useTable('tasks').filter((task) => task.domain === 'research' && task.status === 'todo');
  const [text, setText] = useState('');
  const [when, setWhen] = useState<When>('this');
  const nextMonday = addDays(startOfWeek(today), 7);
  const byDate = (a: TaskRow, b: TaskRow): number =>
    (a.due_date ?? '9').localeCompare(b.due_date ?? '9') || (a.priority || 4) - (b.priority || 4);

  const groups = [
    {
      title: tr('Cette semaine', 'This week'),
      rows: tasks.filter((task) => task.due_date !== null && task.due_date < nextMonday),
    },
    {
      title: tr('Semaine prochaine', 'Next week'),
      rows: tasks.filter(
        (task) => task.due_date !== null && task.due_date >= nextMonday && task.due_date < addDays(nextMonday, 7),
      ),
    },
    {
      title: tr('Plus tard', 'Later'),
      rows: tasks.filter((task) => task.due_date === null || task.due_date >= addDays(nextMonday, 7)),
    },
  ].filter((group) => group.rows.length > 0);

  return (
    <Panel title={tr('À faire en recherche', 'Research to-dos')}>
      <form
        className="grid gap-2 px-4 sm:px-5 pb-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim()) return;
          store.create('tasks', {
            title: text.trim(),
            status: 'todo',
            domain: 'research',
            due_date: dueFor(when, today),
          });
          setText('');
        }}
      >
        <div className="flex gap-2">
          <input
            aria-label={tr('Nouvelle tâche de recherche', 'New research task')}
            dir="auto"
            className="field"
            autoComplete="off"
            placeholder={tr('Relire la section Méthode', 'Reread the Method section')}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <Button type="submit">{tr('Ajouter', 'Add')}</Button>
        </div>
        <Choice
          value={when}
          onChange={setWhen}
          options={[
            { value: 'this', label: tr('Cette semaine', 'This week') },
            { value: 'next', label: tr('Semaine prochaine', 'Next week') },
            { value: 'later', label: tr('Plus tard', 'Later') },
          ]}
        />
      </form>
      {groups.length === 0 ? (
        <Empty>
          {tr(
            'Rien de prévu. Note ce que tu veux avancer cette semaine, ou prépare déjà la prochaine.',
            'Nothing planned. Note what you want to move forward this week, or prepare the next one.',
          )}
        </Empty>
      ) : (
        groups.map((group) => (
          <section key={group.title}>
            <h3 className="border-t border-line px-4 sm:px-5 pt-3 pb-1 text-sm font-medium text-ink-2">
              {group.title}
            </h3>
            <ul className="pb-1">
              {group.rows.sort(byDate).map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  action={
                    group.title !== tr('Semaine prochaine', 'Next week') && (
                      <IconButton
                        icon={CalendarArrowUp}
                        label={tr(`Prévoir la semaine prochaine : ${task.title}`, `Plan for next week: ${task.title}`)}
                        onClick={() => {
                          const { due_date } = task;
                          store.update('tasks', task.id, { due_date: dueFor('next', today) });
                          toast(tr('Prévue pour la semaine prochaine', 'Planned for next week'), () =>
                            store.update('tasks', task.id, { due_date }),
                          );
                        }}
                      />
                    )
                  }
                />
              ))}
            </ul>
          </section>
        ))
      )}
    </Panel>
  );
}

/* -- time ------------------------------------------------------------------- */

const LENGTHS = [
  { value: 25, label: '25 min' },
  { value: 50, label: '50 min' },
  { value: 90, label: '90 min' },
  { value: 0, label: tr('Libre', 'Open') },
];

function Starter() {
  const [activity, setActivity] = useState<ResearchActivity>('writing');
  const [length, setLength] = useState(50);
  const [note, setNote] = useState('');
  return (
    <Panel title={tr('Bloc de concentration', 'Focus block')}>
      <form
        className="grid gap-4 px-4 sm:px-5 pt-1 pb-4"
        onSubmit={(event) => {
          event.preventDefault();
          startTimer(activity, length, note.trim());
          setNote('');
        }}
      >
        <Field label={tr('Objectif du bloc', 'Goal of the block')}>
          {(control) => (
            <input
              {...control}
              dir="auto"
              className="field"
              autoComplete="off"
              placeholder={tr('Rédiger la section Méthode', 'Write the Method section')}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </Field>
        <GroupField label={tr('Activité', 'Activity')}>
          <Choice
            value={activity}
            onChange={setActivity}
            options={(Object.keys(ACTIVITIES) as ResearchActivity[]).map((value) => ({
              value,
              label: ACTIVITIES[value],
            }))}
          />
        </GroupField>
        <GroupField label={tr('Durée', 'Duration')}>
          <Choice value={length} onChange={setLength} options={LENGTHS} />
        </GroupField>
        <Button look="primary" type="submit" icon={Play} className="justify-self-start">
          {tr('Démarrer', 'Start')}
        </Button>
      </form>
    </Panel>
  );
}

const WEEKS = 12;

export function Week() {
  const { today } = useNow();
  const { timer } = useTimer();
  const { research_goal_hours: goal } = useSettings();
  const sessions = useTable('research_sessions');
  const week = startOfWeek(today);

  const { groups, total, lastWeek, activities } = useMemo(() => {
    const byWeek = new Map<string, number>();
    const byActivity = new Map<ResearchActivity, number>();
    const monthAgo = addDays(today, -28);
    for (const session of sessions) {
      const key = startOfWeek(session.date);
      byWeek.set(key, (byWeek.get(key) ?? 0) + session.minutes);
      if (session.date > monthAgo && session.date <= today) {
        byActivity.set(session.activity, (byActivity.get(session.activity) ?? 0) + session.minutes);
      }
    }
    return {
      groups: Array.from({ length: WEEKS }, (_, i) => {
        const start = addDays(week, (i - WEEKS + 1) * 7);
        return {
          key: start,
          label: `${start.slice(8)}/${start.slice(5, 7)}`,
          title: tr(`Semaine du ${shortDay(start)}`, `Week of ${shortDay(start)}`),
          values: [(byWeek.get(start) ?? 0) / 60],
        };
      }),
      total: byWeek.get(week) ?? 0,
      lastWeek: byWeek.get(addDays(week, -7)) ?? 0,
      activities: [...byActivity].sort((a, b) => b[1] - a[1]),
    };
  }, [sessions, today, week]);

  const recent = [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
  const [limit, setLimit] = useState(10);
  const longest = activities[0]?.[1] ?? 1;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="contents lg:grid lg:gap-5">
        <div className="max-lg:-order-2">
          <WeekTasks />
        </div>
        <Panel title={tr('Heures par semaine', 'Hours per week')}>
          <div className="px-4 sm:px-5 pb-4">
            <div className="mb-4 flex flex-wrap gap-x-10 gap-y-3">
              <Stat
                label={tr('Cette semaine', 'This week')}
                value={duration(total)}
                note={tr(`Objectif : ${goal} h`, `Goal: ${goal} h`)}
              />
              <Stat label={tr('Semaine dernière', 'Last week')} value={duration(lastWeek)} />
            </div>
            <BarChart
              title={tr(`Heures de recherche sur ${WEEKS} semaines`, `Research hours over ${WEEKS} weeks`)}
              groups={groups}
              series={[tr('Recherche', 'Research')]}
              format={(hours) => duration(hours * 60)}
              axis={(hours) => `${hours} h`}
              target={goal > 0 ? { value: goal, label: tr(`Objectif ${goal} h`, `Goal ${goal} h`) } : undefined}
            />
          </div>
        </Panel>
        {activities.length > 0 && (
          <Panel title={tr('Répartition sur 4 semaines', 'Breakdown over 4 weeks')}>
            <ul className="grid gap-3 px-4 sm:px-5 pt-1 pb-4">
              {activities.map(([activity, minutes]) => (
                <li key={activity}>
                  <p className="flex justify-between gap-3">
                    <span>{ACTIVITIES[activity]}</span>
                    <span className="font-medium">{duration(minutes)}</span>
                  </p>
                  <span
                    aria-hidden
                    className="grow-wide mt-1.5 block h-2.5 rounded-e-[5px] bg-(--chart-1)"
                    style={{ width: `${(minutes / longest) * 100}%` }}
                  />
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
      <div className="contents lg:grid lg:gap-5">
        {!timer && (
          <div className="max-lg:-order-1">
            <Starter />
          </div>
        )}
        <Panel title={tr('Dernières sessions', 'Latest sessions')}>
          {recent.length === 0 ? (
            <Empty>
              {tr(
                "Démarre un bloc, ou ajoute après coup le temps passé. Tes sessions s'afficheront ici.",
                'Start a block, or add the time you spent afterwards. Your sessions will appear here.',
              )}
            </Empty>
          ) : (
            <>
              <ul>
                {recent.slice(0, limit).map((session) => (
                  <Row
                    key={session.id}
                    lead={<IconTile icon={Clock} color="magenta" />}
                    title={session.note || ACTIVITIES[session.activity]}
                    meta={
                      <>
                        <span>{mediumDay(session.date)}</span>
                        {session.note && <span>{ACTIVITIES[session.activity]}</span>}
                      </>
                    }
                    end={<span className="font-medium">{duration(session.minutes)}</span>}
                    onOpen={() => openDialog({ kind: 'session', row: session })}
                  />
                ))}
              </ul>
              {recent.length > limit && (
                <div className="border-t border-line p-2">
                  <Button look="quiet" small onClick={() => setLimit(limit + 30)}>
                    {tr('Voir plus', 'Show more')}
                  </Button>
                </div>
              )}
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
