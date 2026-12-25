import { Plus, Send } from 'lucide-react';
import { openDialog } from '@/components/dialogs';
import { Badge, Button, DueBadge, Empty, Feature, Panel, Stat } from '@/components/ui';
import { useNow, useTable } from '@/data/hooks';
import type { MilestoneRow } from '@/data/schema';
import { count, plain } from '@/lib/text';
import { daysBetween, fullDay, shortDay } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { isOpenMilestone, isOverMilestone, milestoneStatus } from '@/lib/labels';

/** Every journal or conference tried for the same article, oldest first. */
interface Article {
  title: string;
  tries: MilestoneRow[];
  isOver: boolean;
  latest: string;
}

const dateOf = (row: MilestoneRow): string => row.submitted_on ?? row.due_date ?? row.created_at.slice(0, 10);

function groupByArticle(rows: MilestoneRow[]): Article[] {
  const groups = new Map<string, MilestoneRow[]>();
  for (const row of rows) groups.set(plain(row.title), [...(groups.get(plain(row.title)) ?? []), row]);
  return [...groups.values()]
    .map((group) => {
      const tries = group.sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
      return { title: tries.at(-1)!.title, tries, isOver: tries.every(isOverMilestone), latest: dateOf(tries.at(-1)!) };
    })
    .sort((a, b) => b.latest.localeCompare(a.latest));
}

export function Submissions() {
  const rows = useTable('milestones').filter((item) => item.kind === 'submission');
  if (rows.length === 0) {
    return (
      <Panel className="pt-4">
        <Empty
          action={
            <Button
              icon={Plus}
              onClick={() => openDialog({ kind: 'milestone', draft: { kind: 'submission', status: 'submitted' } })}
            >
              {tr('Ajouter une soumission', 'Add a submission')}
            </Button>
          }
        >
          {tr(
            "Garde ici l'historique de tes articles : la revue ou la conférence, la date d'envoi, la réponse et les avis des relecteurs. Ajoute aussi tes soumissions passées. Donne le même titre à un article envoyé à plusieurs revues : son parcours sera regroupé.",
            'Keep the history of your papers here: the journal or conference, the date sent, the answer and the reviewer comments. Add your past submissions too. Give the same title to a paper sent to several journals: its journey will be grouped.',
          )}
        </Empty>
      </Panel>
    );
  }
  const articles = groupByArticle(rows);
  const number = (status: MilestoneRow['status']): string => String(rows.filter((row) => row.status === status).length);
  const delays = rows
    .filter((row) => row.submitted_on && row.decision_on)
    .map((row) => daysBetween(row.submitted_on!, row.decision_on!));
  const average = delays.length > 0 ? Math.round(delays.reduce((sum, days) => sum + days, 0) / delays.length) : null;

  return (
    <div className="grid gap-5">
      <Feature>
        <div className="flex flex-wrap gap-x-14 gap-y-4 p-5 sm:p-6">
          <Stat label={tr('En attente', 'Waiting')} value={number('submitted')} />
          <Stat label={tr('Acceptées', 'Accepted')} value={number('accepted')} />
          <Stat label={tr('Refusées', 'Rejected')} value={number('rejected')} />
          {average !== null && (
            <Stat label={tr('Réponse en moyenne', 'Average answer time')} value={count(average, tr('jour', 'day'))} />
          )}
        </div>
      </Feature>
      {[
        { title: tr('En cours', 'In progress'), list: articles.filter((article) => !article.isOver) },
        { title: tr('Passées', 'Past'), list: articles.filter((article) => article.isOver) },
      ]
        .filter((group) => group.list.length > 0)
        .map((group) => (
          <Panel key={group.title} title={group.title}>
            <ul className="divide-y divide-line">
              {group.list.map((article) => (
                <ArticleItem key={article.tries[0]!.id} article={article} />
              ))}
            </ul>
          </Panel>
        ))}
    </div>
  );
}

function ArticleItem({ article }: { article: Article }) {
  const last = article.tries.at(-1)!;
  const canTryAgain = last.status === 'rejected' || last.status === 'dropped';
  return (
    <li className="px-4 sm:px-5 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 dir="auto" className="min-w-0 flex-1 basis-60 font-medium wrap-anywhere">
          {article.title}
        </h3>
        {canTryAgain && (
          <Button
            small
            icon={Send}
            onClick={() => openDialog({ kind: 'milestone', draft: { kind: 'submission', title: article.title } })}
          >
            {tr('Soumettre ailleurs', 'Submit elsewhere')}
          </Button>
        )}
      </div>
      <ol className="mt-1">
        {article.tries.map((row) => (
          <Try key={row.id} row={row} />
        ))}
      </ol>
    </li>
  );
}

function Try({ row }: { row: MilestoneRow }) {
  const { today } = useNow();
  const tone = {
    todo: 'neutral',
    doing: 'neutral',
    submitted: 'accent',
    revision: 'warn',
    accepted: 'good',
    rejected: 'bad',
    done: 'good',
    dropped: 'neutral',
  } as const;
  return (
    <li className="flex items-center gap-2">
      <button
        type="button"
        className="min-h-10 min-w-0 flex-1 rounded-md py-1 text-start hover:text-accent"
        onClick={() => openDialog({ kind: 'milestone', row })}
      >
        <span dir="auto">{row.venue || tr('Revue à préciser', 'Journal to be decided')}</span>{' '}
        <span className="text-sm text-ink-2">
          {row.submitted_on
            ? tr(`envoyé le ${fullDay(row.submitted_on)}`, `sent on ${fullDay(row.submitted_on)}`)
            : row.due_date
              ? tr(`à envoyer avant le ${fullDay(row.due_date)}`, `to send before ${fullDay(row.due_date)}`)
              : ''}
          {row.status === 'submitted' &&
            row.submitted_on &&
            tr(
              `, il y a ${count(Math.max(0, daysBetween(row.submitted_on, today)), 'jour')}`,
              `, ${count(Math.max(0, daysBetween(row.submitted_on, today)), 'day')} ago`,
            )}
          {row.decision_on &&
            tr(`, réponse le ${shortDay(row.decision_on)}`, `, answer on ${shortDay(row.decision_on)}`)}
        </span>
      </button>
      {isOpenMilestone(row) && row.due_date && <DueBadge day={row.due_date} today={today} />}
      <Badge tone={tone[row.status]}>{milestoneStatus(row)}</Badge>
    </li>
  );
}
