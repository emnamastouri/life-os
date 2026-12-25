import { Plus } from 'lucide-react';
import { openDialog } from '@/components/dialogs';
import { MilestoneItem } from '@/components/items';
import { Button, Empty, Panel } from '@/components/ui';
import { useTable } from '@/data/hooks';
import type { MilestoneRow } from '@/data/schema';
import { tr } from '@/lib/i18n';
import { isOpenMilestone, isOverMilestone } from '@/lib/labels';

/** Everything that has a date in the thesis, except the submissions, which have their own page. */
export function Milestones() {
  const milestones = useTable('milestones').filter((item) => item.kind !== 'submission');
  const byDate = (a: MilestoneRow, b: MilestoneRow): number =>
    (a.due_date ?? '9').localeCompare(b.due_date ?? '9') || a.title.localeCompare(b.title);
  const groups = [
    { title: tr('À venir', 'Coming up'), rows: milestones.filter(isOpenMilestone).sort(byDate) },
    {
      title: tr('Soumis, en attente de réponse', 'Submitted, waiting for an answer'),
      rows: milestones.filter((item) => item.status === 'submitted').sort(byDate),
    },
    {
      title: tr('Terminé', 'Done'),
      rows: milestones.filter(isOverMilestone).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? '')),
    },
  ].filter((group) => group.rows.length > 0);

  if (groups.length === 0) {
    return (
      <Panel className="pt-4">
        <Empty
          action={
            <Button icon={Plus} onClick={() => openDialog({ kind: 'milestone' })}>
              {tr('Ajouter une étape', 'Add a milestone')}
            </Button>
          }
        >
          {tr(
            'Note ici les dates qui comptent pour ta thèse : comité de suivi, réinscription, livrables, conférences, crédits de formation doctorale. Elles apparaîtront aussi dans le planning.',
            'Note the dates that matter for your thesis: monitoring committee, enrolment, deliverables, conferences, doctoral training credits. They will also appear in the planner.',
          )}
        </Empty>
      </Panel>
    );
  }
  return (
    <div className="grid gap-5">
      {groups.map((group) => (
        <Panel key={group.title} title={group.title}>
          <ul className="pb-1">
            {group.rows.map((milestone) => (
              <MilestoneItem key={milestone.id} milestone={milestone} />
            ))}
          </ul>
        </Panel>
      ))}
    </div>
  );
}
