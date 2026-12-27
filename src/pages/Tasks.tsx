import { useMemo, useState } from 'react';
import { openDialog } from '@/components/dialogs';
import { TaskItem } from '@/components/items';
import { removeWithUndo, toast } from '@/components/toast';
import { Button, Empty, IconButton, PageHeader, Panel, Tabs } from '@/components/ui';
import { convertTask } from '@/data/actions';
import { useNow, useSettings, useTable } from '@/data/hooks';
import type { Fields, TaskRow } from '@/data/schema';
import { store } from '@/data/store';
import { parseCapture } from '@/lib/capture';
import { addDays, relativeDay, shortDay, startOfWeek } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { useTab } from '@/lib/useTab';
import { matches } from '@/lib/text';
import { Plus, Trash2 } from 'lucide-react';

const TABS = ['inbox', 'a-faire', 'terminees'] as const;

export function Tasks() {
  const tasks = useTable('tasks');
  const inbox = tasks
    .filter((task) => task.status === 'inbox')
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  // Chosen once, when the first tasks are there (a new device starts empty, then syncs):
  // sorting the last Inbox line must not change the page under the finger.
  const [first, setFirst] = useState<(typeof TABS)[number] | null>(null);
  if (first === null && tasks.length > 0) setFirst(inbox.length > 0 ? 'inbox' : 'a-faire');
  const [tab, setTab] = useTab(TABS, first ?? 'inbox');

  return (
    <>
      <PageHeader title={tr('Tâches', 'Tasks')}>
        <Button look="primary" icon={Plus} onClick={() => openDialog({ kind: 'task' })}>
          {tr('Nouvelle tâche', 'New task')}
        </Button>
      </PageHeader>
      <div className="mb-4">
        <Tabs
          label={tr('Liste affichée', 'List shown')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'inbox', label: 'Inbox', count: inbox.length },
            {
              value: 'a-faire',
              label: tr('À faire', 'To do'),
              count: tasks.filter((task) => task.status === 'todo').length,
            },
            { value: 'terminees', label: tr('Terminées', 'Done') },
          ]}
        />
      </div>
      {tab === 'inbox' && <Inbox tasks={inbox} />}
      {tab === 'a-faire' && <Todo tasks={tasks.filter((task) => task.status === 'todo')} />}
      {tab === 'terminees' && <Done tasks={tasks.filter((task) => task.status === 'done')} />}
    </>
  );
}

function Inbox({ tasks }: { tasks: TaskRow[] }) {
  const { domains } = useSettings();
  const [text, setText] = useState('');
  return (
    <Panel>
      <form
        className="flex gap-2 border-b border-line p-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim()) return;
          const parsed = parseCapture(text, domains);
          const isSorted = parsed.date !== null || parsed.priority > 0;
          store.create('tasks', {
            title: parsed.title || text.trim(),
            status: isSorted ? 'todo' : 'inbox',
            due_date: parsed.date,
            priority: parsed.priority,
            domain: parsed.domain,
            tags: parsed.tags,
          });
          if (isSorted) toast(tr('Tâche rangée dans « À faire »', 'Task moved to “To do”'));
          setText('');
        }}
      >
        <input
          aria-label={tr('Capturer une idée', 'Capture an idea')}
          dir="auto"
          className="field"
          autoComplete="off"
          placeholder={tr('Une idée, une chose à faire, un lien…', 'An idea, something to do, a link…')}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit">{tr('Ajouter', 'Add')}</Button>
      </form>
      {tasks.length > 0 ? (
        <ul>
          {tasks.map((task) => (
            <InboxItem key={task.id} task={task} />
          ))}
        </ul>
      ) : (
        <div className="pt-4">
          <Empty>
            {tr(
              "L'Inbox est vide. Note ici tout ce qui te passe par la tête, puis donne une date ou une priorité à chaque élément quand tu as un moment.",
              'The Inbox is empty. Note anything that crosses your mind, then give each item a date or a priority when you have a moment.',
            )}
          </Empty>
        </div>
      )}
    </Panel>
  );
}

const DESTINATIONS = [
  { value: 'events', label: tr('Planning', 'Planner') },
  { value: 'milestones', label: tr('Étapes de thèse', 'Thesis milestones') },
  { value: 'papers', label: tr('Lectures', 'Reading') },
  { value: 'wishes', label: tr('Envies', 'Wishlist') },
  { value: 'media', label: tr('Films et séries', 'Movies & shows') },
] as const;
type Destination = (typeof DESTINATIONS)[number]['value'];

function InboxItem({ task }: { task: TaskRow }) {
  const { today } = useNow();
  const monday = addDays(startOfWeek(today), 7);

  const sort = (patch: Partial<Fields<'tasks'>>, text: string): void => {
    store.update('tasks', task.id, { ...patch, status: 'todo' });
    toast(text, () =>
      store.update('tasks', task.id, { status: 'inbox', due_date: task.due_date, priority: task.priority }),
    );
  };
  const move = (target: Destination): void => {
    if (target === 'events') {
      openDialog({
        kind: 'event',
        draft: { title: task.title, notes: task.notes, domain: task.domain ?? 'personal' },
        onSaved: () => store.remove('tasks', task.id),
      });
      return;
    }
    const undo = convertTask(task, target);
    toast(
      tr(
        `Déplacé vers ${DESTINATIONS.find((item) => item.value === target)!.label}`,
        `Moved to ${DESTINATIONS.find((item) => item.value === target)!.label}`,
      ),
      undo,
    );
  };

  return (
    <li className="border-t border-line px-4 sm:px-5 py-3 first:border-t-0">
      <button
        type="button"
        dir="auto"
        className="block w-fit max-w-full rounded-md text-start font-medium wrap-anywhere hover:text-accent"
        onClick={() => openDialog({ kind: 'task', row: task })}
      >
        {task.title}
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Button small onClick={() => sort({ due_date: today }, tr("Prévu aujourd'hui", 'Planned for today'))}>
          {tr("Aujourd'hui", 'Today')}
        </Button>
        <Button small onClick={() => sort({ due_date: addDays(today, 1) }, tr('Prévu demain', 'Planned for tomorrow'))}>
          {tr('Demain', 'Tomorrow')}
        </Button>
        <Button
          small
          onClick={() =>
            sort(
              { due_date: monday },
              tr(`Prévu ${relativeDay(monday, today)}`, `Planned for ${relativeDay(monday, today)}`),
            )
          }
        >
          {tr('Lundi ', 'Monday ')}
          {shortDay(monday)}
        </Button>
        <Button small onClick={() => sort({ priority: 1 }, tr('Priorité haute', 'High priority'))}>
          {tr('Priorité haute', 'High priority')}
        </Button>
        <Button small onClick={() => sort({ priority: 3 }, tr('Rangé sans date', 'Filed without a date'))}>
          {tr('Un jour', 'Someday')}
        </Button>
        <select
          aria-label={tr(`Déplacer ${task.title} vers une autre liste`, `Move ${task.title} to another list`)}
          className="min-h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm font-medium sm:min-h-8"
          value=""
          onChange={(event) => move(event.target.value as Destination)}
        >
          <option value="" disabled>
            {tr('Déplacer vers…', 'Move to…')}
          </option>
          {DESTINATIONS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <IconButton
          icon={Trash2}
          size={16}
          label={tr(`Supprimer ${task.title}`, `Delete ${task.title}`)}
          onClick={() => removeWithUndo('tasks', task.id, tr('Élément supprimé', 'Item deleted'))}
        />
      </div>
    </li>
  );
}

function Todo({ tasks }: { tasks: TaskRow[] }) {
  const { today } = useNow();
  const { domains } = useSettings();
  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState('');

  const groups = useMemo(() => {
    const shown = tasks
      .filter((task) => !domain || task.domain === domain)
      .filter((task) => !query.trim() || matches(query, task.title, task.notes, ...task.tags.map((tag) => `#${tag}`)))
      .sort(
        (a, b) =>
          (a.due_date ?? '9').localeCompare(b.due_date ?? '9') ||
          (a.priority || 4) - (b.priority || 4) ||
          a.created_at.localeCompare(b.created_at),
      );
    const sunday = addDays(startOfWeek(today), 6);
    const of = (test: (task: TaskRow) => boolean): TaskRow[] => shown.filter(test);
    return [
      { title: tr('En retard', 'Late'), rows: of((task) => task.due_date !== null && task.due_date < today) },
      { title: tr("Aujourd'hui", 'Today'), rows: of((task) => task.due_date === today) },
      {
        title: tr('Cette semaine', 'This week'),
        rows: of((task) => task.due_date !== null && task.due_date > today && task.due_date <= sunday),
      },
      {
        title: tr('Plus tard', 'Later'),
        rows: of((task) => task.due_date !== null && task.due_date > today && task.due_date > sunday),
      },
      { title: tr('Sans date', 'No date'), rows: of((task) => task.due_date === null) },
    ].filter((group) => group.rows.length > 0);
  }, [tasks, domain, query, today]);

  if (tasks.length === 0) {
    return (
      <Panel className="pt-4">
        <Empty>
          {tr(
            'Aucune tâche en attente. Ajoute une tâche, ou trie ton Inbox.',
            'No task waiting. Add a task, or sort your Inbox.',
          )}
        </Empty>
      </Panel>
    );
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          type="search"
          aria-label={tr('Chercher une tâche', 'Search a task')}
          dir="auto"
          className="field max-w-72 flex-1"
          placeholder={tr('Chercher un mot ou un #tag', 'Search a word or a #tag')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          aria-label={tr('Filtrer par domaine', 'Filter by area')}
          className="field w-auto"
          value={domain}
          onChange={(event) => setDomain(event.target.value)}
        >
          <option value="">{tr('Tous les domaines', 'All areas')}</option>
          {domains.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-5">
        {groups.map((group) => (
          <Panel key={group.title} title={group.title}>
            <ul className="pb-1">
              {group.rows.map((task) => (
                <TaskItem key={task.id} task={task} />
              ))}
            </ul>
          </Panel>
        ))}
        {groups.length === 0 && (
          <Panel className="pt-4">
            <Empty>{tr('Aucune tâche ne correspond.', 'No matching task.')}</Empty>
          </Panel>
        )}
      </div>
    </>
  );
}

function Done({ tasks }: { tasks: TaskRow[] }) {
  const [limit, setLimit] = useState(30);
  const sorted = [...tasks].sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''));
  return (
    <Panel className={sorted.length === 0 ? 'pt-4' : ''}>
      {sorted.length === 0 ? (
        <Empty>{tr('Les tâches terminées restent ici, au cas où.', 'Finished tasks stay here, just in case.')}</Empty>
      ) : (
        <ul>
          {sorted.slice(0, limit).map((task) => (
            <TaskItem key={task.id} task={task} />
          ))}
        </ul>
      )}
      {sorted.length > limit && (
        <div className="border-t border-line p-2">
          <Button look="quiet" small onClick={() => setLimit(limit + 50)}>
            {tr('Voir plus', 'Show more')}
          </Button>
        </div>
      )}
    </Panel>
  );
}
