import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import type { Fields, Subtask, TaskRow } from '@/data/schema';
import { tr } from '@/lib/i18n';
import { RowForm } from './RowForm';
import { CheckCircle, cx, IconButton } from './ui';

export function TaskDialog({
  row,
  draft,
  onClose,
}: {
  row?: TaskRow;
  draft?: Partial<Fields<'tasks'>>;
  onClose: () => void;
}) {
  return (
    <RowForm
      table="tasks"
      row={row}
      draft={{ status: 'todo', ...draft }}
      onClose={onClose}
      titles={{
        create: tr('Nouvelle tâche', 'New task'),
        edit: tr('Modifier la tâche', 'Edit task'),
        removed: tr('Tâche supprimée', 'Task deleted'),
      }}
      fields={[
        { key: 'title', label: tr('Titre', 'Title'), type: 'text', required: true },
        { key: 'due_date', label: tr('Pour le', 'Due'), type: 'date' },
        { key: 'priority', label: tr('Priorité', 'Priority'), type: 'priority' },
        { key: 'domain', label: tr('Domaine', 'Area'), type: 'domain' },
        { key: 'tags', label: 'Tags', type: 'tags' },
        { key: 'notes', label: 'Notes', type: 'long' },
      ]}
      // A task with a date, a priority or a domain is sorted: it leaves the Inbox.
      prepare={(values) => ({
        ...values,
        status:
          values.status === 'inbox' && (values.due_date || values.priority > 0 || values.domain)
            ? 'todo'
            : values.status,
      })}
      extra={(values, set) => <SubtaskEditor value={values.subtasks} onChange={(subtasks) => set({ subtasks })} />}
    />
  );
}

function SubtaskEditor({ value, onChange }: { value: Subtask[]; onChange: (value: Subtask[]) => void }) {
  const [text, setText] = useState('');
  const add = (): void => {
    if (!text.trim()) return;
    onChange([...value, { id: crypto.randomUUID(), title: text.trim(), done: false }]);
    setText('');
  };
  const change = (id: string, patch: Partial<Subtask>): void =>
    onChange(value.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  return (
    <div role="group" aria-label={tr('Sous-tâches', 'Subtasks')}>
      <p className="mb-1 text-sm font-medium text-ink-2">{tr('Sous-tâches', 'Subtasks')}</p>
      <ul>
        {value.map((item) => (
          <li key={item.id} className="flex items-center gap-2 py-0.5">
            <CheckCircle
              checked={item.done}
              label={item.title}
              onChange={() => change(item.id, { done: !item.done })}
            />
            <input
              aria-label={tr('Titre de la sous-tâche', 'Subtask title')}
              dir="auto"
              className={cx(
                'min-h-10 min-w-0 flex-1 rounded-md bg-transparent px-1',
                item.done && 'text-ink-3 line-through',
              )}
              value={item.title}
              onChange={(event) => change(item.id, { title: event.target.value })}
            />
            <IconButton
              icon={X}
              size={16}
              label={tr(`Retirer ${item.title}`, `Remove ${item.title}`)}
              onClick={() => onChange(value.filter((other) => other.id !== item.id))}
            />
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2">
        <input
          aria-label={tr('Nouvelle sous-tâche', 'New subtask')}
          dir="auto"
          className="field"
          placeholder={tr('Ajouter une étape, puis Entrée', 'Add a step, then Enter')}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={add}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && text.trim()) {
              event.preventDefault();
              add();
            }
          }}
        />
        <IconButton icon={Plus} label={tr('Ajouter la sous-tâche', 'Add the subtask')} onClick={add} />
      </div>
    </div>
  );
}
