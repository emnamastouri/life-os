import { createContext, useSyncExternalStore } from 'react';
import type {
  BillRow,
  CycleRow,
  Day,
  EventRow,
  ExperimentRow,
  Fields,
  LessonRow,
  MediaRow,
  MeetingRow,
  MilestoneRow,
  PaperRow,
  PayPeriodRow,
  ResearchSessionRow,
  SavingsGoalRow,
  SectionRow,
  StudentRow,
  TaskRow,
  TransactionRow,
  VisionRow,
  WishRow,
} from '@/data/schema';
import { isCalm } from '@/lib/motion';

/** Any screen can open any window: `openDialog({ kind: 'task' })`. DialogHost.tsx draws them. */
export type DialogRequest =
  | { kind: 'capture'; text?: string }
  | { kind: 'event'; row?: EventRow; occurrence?: Day; draft?: Partial<Fields<'events'>>; onSaved?: () => void }
  | { kind: 'timetable' }
  | { kind: 'task'; row?: TaskRow; draft?: Partial<Fields<'tasks'>> }
  | { kind: 'milestone'; row?: MilestoneRow; draft?: Partial<Fields<'milestones'>> }
  | { kind: 'paper'; row?: PaperRow }
  | { kind: 'bibtex'; review?: boolean }
  | { kind: 'exclude'; row: PaperRow }
  | { kind: 'meeting'; row?: MeetingRow; draft?: Partial<Fields<'meetings'>> }
  | { kind: 'section'; row?: SectionRow; draft?: Partial<Fields<'sections'>> }
  | { kind: 'experiment'; row?: ExperimentRow; draft?: Partial<Fields<'experiments'>> }
  | { kind: 'session'; row?: ResearchSessionRow; draft?: Partial<Fields<'research_sessions'>>; onSaved?: () => void }
  | { kind: 'student'; row?: StudentRow; draft?: Partial<Fields<'students'>> }
  | { kind: 'lesson'; row?: LessonRow; draft?: Partial<Fields<'lessons'>>; id?: string }
  | { kind: 'period'; row?: PayPeriodRow; studentId?: string; onSaved?: (id: string) => void }
  /** `target`: the id of the period that is paid, or 'work' for what is outside any period. */
  | { kind: 'collect'; student?: StudentRow; target?: string }
  | { kind: 'transaction'; row?: TransactionRow; draft?: Partial<Fields<'transactions'>> }
  | { kind: 'bill'; row?: BillRow; draft?: Partial<Fields<'bills'>> }
  | { kind: 'pay'; row: BillRow }
  | { kind: 'goal'; row?: SavingsGoalRow; draft?: Partial<Fields<'savings_goals'>> }
  | { kind: 'save'; goal: SavingsGoalRow; direction: 'in' | 'out' }
  | { kind: 'spend'; goal: SavingsGoalRow }
  | { kind: 'wish'; row?: WishRow; draft?: Partial<Fields<'wishes'>> }
  | { kind: 'vision'; row?: VisionRow }
  | { kind: 'cycle'; row?: CycleRow; start?: Day }
  | { kind: 'health-day'; date: Day }
  | { kind: 'weight-goal' }
  | { kind: 'media'; row?: MediaRow; draft?: Partial<Fields<'media'>> };

export type OpenDialog = DialogRequest & { number: number; isClosing?: boolean };

/** True while a window goes away: what it shows no longer changes, and it accepts nothing more. */
export const ClosingContext = createContext(false);
const EXIT_MS = 190;

let open: OpenDialog[] = [];
let nextNumber = 1;
const listeners = new Set<() => void>();

function set(value: OpenDialog[]): void {
  open = value;
  for (const listener of listeners) listener();
}

export function openDialog(request: DialogRequest): void {
  set([...open, { ...request, number: nextNumber++ }]);
}

export function closeDialog(number: number): void {
  const remove = (): void => set(open.filter((dialog) => dialog.number !== number));
  if (isCalm()) return remove();
  if (!open.some((dialog) => dialog.number === number && !dialog.isClosing)) return;
  set(open.map((dialog) => (dialog.number === number ? { ...dialog, isClosing: true } : dialog)));
  setTimeout(remove, EXIT_MS);
}
export const isDialogOpen = (): boolean => open.some((dialog) => !dialog.isClosing);

export const useDialogs = (): OpenDialog[] =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => open,
  );
