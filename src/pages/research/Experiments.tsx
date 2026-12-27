import { FlaskConical, Plus } from 'lucide-react';
import { useState } from 'react';
import { openDialog } from '@/components/dialogs';
import { Badge, Button, Empty, Panel, Row, Tabs } from '@/components/ui';
import { useTable } from '@/data/hooks';
import type { ExperimentRow, ExperimentStatus } from '@/data/schema';
import { fullDay } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { EXPERIMENT_STATUSES } from '@/lib/labels';
import { matches } from '@/lib/text';

const TONES = { planned: 'neutral', running: 'accent', done: 'good', dropped: 'neutral' } as const;

export function Experiments() {
  const experiments = useTable('experiments');
  const [status, setStatus] = useState<ExperimentStatus | 'all'>('all');
  const [query, setQuery] = useState('');
  if (experiments.length === 0) {
    return (
      <Panel className="pt-4">
        <Empty
          action={
            <Button icon={Plus} onClick={() => openDialog({ kind: 'experiment' })}>
              {tr('Noter une expérience', 'Note an experiment')}
            </Button>
          }
        >
          {tr(
            "Une fiche par expérience : ce que tu voulais vérifier, les paramètres, le résultat et ce que tu en conclus. Dans six mois, tu sauras exactement ce qui a été essayé, y compris ce qui n'a pas marché.",
            'One entry per experiment: what you wanted to check, the parameters, the result and your conclusion. In six months you will know exactly what was tried, including what did not work.',
          )}
        </Empty>
      </Panel>
    );
  }
  const text = (row: ExperimentRow): string[] => [
    row.title,
    row.hypothesis,
    row.setup,
    row.result,
    row.conclusion,
    ...row.tags.map((tag) => `#${tag}`),
  ];
  const shown = experiments
    .filter((row) => status === 'all' || row.status === status)
    .filter((row) => !query.trim() || matches(query, ...text(row)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tabs
          label={tr('Statut', 'Status')}
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: tr('Toutes', 'All'), count: experiments.length },
            ...(Object.keys(EXPERIMENT_STATUSES) as ExperimentStatus[]).map((value) => ({
              value,
              label: EXPERIMENT_STATUSES[value],
              count: experiments.filter((row) => row.status === value).length,
            })),
          ]}
        />
        <input
          type="search"
          aria-label={tr('Chercher une expérience', 'Search an experiment')}
          dir="auto"
          className="field max-w-80 flex-1"
          placeholder={tr('Titre, paramètre, résultat, #tag', 'Title, parameter, result, #tag')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <Panel className={shown.length === 0 ? 'pt-4' : ''}>
        {shown.length === 0 ? (
          <Empty>{tr('Aucune expérience ne correspond.', 'No matching experiment.')}</Empty>
        ) : (
          <ul>
            {shown.map((row) => (
              <Row
                key={row.id}
                lead={<FlaskConical aria-hidden size={18} className="text-ink-3 max-sm:hidden" />}
                title={row.title}
                onOpen={() => openDialog({ kind: 'experiment', row })}
                meta={
                  <>
                    <span>{fullDay(row.date)}</span>
                    {row.tags.map((tag) => (
                      <span key={tag}>#{tag}</span>
                    ))}
                    {(row.conclusion || row.result) && (
                      <span dir="auto" className="line-clamp-2 w-full text-ink">
                        {row.conclusion || row.result}
                      </span>
                    )}
                  </>
                }
                end={<Badge tone={TONES[row.status]}>{EXPERIMENT_STATUSES[row.status]}</Badge>}
              />
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
