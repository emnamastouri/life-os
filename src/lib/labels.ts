import type {
  BillRepeat,
  ExperimentStatus,
  LessonRow,
  MilestoneKind,
  MilestoneRow,
  MilestoneStatus,
  PaperNote,
  PaperStatus,
  Priority,
  Repeat,
  ResearchActivity,
  ReviewStage,
  SectionStatus,
  StudentRow,
  Symptom,
  WishRow,
  WorkKind,
} from '@/data/schema';
import { tr } from './i18n';
import { count } from './text';

/** The French wording of every stored code, in the order shown to the person. */

export const PRIORITIES: Record<Priority, string> = {
  1: tr('Haute', 'High'),
  2: tr('Moyenne', 'Medium'),
  3: tr('Basse', 'Low'),
  0: tr('Aucune', 'None'),
};

export const REPEATS: Record<Repeat, string> = {
  none: tr('Jamais', 'Never'),
  daily: tr('Tous les jours', 'Every day'),
  weekly: tr('Toutes les semaines', 'Every week'),
  biweekly: tr('Toutes les 2 semaines', 'Every 2 weeks'),
  monthly: tr('Tous les mois', 'Every month'),
  yearly: tr('Tous les ans', 'Every year'),
};

export const BILL_REPEATS: Record<BillRepeat, string> = {
  none: tr('Une seule fois', 'Only once'),
  monthly: tr('Tous les mois', 'Every month'),
  quarterly: tr('Tous les 3 mois', 'Every 3 months'),
  yearly: tr('Tous les ans', 'Every year'),
};

export const MILESTONE_KINDS: Record<MilestoneKind, string> = {
  milestone: tr('Jalon de thèse', 'Thesis milestone'),
  deliverable: tr('Livrable', 'Deliverable'),
  submission: tr("Soumission d'article", 'Paper submission'),
  talk: tr('Conférence ou séminaire', 'Conference or seminar'),
  training: tr('Formation doctorale', 'Doctoral training'),
  admin: tr('Démarche administrative', 'Paperwork'),
};

/** A submission has its own steps; every other milestone is simply done or not. */
export const MILESTONE_STATUSES = {
  todo: tr('À faire', 'To do'),
  doing: tr('En cours', 'In progress'),
  done: tr('Terminé', 'Done'),
  dropped: tr('Abandonné', 'Dropped'),
} satisfies Partial<Record<MilestoneStatus, string>>;

export const SUBMISSION_STATUSES = {
  todo: tr('À préparer', 'To prepare'),
  doing: tr('En rédaction', 'Writing'),
  submitted: tr('Soumis, en attente', 'Submitted, waiting'),
  revision: tr('Révision demandée', 'Revision requested'),
  accepted: tr('Accepté', 'Accepted'),
  rejected: tr('Refusé', 'Rejected'),
  dropped: tr('Retiré', 'Withdrawn'),
} satisfies Partial<Record<MilestoneStatus, string>>;

export function milestoneStatus({ kind, status }: MilestoneRow): string {
  const own: Partial<Record<MilestoneStatus, string>> =
    kind === 'submission' ? SUBMISSION_STATUSES : MILESTONE_STATUSES;
  return own[status] ?? { ...SUBMISSION_STATUSES, ...MILESTONE_STATUSES }[status];
}

/** There is still work to do before the date. Once submitted, there is nothing left to be late for. */
export const isOpenMilestone = ({ status }: MilestoneRow): boolean =>
  status === 'todo' || status === 'doing' || status === 'revision';

export const isOverMilestone = ({ status }: MilestoneRow): boolean =>
  status === 'done' || status === 'accepted' || status === 'rejected' || status === 'dropped';

export const REVIEW_STAGES: Record<Exclude<ReviewStage, 'none'>, string> = {
  to_screen: tr('À trier', 'To screen'),
  to_assess: tr('À lire en entier', 'To read in full'),
  included: tr('Incluses', 'Included'),
  excluded_title: tr('Exclues au tri', 'Excluded at screening'),
  excluded_full: tr('Exclues après lecture', 'Excluded after reading'),
  duplicate: tr('Doublons', 'Duplicates'),
};

export const SECTION_STATUSES: Record<SectionStatus, string> = {
  todo: tr('À écrire', 'To write'),
  draft: tr('Brouillon', 'Draft'),
  review: tr('En relecture', 'Under review'),
  done: tr('Terminée', 'Done'),
};

export const EXPERIMENT_STATUSES: Record<ExperimentStatus, string> = {
  planned: tr('Prévue', 'Planned'),
  running: tr('En cours', 'In progress'),
  done: tr('Terminée', 'Done'),
  dropped: tr('Abandonnée', 'Dropped'),
};

export const PAPER_STATUSES: Record<PaperStatus, string> = {
  to_read: tr('À lire', 'To read'),
  reading: tr('En lecture', 'Reading now'),
  to_summarize: tr('À résumer', 'To summarise'),
  done: tr('Résumé', 'Summarised'),
};

export const PAPER_NOTES: Record<keyof PaperNote, { label: string; hint: string }> = {
  question: {
    label: 'Question',
    hint: tr('Quel problème les auteurs traitent-ils ?', 'What problem do the authors address?'),
  },
  method: { label: tr('Méthode', 'Method'), hint: tr('Données, modèle, protocole', 'Data, model, protocol') },
  results: {
    label: tr('Résultats', 'Results'),
    hint: tr('Les chiffres ou les conclusions à retenir', 'The numbers or conclusions to remember'),
  },
  limits: { label: tr('Limites', 'Limits'), hint: tr('Ce qui manque ou se discute', 'What is missing or debatable') },
  use: {
    label: tr('Utile pour ma thèse', 'Useful for my thesis'),
    hint: tr('Où et comment je compte le citer', 'Where and how I plan to cite it'),
  },
};

export const ACTIVITIES: Record<ResearchActivity, string> = {
  reading: tr('Lecture', 'Reading'),
  writing: tr('Rédaction', 'Writing'),
  experiment: tr('Expériences et code', 'Experiments and code'),
  analysis: tr('Analyse des résultats', 'Analysis of results'),
  meeting: tr('Réunion avec les encadrants', 'Meeting with supervisors'),
  other: tr('Autre', 'Other'),
};

export const STUDENT_KINDS: Record<StudentRow['kind'], string> = {
  private: tr('Cours privé', 'Private lesson'),
  online: tr('Cours en ligne', 'Online lesson'),
  institution: tr('Établissement', 'Institution'),
};

export const WORK_KINDS: Record<WorkKind, string> = {
  lesson: tr('Séance', 'Lesson'),
  exam: tr("Surveillance d'examen", 'Exam supervision'),
  online: tr('Travail en ligne', 'Online work'),
};

/** "12 séances, 1 surveillance", "12 lessons, 1 exam" */
export function workCount(rows: { kind: WorkKind }[]): string {
  const of = (kind: WorkKind): number => rows.filter((row) => row.kind === kind).length;
  const parts = [
    of('exam') > 0 && count(of('exam'), tr('surveillance', 'exam')),
    of('online') > 0 &&
      count(of('online'), tr('travail en ligne', 'online job'), tr('travaux en ligne', 'online jobs')),
  ].filter(Boolean);
  const lessons = count(of('lesson'), tr('séance', 'lesson'));
  return (of('lesson') > 0 || parts.length === 0 ? [lessons, ...parts] : parts).join(', ');
}

export const WISH_KINDS: Record<WishRow['kind'], string> = {
  buy: tr('Acheter', 'Buy'),
  do: tr('Faire', 'Do'),
  goal: tr('Objectif', 'Goal'),
};

/** Zero means a free lesson. An unknown amount is still a lesson to be paid. */
export const isUnpaid = (lesson: LessonRow): boolean => lesson.paid_on === null && lesson.amount !== 0;

export const SYMPTOM_NAMES: Record<Symptom, string> = {
  cramps: tr('Douleurs au ventre', 'Cramps'),
  tired: tr('Fatigue', 'Tiredness'),
  headache: tr('Maux de tête', 'Headache'),
  back: tr('Mal de dos', 'Back pain'),
  bloating: tr('Ballonnements', 'Bloating'),
  breasts: tr('Seins sensibles', 'Tender breasts'),
  skin: tr('Boutons', 'Skin breakouts'),
  mood: tr("Changements d'humeur", 'Mood swings'),
  cravings: tr('Fringales', 'Cravings'),
  sleep: tr('Mauvais sommeil', 'Poor sleep'),
};

export const FLOW_NAMES = [
  tr('Non noté', 'Not noted'),
  tr('Léger', 'Light'),
  tr('Moyen', 'Medium'),
  tr('Abondant', 'Heavy'),
] as const;

export const PASTE_WARNING = tr(
  "Ce texte vient sans doute d'un PDF, qui mélange souvent l'arabe : relis l'ordre des mots.",
  'This text probably comes from a PDF, which often mixes up Arabic: check the order of the words.',
);
