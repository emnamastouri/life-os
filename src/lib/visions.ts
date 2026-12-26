import type { Day, LessonRow, ResearchSessionRow, TaskRow, VisionLook, VisionRow } from '@/data/schema';
import { duration, startOfWeek, toDay } from './dates';
import { tr } from './i18n';
import { count } from './text';

/** Beyond this, the free database and the archive would have to carry too much. */
export const MAX_IMAGES = 60;

export const LOOK_NAMES: Record<VisionLook, string> = {
  rose: tr('Rose', 'Pink'),
  plum: tr('Prune', 'Plum'),
  coral: tr('Corail', 'Coral'),
  olive: tr('Olive', 'Olive'),
  sea: tr('Mer', 'Sea'),
  night: tr('Nuit', 'Night'),
};

/** The ones put forward, then the latest. */
export const sortVisions = (visions: VisionRow[]): VisionRow[] =>
  [...visions].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.created_at.localeCompare(a.created_at));

/** Said under a vision that has no reason of its own. */
export const ENCOURAGEMENTS = [
  tr("Un petit pas aujourd'hui suffit.", 'One small step today is enough.'),
  tr('Va à ton rythme, mais continue.', 'Go at your own pace, but keep going.'),
  tr("Chaque heure de travail t'en rapproche.", 'Every hour of work brings you closer.'),
  tr('Tu as déjà réussi des choses difficiles.', 'You have done hard things before.'),
  tr('Imagine le jour où ce sera fait.', 'Picture the day it is done.'),
  tr('Commence par dix minutes.', 'Start with ten minutes.'),
  tr('Ce que tu veux mérite ton temps.', 'What you want is worth your time.'),
  tr('Tu en es capable. Commence.', 'You can do this. Begin.'),
];

export type Scene = { kind: 'wall' } | { kind: 'one'; vision: VisionRow };

/** From this many, the whole board makes a picture of its own. */
const WALL = 3;

/** What the screensaver shows: the whole board, then each vision. The order changes, so that none stays unseen. */
export function buildScenes(visions: VisionRow[], random: () => number = Math.random): Scene[] {
  const mixed = [...visions];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j]!, mixed[i]!];
  }
  const ones = mixed.map((vision): Scene => ({ kind: 'one', vision }));
  return visions.length >= WALL ? [{ kind: 'wall' }, ...ones] : ones;
}

/** What was really done since Monday. Nothing is said about an empty week. */
export function weekFacts(
  today: Day,
  { tasks, sessions, lessons }: { tasks: TaskRow[]; sessions: ResearchSessionRow[]; lessons: LessonRow[] },
): string {
  const monday = startOfWeek(today);
  const isThisWeek = (day: Day): boolean => day >= monday && day <= today;
  const done = tasks.filter((task) => task.done_at && isThisWeek(toDay(new Date(task.done_at)))).length;
  const minutes = sessions.filter(({ date }) => isThisWeek(date)).reduce((sum, session) => sum + session.minutes, 0);
  const taught = lessons.filter(({ date }) => isThisWeek(date)).length;
  const facts = [
    done > 0 && count(done, tr('tâche terminée', 'task done'), tr('tâches terminées', 'tasks done')),
    minutes > 0 && tr(`${duration(minutes)} de recherche`, `${duration(minutes)} of research`),
    taught > 0 && count(taught, tr('séance donnée', 'lesson given'), tr('séances données', 'lessons given')),
  ].filter(Boolean);
  return facts.length > 0 ? tr(`Cette semaine : ${facts.join(', ')}.`, `This week: ${facts.join(', ')}.`) : '';
}
