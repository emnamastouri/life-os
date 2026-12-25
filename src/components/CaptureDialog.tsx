import { useMemo, useState } from 'react';
import { useSettings } from '@/data/hooks';
import { store } from '@/data/store';
import { parseCapture } from '@/lib/capture';
import { capitalize, relativeDay, today, toMinutes, toTime } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { PRIORITIES } from '@/lib/labels';
import { parseAmount } from '@/lib/text';
import { Dialog } from './Dialog';
import { openDialog } from './dialogs';
import { Choice, Field, GroupField } from './fields';
import { toast } from './toast';
import { Badge, Button, useDomains } from './ui';

type Target = 'task' | 'event' | 'transaction' | 'papers' | 'wishes' | 'media';

const TARGETS: { value: Target; label: string }[] = [
  { value: 'task', label: tr('Tâche', 'Task') },
  { value: 'event', label: tr('Événement', 'Event') },
  { value: 'transaction', label: tr('Dépense', 'Expense') },
  { value: 'papers', label: tr('Lecture', 'Reading') },
  { value: 'wishes', label: tr('Envie', 'Wish') },
  { value: 'media', label: tr('Film ou série', 'Movie or show') },
];

/** One line, understood on the fly. Without a date or a priority, it goes to the Inbox to be sorted later. */
export function CaptureDialog({ text: initial = '', onClose }: { text?: string; onClose: () => void }) {
  const { domains } = useSettings();
  const domainOf = useDomains();
  const [text, setText] = useState(initial);
  const [choice, setChoice] = useState<Target | null>(null);
  const parsed = useMemo(() => parseCapture(text, domains), [text, domains]);
  // A time means an appointment, unless another type was chosen.
  const target: Target = choice ?? (parsed.start ? 'event' : 'task');
  const isSorted = parsed.date !== null || parsed.priority > 0;

  const save = (): void => {
    const raw = text.trim();
    if (!raw) return;
    const title = parsed.title || raw;
    const link = /https?:\/\/\S+/.exec(raw)?.[0] ?? '';
    const withoutLink = title.replace(link, '').trim() || link;
    switch (target) {
      case 'task': {
        const task = store.create('tasks', {
          title,
          status: isSorted ? 'todo' : 'inbox',
          due_date: parsed.date,
          priority: parsed.priority,
          domain: parsed.domain,
          tags: parsed.tags,
        });
        toast(isSorted ? tr('Tâche ajoutée', 'Task added') : tr("Ajouté à l'Inbox", 'Added to the Inbox'), () =>
          store.remove('tasks', task.id),
        );
        break;
      }
      case 'event': {
        const start = parsed.start ?? '09:00';
        openDialog({
          kind: 'event',
          draft: {
            title: withoutLink === link ? '' : withoutLink,
            url: link,
            date: parsed.date ?? today(),
            start_time: start,
            end_time: parsed.end ?? toTime(toMinutes(start) + 60),
            domain: parsed.domain ?? 'personal',
          },
        });
        break;
      }
      case 'transaction': {
        const found = /(?:^|\s)(\d+(?:[.,]\d+)?)(?:\s*(?:dt|tnd|dinars?))?(?=\s|$)/i.exec(raw);
        openDialog({
          kind: 'transaction',
          draft: {
            amount: found ? (parseAmount(found[1]!) ?? 0) : 0,
            label: (found ? raw.replace(found[0], ' ') : raw).replace(/\s+/g, ' ').trim(),
          },
        });
        break;
      }
      default: {
        const created =
          target === 'papers'
            ? store.create('papers', { title: withoutLink, url: link, tags: parsed.tags, priority: parsed.priority })
            : target === 'wishes'
              ? store.create('wishes', { title: withoutLink, url: link, priority: parsed.priority })
              : store.create('media', { title: raw });
        toast(
          {
            papers: tr('Ajouté aux lectures', 'Added to the reading list'),
            wishes: tr('Ajouté aux envies', 'Added to the wishlist'),
            media: tr('Ajouté à la liste à regarder', 'Added to the watchlist'),
          }[target],
          () => store.remove(target, created.id),
        );
      }
    }
    onClose();
  };

  const showsDetails = target === 'task' || target === 'event';
  return (
    <Dialog
      title={tr('Capture rapide', 'Quick capture')}
      onClose={onClose}
      onSubmit={save}
      unsaved={text.trim() !== '' && text !== initial}
      footer={
        <Button look="primary" type="submit" disabled={!text.trim()}>
          {target === 'event' || target === 'transaction' ? tr('Continuer', 'Continue') : tr('Ajouter', 'Add')}
        </Button>
      }
    >
      <div className="grid gap-4">
        <Field
          label={tr('À ne pas oublier', "Don't forget")}
          hint={tr(
            'Exemple : Corriger les copies vendredi !1 @univ #examen. Un horaire comme 14h-16h crée un événement.',
            'Example: Grade the papers friday !1 @univ #exam. A time such as 2pm-4pm creates an event.',
          )}
        >
          {(control) => (
            <input
              {...control}
              dir="auto"
              data-autofocus
              autoComplete="off"
              enterKeyHint="done"
              className="field text-lg"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          )}
        </Field>
        <GroupField label="Type">
          <Choice value={target} options={TARGETS} onChange={setChoice} />
        </GroupField>
        {showsDetails && text.trim() && (
          <p className="flex min-h-6 flex-wrap items-center gap-1.5 text-sm text-ink-2" role="status">
            {target === 'task' &&
              !isSorted &&
              tr("Ira dans l'Inbox, à trier plus tard.", 'Goes to the Inbox, to sort later.')}
            {parsed.date && <Badge tone="accent">{capitalize(relativeDay(parsed.date))}</Badge>}
            {parsed.start && target === 'event' && (
              <Badge tone="accent">
                {parsed.end ? `${parsed.start} ${tr('à', 'to')} ${parsed.end}` : parsed.start}
              </Badge>
            )}
            {parsed.priority > 0 && (
              <Badge tone="accent">
                {tr('Priorité ', 'Priority ')}
                {PRIORITIES[parsed.priority].toLowerCase()}
              </Badge>
            )}
            {parsed.domain && <Badge tone="accent">{domainOf(parsed.domain).label}</Badge>}
            {parsed.tags.map((tag) => (
              <Badge key={tag}>#{tag}</Badge>
            ))}
          </p>
        )}
      </div>
    </Dialog>
  );
}
