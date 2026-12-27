import { BookOpen, ExternalLink, FileUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { openDialog } from '@/components/dialogs';
import { Button, Empty, Panel, PriorityMark, Row, Tabs } from '@/components/ui';
import { useTable } from '@/data/hooks';
import type { PaperRow, PaperStatus } from '@/data/schema';
import { store } from '@/data/store';
import { relativeDay, today as todayNow } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { PAPER_STATUSES } from '@/lib/labels';
import { count, matches, safeUrl } from '@/lib/text';

const PAPER_TABS = Object.keys(PAPER_STATUSES) as PaperStatus[];

/** References still to be sorted for the review, or set aside, stay out of the reading list. */
const isToRead = ({ review }: PaperRow): boolean =>
  review === 'none' || review === 'to_assess' || review === 'included';

const PAGE = 60;

export function Papers() {
  const all = useTable('papers');
  const papers = useMemo(() => all.filter(isToRead), [all]);
  const [limit, setLimit] = useState(PAGE);
  const [status, setStatus] = useState<PaperStatus | 'all'>('all');
  const [query, setQuery] = useState('');

  const shown = useMemo(
    () =>
      papers
        .filter((paper) => status === 'all' || paper.status === status)
        .filter(
          (paper) =>
            !query.trim() ||
            matches(
              query,
              paper.title,
              paper.authors,
              paper.venue,
              paper.bibkey,
              String(paper.year ?? ''),
              ...paper.tags.map((tag) => `#${tag}`),
              ...Object.values(paper.note),
            ),
        )
        .sort(
          (a, b) =>
            Number(a.status === 'done') - Number(b.status === 'done') ||
            (a.priority || 4) - (b.priority || 4) ||
            b.created_at.localeCompare(a.created_at),
        ),
    [papers, status, query],
  );

  if (papers.length === 0) {
    return (
      <Panel className="pt-4">
        <Empty
          action={
            <Button icon={FileUp} onClick={() => openDialog({ kind: 'bibtex' })}>
              {tr('Importer un fichier .bib', 'Import a .bib file')}
            </Button>
          }
        >
          {tr(
            "Ta liste de lecture est vide. Importe ta bibliographie BibTeX, ou ajoute les articles un par un. Chaque fiche garde la question, la méthode, les résultats, les limites et l'utilité pour ta thèse.",
            'Your reading list is empty. Import your BibTeX library, or add papers one by one. Each entry keeps the question, the method, the results, the limits and how it helps your thesis.',
          )}
        </Empty>
      </Panel>
    );
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tabs
          label={tr('Statut', 'Status')}
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: tr('Tout', 'All'), count: papers.length },
            ...PAPER_TABS.map((value) => ({
              value,
              label: PAPER_STATUSES[value],
              count: papers.filter((paper) => paper.status === value).length,
            })),
          ]}
        />
        <input
          type="search"
          aria-label={tr('Chercher une lecture', 'Search the reading list')}
          dir="auto"
          className="field max-w-80 flex-1"
          placeholder={tr('Titre, auteur, #tag, mot du résumé', 'Title, author, #tag, word of the summary')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <Panel className={shown.length === 0 ? 'pt-4' : ''}>
        {shown.length === 0 ? (
          <Empty>{tr('Aucune lecture ne correspond.', 'No matching paper.')}</Empty>
        ) : (
          <ul>
            {shown.slice(0, limit).map((paper) => (
              <PaperItem key={paper.id} paper={paper} />
            ))}
          </ul>
        )}
      </Panel>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-sm text-ink-2">{count(shown.length, tr('lecture', 'paper'))}</p>
        {shown.length > limit && (
          <Button look="quiet" small onClick={() => setLimit(limit + PAGE)}>
            {tr('Voir plus', 'Show more')}
          </Button>
        )}
      </div>
    </>
  );
}

function PaperItem({ paper }: { paper: PaperRow }) {
  const link = safeUrl(paper.url);
  return (
    <Row
      lead={<BookOpen aria-hidden size={18} className="text-ink-3 max-sm:hidden" />}
      title={paper.title}
      onOpen={() => openDialog({ kind: 'paper', row: paper })}
      meta={
        <>
          {paper.authors && (
            <span dir="auto" className="line-clamp-1">
              {paper.authors}
            </span>
          )}
          {(paper.venue || paper.year) && <span>{[paper.venue, paper.year].filter(Boolean).join(', ')}</span>}
          {paper.read_on && (
            <span>
              {tr('Lu ', 'Read ')}
              {relativeDay(paper.read_on)}
            </span>
          )}
          {paper.tags.map((tag) => (
            <span key={tag}>#{tag}</span>
          ))}
        </>
      }
      end={
        <span className="flex items-center gap-1.5 max-sm:flex-col max-sm:items-end">
          <PriorityMark value={paper.priority} />
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              aria-label={tr(`Ouvrir ${paper.title}`, `Open ${paper.title}`)}
              title={tr("Ouvrir l'article", 'Open the paper')}
              className="flex size-9 items-center justify-center rounded-lg text-ink-2 hover:bg-sunken hover:text-ink"
            >
              <ExternalLink aria-hidden size={17} />
            </a>
          )}
          <select
            aria-label={tr(`Statut de ${paper.title}`, `Status of ${paper.title}`)}
            className="min-h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm"
            value={paper.status}
            onChange={(event) => {
              const status = event.target.value as PaperStatus;
              const isRead = status === 'done' || status === 'to_summarize';
              store.update('papers', paper.id, { status, read_on: isRead ? (paper.read_on ?? todayNow()) : null });
            }}
          >
            {PAPER_TABS.map((value) => (
              <option key={value} value={value}>
                {PAPER_STATUSES[value]}
              </option>
            ))}
          </select>
        </span>
      }
    />
  );
}
