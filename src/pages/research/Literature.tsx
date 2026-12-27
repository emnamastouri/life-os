import { Check, Copy, Download, ExternalLink, FileUp, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { openDialog } from '@/components/dialogs';
import { Field } from '@/components/fields';
import { toast } from '@/components/toast';
import { Button, Empty, Panel, Row, Tabs } from '@/components/ui';
import { saveSettings } from '@/data/actions';
import { useSettings, useTable } from '@/data/hooks';
import type { PaperRow, ReviewStage } from '@/data/schema';
import { store } from '@/data/store';
import { toBibtex } from '@/lib/bibtex';
import { today } from '@/lib/dates';
import { downloadText } from '@/lib/download';
import { tr } from '@/lib/i18n';
import { REVIEW_STAGES } from '@/lib/labels';
import { countPrisma, describePrisma, type PrismaCounts } from '@/lib/prisma';
import { count, matches, safeUrl } from '@/lib/text';

type Stage = Exclude<ReviewStage, 'none'>;
const STAGES = Object.keys(REVIEW_STAGES) as Stage[];
const PAGE = 20;

export function Literature() {
  const all = useTable('papers');
  const papers = useMemo(() => all.filter((paper) => paper.review !== 'none'), [all]);
  const [stage, setStage] = useState<Stage>('to_screen');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);

  if (papers.length === 0) {
    return (
      <Panel className="pt-4">
        <Empty
          action={
            <Button icon={FileUp} onClick={() => openDialog({ kind: 'bibtex', review: true })}>
              {tr("Importer les résultats d'une recherche", 'Import the results of a search')}
            </Button>
          }
        >
          {tr(
            'Importe ici les résultats de tes requêtes dans Scopus, IEEE Xplore ou ACM, au format BibTeX. Tu tries ensuite chaque référence sur son titre, puis après lecture. Les nombres du diagramme PRISMA se calculent tout seuls.',
            'Import the results of your searches in Scopus, IEEE Xplore or ACM, in BibTeX format. Then screen each reference on its title, and again after reading. The numbers of the PRISMA diagram are worked out for you.',
          )}
        </Empty>
      </Panel>
    );
  }

  const atStage = papers.filter((paper) => paper.review === stage);
  const shown = atStage.filter(
    (paper) =>
      !query.trim() || matches(query, paper.title, paper.authors, paper.venue, paper.source, paper.review_reason),
  );

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0">
        <div className="mb-4 grid gap-2">
          <Tabs
            label={tr('Étape du tri', 'Screening stage')}
            value={stage}
            onChange={(next) => {
              setStage(next);
              setLimit(PAGE);
            }}
            options={STAGES.map((value) => ({
              value,
              label: REVIEW_STAGES[value],
              count: papers.filter((paper) => paper.review === value).length,
            }))}
          />
          <input
            type="search"
            aria-label={tr('Chercher une référence', 'Search a reference')}
            dir="auto"
            className="field max-w-80"
            placeholder={tr('Titre, auteur, source, raison', 'Title, author, source, reason')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <Panel className={shown.length === 0 ? 'pt-4' : ''}>
          {shown.length === 0 ? (
            <Empty>
              {atStage.length > 0
                ? tr('Aucune référence ne correspond.', 'No matching reference.')
                : EMPTY_STAGES[stage]}
            </Empty>
          ) : (
            <ul>
              {shown.slice(0, limit).map((paper) => (
                <Reference key={paper.id} paper={paper} />
              ))}
            </ul>
          )}
          {shown.length > limit && (
            <div className="border-t border-line p-2">
              <Button look="quiet" small onClick={() => setLimit(limit + PAGE)}>
                {tr('Voir plus', 'Show more')}
              </Button>
            </div>
          )}
        </Panel>
        {shown.length > 0 && (
          <Button
            look="quiet"
            small
            icon={Download}
            className="mt-2"
            onClick={() =>
              downloadText(
                `${tr('revue', 'review')}-${stage.replace('_', '-')}-${today()}.bib`,
                toBibtex(shown),
                'application/x-bibtex',
              )
            }
          >
            {tr('Exporter ', 'Export ')}
            {count(shown.length, tr('référence', 'reference'))}
            {tr(' en .bib', ' as .bib')}
          </Button>
        )}
      </div>
      <div className="grid gap-5">
        <Prisma counts={countPrisma(papers)} />
        <Criteria />
      </div>
    </div>
  );
}

const EMPTY_STAGES: Record<Stage, string> = {
  to_screen: tr(
    'Tout est trié. Passe aux articles à lire en entier, ou importe une autre recherche.',
    'Everything is screened. Move on to the papers to read in full, or import another search.',
  ),
  to_assess: tr('Aucun article à lire en entier pour le moment.', 'No paper to read in full for now.'),
  included: tr('Aucune étude incluse pour le moment.', 'No study included for now.'),
  excluded_title: tr('Aucune référence exclue au tri.', 'No reference excluded at screening.'),
  excluded_full: tr('Aucun article exclu après lecture.', 'No paper excluded after reading.'),
  duplicate: tr('Aucun doublon.', 'No duplicate.'),
};

function Reference({ paper }: { paper: PaperRow }) {
  const link = safeUrl(paper.url);
  const move = (review: Stage, text: string): void => {
    store.update('papers', paper.id, { review });
    toast(text, () => store.update('papers', paper.id, { review: paper.review }));
  };
  return (
    <Row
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
          {paper.source && <span>{paper.source}</span>}
          {paper.review_reason && (
            <span className="text-ink">
              {tr('Raison : ', 'Reason: ')}
              {paper.review_reason}
            </span>
          )}
        </>
      }
      end={
        <span className="flex items-center gap-1.5 max-sm:flex-col max-sm:items-stretch">
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              aria-label={tr(`Ouvrir ${paper.title}`, `Open ${paper.title}`)}
              title={tr("Ouvrir l'article", 'Open the paper')}
              className="flex size-9 items-center justify-center rounded-lg text-ink-2 hover:bg-sunken hover:text-ink max-sm:hidden"
            >
              <ExternalLink aria-hidden size={17} />
            </a>
          )}
          {paper.review === 'to_screen' && (
            <>
              <Button
                small
                icon={Check}
                onClick={() => move('to_assess', tr('Gardée, à lire en entier', 'Kept, to read in full'))}
              >
                {tr('Garder', 'Keep')}
              </Button>
              <Button
                small
                icon={X}
                onClick={() => move('excluded_title', tr('Exclue au tri', 'Excluded at screening'))}
              >
                {tr('Exclure', 'Exclude')}
              </Button>
            </>
          )}
          {paper.review === 'to_assess' && (
            <>
              <Button small icon={Check} onClick={() => move('included', tr('Étude incluse', 'Study included'))}>
                {tr('Inclure', 'Include')}
              </Button>
              <Button small icon={X} onClick={() => openDialog({ kind: 'exclude', row: paper })}>
                {tr('Exclure', 'Exclude')}
              </Button>
            </>
          )}
          {(paper.review === 'excluded_title' || paper.review === 'duplicate') && (
            <Button
              look="quiet"
              small
              onClick={() => move('to_screen', tr('Remise dans la liste à trier', 'Back in the list to screen'))}
            >
              {tr('Remettre à trier', 'Screen again')}
            </Button>
          )}
        </span>
      }
    />
  );
}

function Prisma({ counts }: { counts: PrismaCounts }) {
  const lines: { label: string; value: number; details?: { label: string; count: number }[]; isStep?: boolean }[] = [
    {
      label: tr('Références identifiées', 'References identified'),
      value: counts.identified,
      details: counts.sources,
      isStep: true,
    },
    { label: tr('Doublons retirés', 'Duplicates removed'), value: counts.duplicates },
    { label: tr('Triées sur titre et résumé', 'Screened on title and abstract'), value: counts.screened, isStep: true },
    { label: tr('Exclues au tri', 'Excluded at screening'), value: counts.excludedOnTitle },
    { label: tr('Évaluées en texte intégral', 'Assessed in full text'), value: counts.assessed, isStep: true },
    {
      label: tr('Exclues après lecture', 'Excluded after reading'),
      value: counts.excludedOnText,
      details: counts.reasons,
    },
    { label: tr('Études incluses', 'Studies included'), value: counts.included, isStep: true },
  ];
  return (
    <Panel
      title={tr('Décompte PRISMA', 'PRISMA counts')}
      action={
        <Button
          look="quiet"
          small
          icon={Copy}
          onClick={() =>
            void navigator.clipboard.writeText(describePrisma(counts)).then(
              () => toast(tr('Texte copié', 'Text copied')),
              () => toast(tr('Le navigateur a refusé la copie', 'The browser refused to copy')),
            )
          }
        >
          {tr('Copier', 'Copy')}
        </Button>
      }
    >
      <ul className="px-4 sm:px-5 pb-4">
        {lines.map(({ label, value, details, isStep }) => (
          <li
            key={label}
            className={isStep ? 'mt-2 border-t border-line pt-2 first:mt-0 first:border-t-0 first:pt-0' : 'mt-1 ps-4'}
          >
            <p className="flex items-baseline justify-between gap-3">
              <span className={isStep ? 'font-medium' : 'text-ink-2'}>{label}</span>
              <span className={isStep ? 'text-lg font-semibold' : 'font-medium'}>{value}</span>
            </p>
            {value > 0 &&
              details?.map((detail) => (
                <p key={detail.label} className="flex justify-between gap-3 text-sm text-ink-2">
                  <span>{detail.label}</span>
                  <span>{detail.count}</span>
                </p>
              ))}
          </li>
        ))}
      </ul>
      {counts.toScreen + counts.toAssess > 0 && (
        <p className="border-t border-line px-4 sm:px-5 py-3 text-sm text-ink-2">
          {tr('Provisoire : il reste', 'Provisional:')}{' '}
          {[
            counts.toScreen > 0 &&
              tr(
                `${count(counts.toScreen, 'référence')} à trier`,
                `${count(counts.toScreen, 'reference')} left to screen`,
              ),
            counts.toAssess > 0 &&
              tr(
                `${count(counts.toAssess, 'article')} à lire en entier`,
                `${count(counts.toAssess, 'paper')} left to read in full`,
              ),
          ]
            .filter(Boolean)
            .join(tr(' et ', ' and '))}
          .
        </p>
      )}
    </Panel>
  );
}

function Criteria() {
  const { review_criteria } = useSettings();
  return (
    <Panel title={tr('Critères', 'Criteria')}>
      <div className="px-4 sm:px-5 pb-4">
        <Field label={tr('Inclusion et exclusion', 'Inclusion and exclusion')}>
          {(control) => (
            <textarea
              {...control}
              dir="auto"
              rows={5}
              className="field field-sizing-content min-h-28"
              placeholder={tr(
                "Inclus : publié depuis 2020, évaluation sur des données réelles\nExclus : résumé seul, langue autre que le français ou l'anglais",
                'Included: published since 2020, evaluated on real data\nExcluded: abstract only, language other than French or English',
              )}
              value={review_criteria}
              onChange={(event) => saveSettings({ review_criteria: event.target.value })}
            />
          )}
        </Field>
      </div>
    </Panel>
  );
}
