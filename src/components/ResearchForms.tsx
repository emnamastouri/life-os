import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { syncMeetingTasks } from '@/data/actions';
import { useTable } from '@/data/hooks';
import type {
  ExperimentRow,
  Fields,
  MeetingAction,
  MeetingRow,
  MilestoneRow,
  PaperRow,
  SectionRow,
} from '@/data/schema';
import { store } from '@/data/store';
import { today } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { EXPERIMENT_STATUSES, SECTION_STATUSES, SUBMISSION_STATUSES } from '@/lib/labels';
import { distinct } from '@/lib/text';
import { Dialog } from './Dialog';
import { Field } from './fields';
import { RowForm } from './RowForm';
import { toast } from './toast';
import { Button, IconButton } from './ui';

interface Form<Row, Table extends 'milestones' | 'meetings' | 'sections' | 'experiments'> {
  row?: Row;
  draft?: Partial<Fields<Table>>;
  onClose: () => void;
}

const isSent = (status: MilestoneRow['status']): boolean => status !== 'todo' && status !== 'doing';
const isAnswered = (status: MilestoneRow['status']): boolean =>
  status === 'accepted' || status === 'rejected' || status === 'revision';

/** One article sent to one journal or conference. */
export function SubmissionForm({ row, draft, onClose }: Form<MilestoneRow, 'milestones'>) {
  const known = useTable('milestones').filter((item) => item.kind === 'submission');
  const sent = draft?.status && isSent(draft.status) ? { submitted_on: today() } : {};
  return (
    <RowForm
      table="milestones"
      row={row}
      draft={{ kind: 'submission', ...sent, ...draft }}
      onClose={onClose}
      titles={{
        create: tr('Nouvelle soumission', 'New submission'),
        edit: tr('Modifier la soumission', 'Edit submission'),
        removed: tr('Soumission supprimée', 'Submission deleted'),
      }}
      fields={[
        {
          key: 'title',
          label: tr("Titre de l'article", 'Title of the paper'),
          type: 'text',
          required: true,
          suggestions: distinct(known.map((item) => item.title)),
        },
        {
          key: 'venue',
          label: tr('Revue ou conférence', 'Journal or conference'),
          type: 'text',
          required: true,
          suggestions: distinct(known.map((item) => item.venue)),
        },
        {
          key: 'status',
          label: tr('Où en est-on ?', 'Where does it stand?'),
          type: 'choice',
          options: SUBMISSION_STATUSES,
        },
        {
          key: 'due_date',
          label: tr('Date limite', 'Deadline'),
          type: 'date',
          half: true,
          when: (v) => v.status === 'todo' || v.status === 'doing' || v.status === 'revision',
        },
        {
          key: 'submitted_on',
          label: tr('Envoyé le', 'Sent on'),
          type: 'date',
          half: true,
          when: (v) => isSent(v.status),
        },
        {
          key: 'decision_on',
          label: tr('Réponse reçue le', 'Answer received on'),
          type: 'date',
          half: true,
          when: (v) => isAnswered(v.status),
        },
        {
          key: 'url',
          label: tr('Lien de suivi', 'Tracking link'),
          type: 'text',
          placeholder: tr('Plateforme de soumission, appel à articles', 'Submission platform, call for papers'),
        },
        { key: 'notes', label: tr('Avis des relecteurs et notes', 'Reviewer comments and notes'), type: 'long' },
      ]}
      prepare={(values, before) => {
        const isOver = ['accepted', 'rejected', 'done', 'dropped'].includes(values.status);
        return {
          ...values,
          submitted_on: isSent(values.status) ? values.submitted_on : null,
          decision_on: isAnswered(values.status) ? values.decision_on : null,
          done_at: isOver ? (before?.done_at ?? new Date().toISOString()) : null,
        };
      }}
    />
  );
}

export function MeetingForm({ row, draft, onClose }: Form<MeetingRow, 'meetings'>) {
  const people = useTable('meetings').map((meeting) => meeting.people);
  return (
    <RowForm
      table="meetings"
      row={row}
      draft={draft}
      wide
      onClose={onClose}
      onSaved={(saved) => syncMeetingTasks(saved, row)}
      titles={{
        create: tr('Nouvelle réunion', 'New meeting'),
        edit: tr('Modifier la réunion', 'Edit meeting'),
        removed: tr('Réunion supprimée', 'Meeting deleted'),
      }}
      fields={[
        { key: 'date', label: 'Date', type: 'date', required: true, half: true },
        { key: 'people', label: tr('Avec', 'With'), type: 'text', half: true, suggestions: distinct(people) },
        {
          key: 'agenda',
          label: tr('À aborder', 'To discuss'),
          type: 'long',
          placeholder: tr(
            'Questions, points à valider, documents à montrer',
            'Questions, points to agree on, documents to show',
          ),
        },
        { key: 'decisions', label: tr('Remarques et décisions', 'Remarks and decisions'), type: 'long' },
      ]}
      extra={(values, set) => <ActionsEditor value={values.actions} onChange={(actions) => set({ actions })} />}
    />
  );
}

function ActionsEditor({ value, onChange }: { value: MeetingAction[]; onChange: (value: MeetingAction[]) => void }) {
  const [text, setText] = useState('');
  const add = (): void => {
    if (!text.trim()) return;
    onChange([...value, { id: crypto.randomUUID(), title: text.trim(), due: null }]);
    setText('');
  };
  const change = (id: string, patch: Partial<MeetingAction>): void =>
    onChange(value.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  return (
    <div role="group" aria-label="Actions">
      <p className="mb-1 text-sm font-medium text-ink-2">
        {tr('Actions (chacune devient une tâche)', 'Actions (each one becomes a task)')}
      </p>
      <ul className="grid gap-2">
        {value.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Action"
              dir="auto"
              className="field min-w-0 flex-1 basis-52"
              value={item.title}
              onChange={(event) => change(item.id, { title: event.target.value })}
            />
            <input
              aria-label={tr(`Date de : ${item.title}`, `Date of: ${item.title}`)}
              type="date"
              className="field w-40"
              value={item.due ?? ''}
              onChange={(event) => change(item.id, { due: event.target.value || null })}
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
      <div className="mt-2 flex items-center gap-2">
        <input
          aria-label={tr('Nouvelle action', 'New action')}
          dir="auto"
          className="field"
          placeholder={tr('Ajouter une action, puis Entrée', 'Add an action, then Enter')}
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
        <IconButton icon={Plus} label={tr("Ajouter l'action", 'Add the action')} onClick={add} />
      </div>
    </div>
  );
}

export function SectionForm({ row, draft, onClose }: Form<SectionRow, 'sections'>) {
  const chapters = useTable('sections').map((section) => section.chapter);
  return (
    <RowForm
      table="sections"
      row={row}
      draft={draft}
      onClose={onClose}
      titles={{
        create: tr('Nouvelle section', 'New section'),
        edit: tr('Modifier la section', 'Edit section'),
        removed: tr('Section supprimée', 'Section deleted'),
      }}
      fields={[
        {
          key: 'chapter',
          label: tr('Chapitre ou article', 'Chapter or paper'),
          type: 'text',
          suggestions: distinct(chapters),
          hint: tr(
            "Commence par un numéro pour garder l'ordre : 2. État de l'art",
            'Start with a number to keep the order: 2. State of the art',
          ),
        },
        { key: 'title', label: 'Section', type: 'text', required: true },
        { key: 'status', label: tr('Statut', 'Status'), type: 'choice', options: SECTION_STATUSES },
        { key: 'words', label: tr('Mots écrits', 'Words written'), type: 'integer', half: true },
        { key: 'target', label: tr('Mots visés', 'Target words'), type: 'integer', half: true },
        {
          key: 'notes',
          label: 'Notes',
          type: 'long',
          placeholder: tr('Ce qui manque, références à ajouter', 'What is missing, references to add'),
        },
      ]}
      prepare={(values) => ({ ...values, words: values.words ?? 0 })}
    />
  );
}

export function ExperimentForm({ row, draft, onClose }: Form<ExperimentRow, 'experiments'>) {
  return (
    <RowForm
      table="experiments"
      row={row}
      draft={draft}
      wide
      onClose={onClose}
      titles={{
        create: tr('Nouvelle expérience', 'New experiment'),
        edit: tr("Modifier l'expérience", 'Edit experiment'),
        removed: tr('Expérience supprimée', 'Experiment deleted'),
      }}
      fields={[
        { key: 'title', label: tr('Titre', 'Title'), type: 'text', required: true },
        { key: 'date', label: 'Date', type: 'date', required: true, half: true },
        { key: 'status', label: tr('Statut', 'Status'), type: 'choice', options: EXPERIMENT_STATUSES },
        { key: 'hypothesis', label: tr('Ce que je veux vérifier', 'What I want to check'), type: 'long' },
        {
          key: 'setup',
          label: tr('Données, paramètres, version du code', 'Data, parameters, code version'),
          type: 'long',
        },
        { key: 'result', label: tr('Résultat', 'Result'), type: 'long' },
        { key: 'conclusion', label: tr("Ce que j'en conclus", 'What I conclude'), type: 'long' },
        { key: 'tags', label: 'Tags', type: 'tags' },
        {
          key: 'url',
          label: tr('Lien', 'Link'),
          type: 'text',
          placeholder: tr('Dépôt, notebook, dossier de résultats', 'Repository, notebook, results folder'),
        },
      ]}
    />
  );
}

/** PRISMA asks for the reason of every exclusion made after reading the full text. */
export function ExcludeDialog({ paper, onClose }: { paper: PaperRow; onClose: () => void }) {
  const [reason, setReason] = useState(paper.review_reason);
  const reasons = distinct(useTable('papers').map((other) => other.review_reason));
  return (
    <Dialog
      title={tr('Exclure après lecture', 'Exclude after reading')}
      onClose={onClose}
      onSubmit={() => {
        if (!reason.trim()) return;
        store.update('papers', paper.id, { review: 'excluded_full', review_reason: reason.trim() });
        toast(tr('Article exclu', 'Paper excluded'), () =>
          store.update('papers', paper.id, { review: paper.review, review_reason: paper.review_reason }),
        );
        onClose();
      }}
      footer={
        <Button look="primary" type="submit" disabled={!reason.trim()}>
          {tr('Exclure', 'Exclude')}
        </Button>
      }
    >
      <p dir="auto" className="mb-4 font-medium">
        {paper.title}
      </p>
      <Field label={tr('Raison', 'Reason')}>
        {(control) => (
          <>
            <input
              {...control}
              data-autofocus
              dir="auto"
              className="field"
              list="review-reasons"
              autoComplete="off"
              placeholder={tr("Pas d'évaluation empirique", 'No empirical evaluation')}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <datalist id="review-reasons">
              {reasons.map((known) => (
                <option key={known} value={known} />
              ))}
            </datalist>
          </>
        )}
      </Field>
    </Dialog>
  );
}
