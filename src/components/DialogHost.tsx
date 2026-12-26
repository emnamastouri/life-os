import { lessonAmount } from '@/data/actions';
import { useSettings, useTable } from '@/data/hooks';
import type { Fields, PaperNote, StudentRow } from '@/data/schema';
import { today } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { periodSize } from '@/lib/periods';
import { distinct } from '@/lib/text';
import {
  ACTIVITIES,
  BILL_REPEATS,
  MILESTONE_KINDS,
  MILESTONE_STATUSES,
  PAPER_NOTES,
  PAPER_STATUSES,
  REVIEW_STAGES,
  STUDENT_KINDS,
  WORK_KINDS,
  WISH_KINDS,
} from '@/lib/labels';
import { BibtexDialog } from './BibtexDialog';
import { CaptureDialog } from './CaptureDialog';
import { closeDialog, ClosingContext, useDialogs, type OpenDialog } from './dialogs';
import { EventDialog } from './EventDialog';
import { Field } from './fields';
import { previousLesson } from './lessons';
import { CollectDialog, PayDialog } from './PaymentDialogs';
import { ExcludeDialog, ExperimentForm, MeetingForm, SectionForm, SubmissionForm } from './ResearchForms';
import { RowForm } from './RowForm';
import { GoalForm, MoveDialog, SpendDialog } from './SavingsDialogs';
import { TaskDialog } from './TaskDialog';
import { TimetableDialog } from './TimetableDialog';
import { toast } from './toast';
import { WorkDaysDialog } from './WorkDaysDialog';

export function DialogHost() {
  return useDialogs().map((dialog) => (
    <ClosingContext key={dialog.number} value={!!dialog.isClosing}>
      <OneDialog dialog={dialog} />
    </ClosingContext>
  ));
}

type Of<K extends OpenDialog['kind']> = Extract<OpenDialog, { kind: K }>;
interface FormProps<K extends OpenDialog['kind']> {
  dialog: Of<K>;
  onClose: () => void;
}

function OneDialog({ dialog }: { dialog: OpenDialog }) {
  const onClose = (): void => closeDialog(dialog.number);
  switch (dialog.kind) {
    case 'capture':
      return <CaptureDialog text={dialog.text} onClose={onClose} />;
    case 'event':
      return <EventDialog {...dialog} onClose={onClose} />;
    case 'timetable':
      return <TimetableDialog onClose={onClose} />;
    case 'task':
      return <TaskDialog row={dialog.row} draft={dialog.draft} onClose={onClose} />;
    case 'bibtex':
      return <BibtexDialog review={dialog.review} onClose={onClose} />;
    case 'exclude':
      return <ExcludeDialog paper={dialog.row} onClose={onClose} />;
    case 'meeting':
      return <MeetingForm row={dialog.row} draft={dialog.draft} onClose={onClose} />;
    case 'section':
      return <SectionForm row={dialog.row} draft={dialog.draft} onClose={onClose} />;
    case 'experiment':
      return <ExperimentForm row={dialog.row} draft={dialog.draft} onClose={onClose} />;
    case 'pay':
      return <PayDialog bill={dialog.row} onClose={onClose} />;
    case 'collect':
      return <CollectDialog student={dialog.student} extras={dialog.extras} onClose={onClose} />;
    case 'workdays':
      return <WorkDaysDialog student={dialog.student} onClose={onClose} />;
    case 'milestone':
      return (dialog.row ?? dialog.draft)?.kind === 'submission' ? (
        <SubmissionForm row={dialog.row} draft={dialog.draft} onClose={onClose} />
      ) : (
        <MilestoneForm dialog={dialog} onClose={onClose} />
      );
    case 'paper':
      return <PaperForm dialog={dialog} onClose={onClose} />;
    case 'session':
      return <SessionForm dialog={dialog} onClose={onClose} />;
    case 'student':
      return <StudentForm dialog={dialog} onClose={onClose} />;
    case 'lesson':
      return <LessonForm dialog={dialog} onClose={onClose} />;
    case 'transaction':
      return <TransactionForm dialog={dialog} onClose={onClose} />;
    case 'bill':
      return <BillForm dialog={dialog} onClose={onClose} />;
    case 'goal':
      return <GoalForm row={dialog.row} draft={dialog.draft} onClose={onClose} />;
    case 'save':
      return <MoveDialog goal={dialog.goal} direction={dialog.direction} onClose={onClose} />;
    case 'spend':
      return <SpendDialog goal={dialog.goal} onClose={onClose} />;
    case 'wish':
      return <WishForm dialog={dialog} onClose={onClose} />;
    case 'media':
      return <MediaForm dialog={dialog} onClose={onClose} />;
  }
}

/** Submissions have their own form (ResearchForms.tsx). */
const { submission: _, ...OTHER_KINDS } = MILESTONE_KINDS;

function MilestoneForm({ dialog, onClose }: FormProps<'milestone'>) {
  return (
    <RowForm
      table="milestones"
      row={dialog.row}
      draft={dialog.draft}
      onClose={onClose}
      titles={{
        create: tr('Nouvelle étape', 'New milestone'),
        edit: tr("Modifier l'étape", 'Edit milestone'),
        removed: tr('Étape supprimée', 'Milestone deleted'),
      }}
      fields={[
        { key: 'title', label: tr('Titre', 'Title'), type: 'text', required: true },
        { key: 'kind', label: 'Type', type: 'select', options: OTHER_KINDS, half: true },
        { key: 'due_date', label: tr('Date limite', 'Deadline'), type: 'date', half: true },
        {
          key: 'venue',
          label: tr('Conférence ou organisme', 'Conference or organisation'),
          type: 'text',
          when: (v) => v.kind !== 'milestone' && v.kind !== 'deliverable',
        },
        { key: 'status', label: tr('Statut', 'Status'), type: 'choice', options: MILESTONE_STATUSES },
        {
          key: 'url',
          label: tr('Lien', 'Link'),
          type: 'text',
          hint: tr('Programme, dossier partagé, formulaire', 'Programme, shared folder, form'),
        },
        { key: 'notes', label: 'Notes', type: 'long' },
      ]}
      prepare={(values, before) => {
        const isOver = values.status === 'done' || values.status === 'dropped';
        return { ...values, done_at: isOver ? (before?.done_at ?? new Date().toISOString()) : null };
      }}
    />
  );
}

function PaperForm({ dialog, onClose }: FormProps<'paper'>) {
  return (
    <RowForm
      table="papers"
      row={dialog.row}
      wide
      onClose={onClose}
      titles={{
        create: tr('Nouvelle lecture', 'New reading'),
        edit: tr('Fiche de lecture', 'Reading notes'),
        removed: tr('Lecture supprimée', 'Reading deleted'),
      }}
      fields={[
        { key: 'title', label: tr('Titre', 'Title'), type: 'text', required: true },
        { key: 'authors', label: tr('Auteurs', 'Authors'), type: 'text' },
        { key: 'venue', label: tr('Revue ou conférence', 'Journal or conference'), type: 'text', half: true },
        { key: 'year', label: tr('Année', 'Year'), type: 'integer', half: true },
        { key: 'url', label: tr('Lien ou DOI', 'Link or DOI'), type: 'text', half: true },
        { key: 'bibkey', label: tr('Clé BibTeX', 'BibTeX key'), type: 'text', half: true },
        { key: 'status', label: tr('Statut', 'Status'), type: 'choice', options: PAPER_STATUSES },
        { key: 'priority', label: tr('Priorité', 'Priority'), type: 'priority' },
        { key: 'tags', label: 'Tags', type: 'tags' },
        {
          key: 'review',
          label: tr('Revue de littérature', 'Literature review'),
          type: 'select',
          options: { none: tr('Pas concernée', 'Not part of it'), ...REVIEW_STAGES },
          half: true,
        },
        {
          key: 'source',
          label: tr('Base de données', 'Database'),
          type: 'text',
          half: true,
          when: (v) => v.review !== 'none',
        },
        {
          key: 'review_reason',
          label: tr("Raison de l'exclusion", 'Reason for exclusion'),
          type: 'text',
          when: (v) => v.review === 'excluded_title' || v.review === 'excluded_full',
        },
      ]}
      prepare={(values, before) => ({
        ...values,
        url: /^10\.\d{4,}\//.test(values.url) ? `https://doi.org/${values.url}` : values.url,
        read_on: values.status === 'done' || values.status === 'to_summarize' ? (before?.read_on ?? today()) : null,
      })}
      extra={(values, set) => (
        <fieldset className="grid gap-4 border-t border-line pt-4">
          <legend className="sr-only">{tr('Résumé', 'Summary')}</legend>
          {(Object.keys(PAPER_NOTES) as (keyof PaperNote)[]).map((part) => (
            <Field key={part} label={PAPER_NOTES[part].label}>
              {(control) => (
                <textarea
                  {...control}
                  dir="auto"
                  rows={2}
                  className="field field-sizing-content min-h-16"
                  placeholder={PAPER_NOTES[part].hint}
                  value={values.note[part] ?? ''}
                  onChange={(event) => set({ note: { ...values.note, [part]: event.target.value } })}
                />
              )}
            </Field>
          ))}
        </fieldset>
      )}
    />
  );
}

function SessionForm({ dialog, onClose }: FormProps<'session'>) {
  return (
    <RowForm
      table="research_sessions"
      row={dialog.row}
      draft={dialog.draft}
      onClose={onClose}
      onSaved={dialog.onSaved}
      titles={{
        create: tr('Enregistrer du temps', 'Log time'),
        edit: tr('Modifier la session', 'Edit session'),
        removed: tr('Session supprimée', 'Session deleted'),
      }}
      fields={[
        { key: 'date', label: 'Date', type: 'date', required: true, half: true },
        {
          key: 'minutes',
          label: tr('Durée (minutes)', 'Duration (minutes)'),
          type: 'integer',
          required: true,
          half: true,
        },
        { key: 'activity', label: tr('Activité', 'Activity'), type: 'choice', options: ACTIVITIES },
        { key: 'note', label: tr('Ce qui a avancé', 'What moved forward'), type: 'long' },
      ]}
    />
  );
}

const hasRhythm = (student: Fields<'students'>): boolean => student.kind === 'institution' && !!student.pay_weeks;

function StudentForm({ dialog, onClose }: FormProps<'student'>) {
  return (
    <RowForm
      table="students"
      row={dialog.row}
      draft={dialog.draft}
      onClose={onClose}
      titles={{
        create: tr('Nouvel élève ou établissement', 'New student or institution'),
        edit: tr('Modifier la fiche', 'Edit details'),
        removed: tr('Fiche supprimée', 'Record deleted'),
      }}
      fields={[
        { key: 'kind', label: 'Type', type: 'choice', options: STUDENT_KINDS },
        {
          key: 'name',
          label: tr('Nom', 'Name'),
          type: 'text',
          required: true,
          hint: tr(
            'Un élève, un groupe, ou un établissement qui paie des vacations',
            'A student, a group, or an institution that pays you to teach',
          ),
        },
        { key: 'subject', label: tr('Matière', 'Subject'), type: 'text', half: true },
        { key: 'level', label: tr('Niveau', 'Level'), type: 'text', half: true },
        {
          key: 'rate',
          label: tr("Tarif habituel, s'il y en a un", 'Usual rate, if there is one'),
          type: 'amount',
          hint: tr(
            'Laisse vide si la somme change selon la durée, la matière ou le lieu.',
            'Leave empty if the amount depends on the length, the subject or the place.',
          ),
        },
        {
          key: 'rate_unit',
          label: tr('Calculé', 'Charged'),
          type: 'choice',
          options: { hour: tr("à l'heure", 'per hour'), session: tr('à la séance', 'per lesson') },
          when: (v) => v.rate !== null,
        },
        {
          key: 'pay_weeks',
          label: tr('Payé après combien de semaines travaillées ?', 'Paid after how many weeks worked?'),
          type: 'integer',
          hint: tr(
            "Laisse vide si l'argent arrive sans rythme fixe.",
            'Leave empty if the money comes without a fixed rhythm.',
          ),
          when: (v) => v.kind === 'institution',
        },
        {
          key: 'day_lessons',
          label: tr('Séances par jour', 'Lessons a day'),
          type: 'integer',
          required: true,
          when: hasRhythm,
        },
        {
          key: 'week_days',
          label: tr('Jours travaillés', 'Working days'),
          type: 'weekdays',
          hint: (v) => {
            const size = periodSize(v);
            if (!size) return undefined;
            return tr(
              `Un paiement toutes les ${size} séances. Un jour sans cours ne compte pas.`,
              `One payment every ${size} lessons. A day without lessons does not count.`,
            );
          },
          when: hasRhythm,
        },
        {
          key: 'contact',
          label: 'Contact',
          type: 'text',
          hint: tr('Téléphone, e-mail, parent', 'Phone, email, parent'),
        },
        {
          key: 'notes',
          label: 'Notes',
          type: 'long',
          hint: tr('Objectifs, difficultés, programme', 'Goals, difficulties, syllabus'),
        },
        { key: 'active', label: tr('Actif cette année', 'Active this year'), type: 'switch' },
      ]}
      derive={(values, changed) =>
        changed === 'pay_weeks' && values.pay_weeks && values.week_days.length === 0
          ? { week_days: [1, 2, 3, 4, 5] }
          : {}
      }
      prepare={(values) => ({
        ...values,
        pay_weeks: hasRhythm(values) && values.week_days.length > 0 ? Math.min(52, values.pay_weeks!) : null,
        day_lessons: Math.min(12, Math.max(1, values.day_lessons ?? 1)),
      })}
    />
  );
}

const byName = (students: StudentRow[]): Record<string, string> =>
  Object.fromEntries([...students].sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name }) => [id, name]));

function LessonForm({ dialog, onClose }: FormProps<'lesson'>) {
  const students = useTable('students');
  const lessons = useTable('lessons');
  const choices = students.filter((student) => student.active || student.id === dialog.row?.student_id);
  const rateOf = (id: string): StudentRow | undefined => students.find((student) => student.id === id);
  // The subject and the place are often the same as last time.
  const usual = (id: string): { subject: string; place: string } => {
    const last = previousLesson(lessons, id, '9999');
    return { subject: last?.subject || rateOf(id)?.subject || '', place: last?.place ?? '' };
  };
  const chosen = dialog.draft?.student_id ?? (choices.length === 1 ? choices[0]!.id : '');
  const draft = { ...usual(chosen), ...dialog.draft, student_id: chosen };
  if (!draft.place) draft.place = usual(chosen).place;
  return (
    <RowForm
      table="lessons"
      row={dialog.row}
      newId={dialog.id}
      draft={{
        ...draft,
        amount:
          (draft.kind ?? 'lesson') === 'lesson' ? lessonAmount(rateOf(draft.student_id), draft.minutes ?? 60) : null,
      }}
      onClose={onClose}
      titles={{
        create: tr('Séance ou travail fait', 'Lesson or work done'),
        edit: tr('Modifier', 'Edit'),
        removed: tr('Travail supprimé', 'Work deleted'),
      }}
      fields={[
        {
          key: 'student_id',
          label: tr('Élève ou établissement', 'Student or institution'),
          type: 'select',
          options: byName(choices),
          required: true,
        },
        { key: 'kind', label: 'Type', type: 'choice', options: WORK_KINDS },
        { key: 'date', label: 'Date', type: 'date', required: true, half: true },
        {
          key: 'minutes',
          label: tr('Durée (minutes)', 'Duration (minutes)'),
          type: 'integer',
          required: true,
          half: true,
        },
        {
          key: 'subject',
          label: tr('Matière', 'Subject'),
          type: 'text',
          half: true,
          suggestions: distinct([...lessons, ...students].map((row) => row.subject)),
        },
        {
          key: 'place',
          label: tr('Lieu', 'Place'),
          type: 'text',
          half: true,
          suggestions: distinct([
            tr("Chez l'élève", "At the student's home"),
            tr('Chez moi', 'At my place'),
            tr('En ligne', 'Online'),
            ...lessons.map((lesson) => lesson.place),
          ]),
        },
        {
          key: 'amount',
          label: tr('Montant, si tu le connais déjà', 'Amount, if you already know it'),
          type: 'amount',
          showZero: true,
          hint: tr(
            'Sinon laisse vide : tu noteras la somme en la recevant. 0 = offert.',
            'Otherwise leave empty: you will note the amount when you receive it. 0 = free.',
          ),
        },
        {
          key: 'topic',
          label: tr('Vu pendant la séance', 'Covered in the lesson'),
          type: 'long',
          when: (v) => v.kind === 'lesson',
        },
        {
          key: 'next_step',
          label: tr('À préparer pour la prochaine fois', 'To prepare for next time'),
          type: 'long',
          when: (v) => v.kind === 'lesson',
        },
        {
          key: 'topic',
          label: tr('Précisions', 'Details'),
          type: 'long',
          placeholder: tr('Groupe, module, tâche demandée', 'Group, course, what was asked'),
          when: (v) => v.kind !== 'lesson',
        },
      ]}
      derive={(values, changed) => {
        // The usual rate is the one of the lessons: an exam or online work is often paid differently.
        const rate = values.kind === 'lesson' ? lessonAmount(rateOf(values.student_id), values.minutes ?? 0) : null;
        if (changed === 'kind') return rateOf(values.student_id)?.rate ? { amount: rate } : {};
        if (changed === 'student_id') return { ...usual(values.student_id), amount: rate };
        // Without a rate, an amount typed by hand stays as it is.
        return changed === 'minutes' && rate !== null ? { amount: rate } : {};
      }}
      onSaved={({ kind }, isNew) =>
        isNew &&
        toast(kind === 'lesson' ? tr('Séance enregistrée', 'Lesson saved') : tr('Travail enregistré', 'Work saved'))
      }
    />
  );
}

function TransactionForm({ dialog, onClose }: FormProps<'transaction'>) {
  const { income_categories, expense_categories } = useSettings();
  return (
    <RowForm
      table="transactions"
      row={dialog.row}
      draft={dialog.draft}
      onClose={onClose}
      titles={{
        create: tr('Nouvelle opération', 'New transaction'),
        edit: tr("Modifier l'opération", 'Edit transaction'),
        removed: tr('Opération supprimée', 'Transaction deleted'),
      }}
      fields={[
        { key: 'amount', label: tr('Montant', 'Amount'), type: 'amount', required: true, positive: true, half: true },
        { key: 'date', label: 'Date', type: 'date', required: true, half: true },
        {
          key: 'kind',
          label: 'Type',
          type: 'choice',
          options: { expense: tr('Dépense', 'Expense'), income: tr('Revenu', 'Income') },
        },
        { key: 'label', label: 'Description', type: 'text' },
        {
          key: 'category',
          label: tr('Catégorie', 'Category'),
          type: 'choice',
          options: expense_categories,
          when: (v) => v.kind === 'expense',
        },
        {
          key: 'category',
          label: tr('Catégorie', 'Category'),
          type: 'choice',
          options: income_categories,
          when: (v) => v.kind === 'income',
        },
      ]}
      derive={(_, changed) => (changed === 'kind' ? { category: 'other' } : {})}
    />
  );
}

function BillForm({ dialog, onClose }: FormProps<'bill'>) {
  const { expense_categories } = useSettings();
  return (
    <RowForm
      table="bills"
      row={dialog.row}
      draft={dialog.draft}
      onClose={onClose}
      titles={{
        create: tr('Nouvelle facture', 'New bill'),
        edit: tr('Modifier la facture', 'Edit bill'),
        removed: tr('Facture supprimée', 'Bill deleted'),
      }}
      fields={[
        {
          key: 'title',
          label: tr('Nom', 'Name'),
          type: 'text',
          required: true,
          hint: tr('Loyer, électricité, internet, abonnement…', 'Rent, electricity, internet, subscription…'),
        },
        { key: 'amount', label: tr('Montant', 'Amount'), type: 'amount', required: true, positive: true, half: true },
        { key: 'due_date', label: tr('Échéance', 'Due date'), type: 'date', required: true, half: true },
        { key: 'repeat', label: tr('Se répète', 'Repeats'), type: 'choice', options: BILL_REPEATS },
        {
          key: 'category',
          label: tr('Catégorie de dépense', 'Expense category'),
          type: 'select',
          options: expense_categories,
        },
        {
          key: 'notes',
          label: 'Notes',
          type: 'long',
          hint: tr('Référence client, moyen de paiement', 'Customer number, payment method'),
        },
      ]}
      prepare={(values, before) => ({
        ...values,
        anchor_day:
          before && before.due_date === values.due_date ? before.anchor_day : Number(values.due_date.slice(8)),
      })}
    />
  );
}

function WishForm({ dialog, onClose }: FormProps<'wish'>) {
  return (
    <RowForm
      table="wishes"
      row={dialog.row}
      draft={dialog.draft}
      onClose={onClose}
      titles={{
        create: tr('Nouvelle envie', 'New wish'),
        edit: tr("Modifier l'envie", 'Edit wish'),
        removed: tr('Envie supprimée', 'Wish deleted'),
      }}
      fields={[
        { key: 'kind', label: 'Type', type: 'choice', options: WISH_KINDS },
        { key: 'title', label: tr('Titre', 'Title'), type: 'text', required: true },
        {
          key: 'price',
          label: tr('Prix estimé', 'Estimated price'),
          type: 'amount',
          half: true,
          when: (v) => v.kind !== 'goal',
        },
        { key: 'target_date', label: tr('Date visée', 'Target date'), type: 'date', half: true },
        { key: 'priority', label: tr('Priorité', 'Priority'), type: 'priority' },
        { key: 'url', label: tr('Lien', 'Link'), type: 'text' },
        { key: 'notes', label: 'Notes', type: 'long' },
      ]}
    />
  );
}

function MediaForm({ dialog, onClose }: FormProps<'media'>) {
  return (
    <RowForm
      table="media"
      row={dialog.row}
      draft={dialog.draft}
      onClose={onClose}
      titles={{
        create: tr('Nouveau titre', 'New title'),
        edit: tr('Modifier le titre', 'Edit title'),
        removed: tr('Titre supprimé', 'Title deleted'),
      }}
      fields={[
        {
          key: 'kind',
          label: 'Type',
          type: 'choice',
          options: { movie: tr('Film', 'Movie'), series: tr('Série', 'Show') },
        },
        { key: 'title', label: tr('Titre', 'Title'), type: 'text', required: true },
        {
          key: 'status',
          label: tr('Statut', 'Status'),
          type: 'choice',
          options: {
            to_watch: tr('À regarder', 'To watch'),
            watching: tr('En cours', 'In progress'),
            watched: tr('Vu', 'Watched'),
          },
        },
        {
          key: 'season',
          label: tr('Saison', 'Season'),
          type: 'integer',
          half: true,
          when: (v) => v.kind === 'series' && v.status === 'watching',
        },
        {
          key: 'episode',
          label: tr('Dernier épisode vu', 'Last episode watched'),
          type: 'integer',
          half: true,
          when: (v) => v.kind === 'series' && v.status === 'watching',
        },
        {
          key: 'watched_on',
          label: tr('Vu le', 'Watched on'),
          type: 'date',
          half: true,
          when: (v) => v.status === 'watched',
        },
        { key: 'rating', label: tr('Ma note', 'My rating'), type: 'stars', when: (v) => v.status === 'watched' },
        { key: 'platform', label: tr('Où le regarder', 'Where to watch it'), type: 'text', half: true },
        { key: 'genre', label: 'Genre', type: 'text', half: true },
        { key: 'comment', label: tr('Commentaire', 'Comment'), type: 'long' },
      ]}
      derive={(values, changed) =>
        changed === 'status' ? { watched_on: values.status === 'watched' ? (values.watched_on ?? today()) : null } : {}
      }
      prepare={(values) => ({ ...values, rating: values.status === 'watched' ? values.rating : null })}
    />
  );
}
