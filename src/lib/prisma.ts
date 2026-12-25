import type { PaperRow } from '@/data/schema';
import type { BibEntry } from './bibtex';
import { tr } from './i18n';
import { count, plain } from './text';

/** The numbers of a PRISMA 2020 flow diagram, counted from the references of the review. */
export interface PrismaCounts {
  identified: number;
  sources: { label: string; count: number }[];
  duplicates: number;
  screened: number;
  excludedOnTitle: number;
  toScreen: number;
  assessed: number;
  excludedOnText: number;
  reasons: { label: string; count: number }[];
  toAssess: number;
  included: number;
}

function tally(labels: string[]): { label: string; count: number }[] {
  const groups = new Map<string, { label: string; count: number }>();
  for (const label of labels) {
    const group = groups.get(plain(label)) ?? { label, count: 0 };
    groups.set(plain(label), { ...group, count: group.count + 1 });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

export function countPrisma(papers: PaperRow[]): PrismaCounts {
  const rows = papers.filter((paper) => paper.review !== 'none');
  const at = (stage: PaperRow['review']): PaperRow[] => rows.filter((paper) => paper.review === stage);
  const duplicates = at('duplicate').length;
  const toScreen = at('to_screen').length;
  const excludedOnTitle = at('excluded_title').length;
  const excluded = at('excluded_full');
  const toAssess = at('to_assess').length;
  const included = at('included').length;
  return {
    identified: rows.length,
    sources: tally(rows.map((paper) => paper.source || tr('Source non précisée', 'Source not specified'))),
    duplicates,
    screened: rows.length - duplicates - toScreen,
    excludedOnTitle,
    toScreen,
    assessed: excluded.length + included,
    excludedOnText: excluded.length,
    reasons: tally(excluded.map((paper) => paper.review_reason || tr('Raison non précisée', 'Reason not specified'))),
    toAssess,
    included,
  };
}

const listed = (items: { label: string; count: number }[]): string =>
  items.map(({ label, count: n }) => `${label}${tr(' : ', ': ')}${n}`).join(tr(' ; ', '; '));

/** The same numbers as sentences, ready to paste in the Method section. */
export function describePrisma(counts: PrismaCounts): string {
  return [
    `${count(counts.identified, tr('référence identifiée', 'reference identified'), tr('références identifiées', 'references identified'))} (${listed(counts.sources)}).`,
    `${count(counts.duplicates, tr('doublon retiré', 'duplicate removed'), tr('doublons retirés', 'duplicates removed'))}.`,
    tr(
      `${count(counts.screened, 'référence triée', 'références triées')} sur le titre et le résumé, ${count(counts.excludedOnTitle, 'exclue')}.`,
      `${count(counts.screened, 'reference')} screened on title and abstract, ${counts.excludedOnTitle} excluded.`,
    ),
    tr(
      `${count(counts.assessed, 'article évalué', 'articles évalués')} en texte intégral, ${count(counts.excludedOnText, 'exclu')}${counts.reasons.length > 0 ? ` (${listed(counts.reasons)})` : ''}.`,
      `${count(counts.assessed, 'paper')} assessed in full text, ${counts.excludedOnText} excluded${counts.reasons.length > 0 ? ` (${listed(counts.reasons)})` : ''}.`,
    ),
    `${count(counts.included, tr('étude incluse', 'study included'), tr('études incluses', 'studies included'))}.`,
  ].join('\n');
}

export interface ImportPlan {
  /** Not known yet. */
  fresh: BibEntry[];
  /** Already on the reading list: they join the review as articles to read in full. */
  adopted: PaperRow[];
  /** Already in the review, or twice in the file. PRISMA asks for their number. */
  duplicates: BibEntry[];
}

export function planImport(entries: BibEntry[], papers: PaperRow[], isReview: boolean): ImportPlan {
  const known = new Map(papers.map((paper) => [plain(paper.title), paper]));
  const seen = new Set<string>();
  const plan: ImportPlan = { fresh: [], adopted: [], duplicates: [] };
  for (const entry of entries) {
    const key = plain(entry.title);
    const paper = known.get(key);
    if (seen.has(key)) plan.duplicates.push(entry);
    else if (!paper) plan.fresh.push(entry);
    else if (isReview && paper.review === 'none') plan.adopted.push(paper);
    else plan.duplicates.push(entry);
    seen.add(key);
  }
  return plan;
}
