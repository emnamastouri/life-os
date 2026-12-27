import { Flag, ListChecks, ReceiptText, Repeat2, Users } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { meetingTaskId, toggleTask } from '@/data/actions';
import { useNow, useSettings, useTable } from '@/data/hooks';
import type { BillRow, MeetingRow, MilestoneRow, TaskRow } from '@/data/schema';
import { own } from '@/lib/arabic';
import { capitalize, daysBetween, fullDay, relativeDay, shortDay } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { BILL_REPEATS, isOpenMilestone, isOverMilestone, MILESTONE_KINDS, milestoneStatus } from '@/lib/labels';
import { isCalm, petals } from '@/lib/motion';
import { count, money } from '@/lib/text';
import { openDialog } from './dialogs';
import { toast } from './toast';
import {
  Badge,
  Button,
  CheckCircle,
  cx,
  DomainTag,
  DueBadge,
  IconTile,
  LEAVE_MS,
  PriorityMark,
  Row,
  useDomains,
} from './ui';

/** Lines used on several pages. */

export function TaskItem({ task, action }: { task: TaskRow; action?: ReactNode }) {
  const { today } = useNow();
  const domain = useDomains()(task.domain);
  const isDone = task.status === 'done';
  const isLate = !isDone && task.due_date !== null && task.due_date < today;
  const steps = task.subtasks.length;

  // The tick is drawn and the line folds, then the task is saved as done. Leaving the page saves it at once.
  const [isLeaving, setIsLeaving] = useState(false);
  const tick = useRef<HTMLButtonElement>(null);
  const waiting = useRef<{ id: number; save: () => void } | null>(null);
  useEffect(() => () => waiting.current?.save(), []);

  const toggle = (): void => {
    if (waiting.current) {
      clearTimeout(waiting.current.id);
      waiting.current = null;
      setIsLeaving(false);
      return;
    }
    const save = (): void => {
      if (waiting.current) clearTimeout(waiting.current.id);
      waiting.current = null;
      const undo = toggleTask(task);
      if (!isDone) toast(tr('Tâche terminée', 'Task done'), undo);
      setIsLeaving(false);
    };
    if (isDone || isCalm()) return save();
    setIsLeaving(true);
    petals(tick.current, 9);
    waiting.current = { id: window.setTimeout(save, LEAVE_MS), save };
  };

  return (
    <Row
      done={isDone}
      leaving={isLeaving}
      lead={
        <CheckCircle
          ref={tick}
          checked={isDone || isLeaving}
          color={task.domain ? domain.css : undefined}
          label={
            isDone
              ? tr(`Remettre à faire : ${task.title}`, `Mark as to do: ${task.title}`)
              : tr(`Terminer : ${task.title}`, `Complete: ${task.title}`)
          }
          onChange={toggle}
        />
      }
      title={task.title}
      onOpen={() => openDialog({ kind: 'task', row: task })}
      meta={
        (task.due_date || task.domain || steps > 0 || task.tags.length > 0) && (
          <>
            {task.due_date && (
              <span className={cx(isLate && 'font-medium text-bad')}>
                {isLate
                  ? tr(`En retard, ${relativeDay(task.due_date, today)}`, `Late, ${relativeDay(task.due_date, today)}`)
                  : capitalize(relativeDay(task.due_date, today))}
              </span>
            )}
            <DomainTag id={task.domain} />
            {steps > 0 && (
              <span className="inline-flex items-center gap-1">
                <ListChecks aria-hidden size={14} />
                {task.subtasks.filter((step) => step.done).length}
                {tr(' sur ', ' of ')}
                {steps}
              </span>
            )}
            {task.tags.map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </>
        )
      }
      end={
        !isDone &&
        (task.priority > 0 || action) && (
          <>
            <PriorityMark value={task.priority} />
            {action}
          </>
        )
      }
    />
  );
}

export function BillItem({ bill }: { bill: BillRow }) {
  const { today } = useNow();
  const { currency } = useSettings();
  return (
    <Row
      lead={<IconTile icon={ReceiptText} color="orange" />}
      title={bill.title}
      onOpen={() => openDialog({ kind: 'bill', row: bill })}
      meta={
        <>
          <span className="font-medium text-ink">{money(bill.amount, currency)}</span>
          <span>{shortDay(bill.due_date)}</span>
          {bill.repeat !== 'none' && (
            <span className="inline-flex items-center gap-1">
              <Repeat2 aria-hidden size={14} />
              {BILL_REPEATS[bill.repeat]}
            </span>
          )}
        </>
      }
      end={
        <>
          <DueBadge day={bill.due_date} today={today} />
          <Button small onClick={() => openDialog({ kind: 'pay', row: bill })}>
            {tr('Payer', 'Pay')}
          </Button>
        </>
      }
    />
  );
}

export function MeetingItem({ meeting }: { meeting: MeetingRow }) {
  const { today } = useNow();
  const tasks = useTable('tasks');
  const actions = meeting.actions
    .map((action) => tasks.find((task) => task.id === meetingTaskId(meeting.id, action.id)))
    .filter((task) => task !== undefined);
  const done = actions.filter((task) => task.status === 'done').length;
  const isAhead = meeting.date >= today;
  return (
    <Row
      lead={<IconTile icon={Users} color="aqua" />}
      title={
        meeting.people
          ? tr(`Réunion avec ${own(meeting.people)}`, `Meeting with ${own(meeting.people)}`)
          : tr("Réunion d'encadrement", 'Supervision meeting')
      }
      onOpen={() => openDialog({ kind: 'meeting', row: meeting })}
      meta={
        <>
          <span>{fullDay(meeting.date)}</span>
          {(isAhead ? meeting.agenda : meeting.decisions) && (
            <span dir="auto" className="line-clamp-2 w-full">
              {isAhead
                ? tr(`À aborder : ${own(meeting.agenda)}`, `To discuss: ${own(meeting.agenda)}`)
                : meeting.decisions}
            </span>
          )}
        </>
      }
      end={
        isAhead ? (
          <DueBadge day={meeting.date} today={today} />
        ) : (
          actions.length > 0 && (
            <Badge tone={done === actions.length ? 'good' : 'neutral'}>
              {done}
              {tr(' sur ', ' of ')}
              {count(actions.length, 'action')}
            </Badge>
          )
        )
      }
    />
  );
}

export function MilestoneItem({ milestone }: { milestone: MilestoneRow }) {
  const { today } = useNow();
  const { status } = milestone;
  return (
    <Row
      done={isOverMilestone(milestone)}
      lead={<IconTile icon={Flag} color="violet" />}
      title={milestone.title}
      onOpen={() => openDialog({ kind: 'milestone', row: milestone })}
      meta={
        <>
          <span>{MILESTONE_KINDS[milestone.kind]}</span>
          {milestone.venue && <span>{milestone.venue}</span>}
          {milestone.due_date && <span>{shortDay(milestone.due_date)}</span>}
        </>
      }
      end={
        <>
          {status !== 'todo' && (
            <Badge
              tone={status === 'done' || status === 'accepted' ? 'good' : status === 'submitted' ? 'accent' : 'neutral'}
            >
              {milestoneStatus(milestone)}
            </Badge>
          )}
          {isOpenMilestone(milestone) && milestone.due_date && daysBetween(today, milestone.due_date) <= 60 && (
            <DueBadge day={milestone.due_date} today={today} />
          )}
        </>
      }
    />
  );
}
