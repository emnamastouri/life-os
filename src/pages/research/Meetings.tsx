import { Plus } from 'lucide-react';
import { openDialog } from '@/components/dialogs';
import { MeetingItem } from '@/components/items';
import { Button, Empty, Panel } from '@/components/ui';
import { useNow, useTable } from '@/data/hooks';
import { tr } from '@/lib/i18n';

export function Meetings() {
  const { today } = useNow();
  const meetings = useTable('meetings');
  if (meetings.length === 0) {
    return (
      <Panel className="pt-4">
        <Empty
          action={
            <Button icon={Plus} onClick={() => openDialog({ kind: 'meeting' })}>
              {tr('Ajouter une réunion', 'Add a meeting')}
            </Button>
          }
        >
          {tr(
            'Prépare ce que tu veux aborder avec tes encadrants, puis note ce qui a été décidé. Chaque action devient une tâche de recherche, avec sa date.',
            'Prepare what you want to discuss with your supervisors, then note what was decided. Each action becomes a research task, with its date.',
          )}
        </Empty>
      </Panel>
    );
  }
  const groups = [
    {
      title: tr('À venir', 'Coming up'),
      rows: meetings.filter((row) => row.date >= today).sort((a, b) => a.date.localeCompare(b.date)),
    },
    {
      title: tr('Passées', 'Past'),
      rows: meetings.filter((row) => row.date < today).sort((a, b) => b.date.localeCompare(a.date)),
    },
  ].filter((group) => group.rows.length > 0);
  return (
    <div className="grid gap-5">
      {groups.map((group) => (
        <Panel key={group.title} title={group.title}>
          <ul className="pb-1">
            {group.rows.map((meeting) => (
              <MeetingItem key={meeting.id} meeting={meeting} />
            ))}
          </ul>
        </Panel>
      ))}
    </div>
  );
}
