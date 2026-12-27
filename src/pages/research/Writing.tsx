import { Plus } from 'lucide-react';
import { openDialog } from '@/components/dialogs';
import { IntegerInput } from '@/components/fields';
import { Button, Empty, Feature, Meter, Panel, Row, Stat } from '@/components/ui';
import { useTable } from '@/data/hooks';
import type { SectionRow, SectionStatus } from '@/data/schema';
import { store } from '@/data/store';
import { lang, tr } from '@/lib/i18n';
import { formatNumber } from '@/lib/text';
import { SECTION_STATUSES } from '@/lib/labels';

/** "2.10" comes after "2.9", so numbered titles stay in the order of the document. */
const inOrder = (a: string, b: string): number => a.localeCompare(b, lang, { numeric: true });
const sum = (rows: SectionRow[], key: 'words' | 'target'): number =>
  rows.reduce((total, row) => total + (row[key] ?? 0), 0);

export function Writing() {
  const sections = useTable('sections');
  if (sections.length === 0) {
    return (
      <Panel className="pt-4">
        <Empty
          action={
            <Button icon={Plus} onClick={() => openDialog({ kind: 'section' })}>
              {tr('Ajouter une section', 'Add a section')}
            </Button>
          }
        >
          {tr(
            "Écris le plan de ta thèse ou d'un article, section par section, avec le nombre de mots visé. Mets à jour les mots écrits quand tu veux : tu verras ce qui avance et ce qui attend.",
            'Write the outline of your thesis or a paper, section by section, with a target number of words. Update the words written whenever you like: you will see what moves forward and what waits.',
          )}
        </Empty>
      </Panel>
    );
  }
  const byChapter = new Map<string, SectionRow[]>();
  for (const row of sections) byChapter.set(row.chapter, [...(byChapter.get(row.chapter) ?? []), row]);
  const chapters = [...byChapter].sort(([a], [b]) => inOrder(a, b));
  const target = sum(sections, 'target');
  return (
    <div className="grid gap-5">
      <Feature>
        <div className="flex flex-wrap gap-x-14 gap-y-4 p-5 sm:p-6">
          <Stat
            label={tr('Mots écrits', 'Words written')}
            value={formatNumber(sum(sections, 'words'))}
            note={
              target > 0 ? tr(`sur ${formatNumber(target)} visés`, `of a target of ${formatNumber(target)}`) : undefined
            }
          />
          <Stat
            label={tr('Sections terminées', 'Sections done')}
            value={tr(
              `${sections.filter((row) => row.status === 'done').length} sur ${sections.length}`,
              `${sections.filter((row) => row.status === 'done').length} of ${sections.length}`,
            )}
          />
          <Stat
            label={tr('En relecture', 'Under review')}
            value={String(sections.filter((row) => row.status === 'review').length)}
          />
        </div>
      </Feature>
      {chapters.map(([chapter, rows]) => {
        const aim = sum(rows, 'target');
        const words = sum(rows, 'words');
        return (
          <Panel
            key={chapter}
            title={chapter || tr('Sans chapitre', 'No chapter')}
            action={
              <Button
                look="quiet"
                small
                icon={Plus}
                onClick={() => openDialog({ kind: 'section', draft: { chapter } })}
              >
                Section
              </Button>
            }
          >
            {aim > 0 && (
              <div className="px-4 sm:px-5 pb-3">
                <p className="mb-1.5 text-sm text-ink-2">
                  {formatNumber(words)}
                  {tr(' mots sur ', ' words of ')}
                  {formatNumber(aim)}
                </p>
                <Meter
                  value={words}
                  max={aim}
                  label={tr(`Mots écrits, ${chapter || 'sans chapitre'}`, `Words written, ${chapter || 'no chapter'}`)}
                />
              </div>
            )}
            <ul className="pb-1">
              {rows
                .sort((a, b) => inOrder(a.title, b.title))
                .map((section) => (
                  <SectionItem key={section.id} section={section} />
                ))}
            </ul>
          </Panel>
        );
      })}
    </div>
  );
}

function SectionItem({ section }: { section: SectionRow }) {
  return (
    <Row
      title={section.title}
      onOpen={() => openDialog({ kind: 'section', row: section })}
      meta={
        <>
          {section.target !== null && (
            <span>
              {tr('Objectif : ', 'Goal: ')}
              {formatNumber(section.target)}
              {tr(' mots', ' words')}
            </span>
          )}
          {section.notes && (
            <span dir="auto" className="line-clamp-1">
              {section.notes}
            </span>
          )}
        </>
      }
      end={
        <span className="flex items-center gap-1.5 max-sm:flex-col max-sm:items-end">
          <label className="flex items-center gap-1.5 text-sm text-ink-2">
            <span className="w-20">
              <IntegerInput
                aria-label={tr(`Mots écrits, ${section.title}`, `Words written, ${section.title}`)}
                value={section.words || null}
                onChange={(words) => store.update('sections', section.id, { words: words ?? 0 })}
              />
            </span>
            {tr('mots', 'words')}
          </label>
          <select
            aria-label={tr(`Statut de ${section.title}`, `Status of ${section.title}`)}
            className="min-h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm"
            value={section.status}
            onChange={(event) => store.update('sections', section.id, { status: event.target.value as SectionStatus })}
          >
            {(Object.keys(SECTION_STATUSES) as SectionStatus[]).map((value) => (
              <option key={value} value={value}>
                {SECTION_STATUSES[value]}
              </option>
            ))}
          </select>
        </span>
      }
    />
  );
}
