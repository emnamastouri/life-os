import { useMemo, useState } from 'react';
import { useTable } from '@/data/hooks';
import { store } from '@/data/store';
import { parseBibtex } from '@/lib/bibtex';
import { tr } from '@/lib/i18n';
import { planImport } from '@/lib/prisma';
import { count, distinct } from '@/lib/text';
import { Dialog } from './Dialog';
import { Field, Switch } from './fields';
import { toast } from './toast';
import { Button } from './ui';

export function BibtexDialog({ review = false, onClose }: { review?: boolean; onClose: () => void }) {
  const papers = useTable('papers');
  const [text, setText] = useState('');
  const [isReview, setIsReview] = useState(review);
  const [source, setSource] = useState('');
  const entries = useMemo(() => parseBibtex(text), [text]);
  const { fresh, adopted, duplicates } = useMemo(
    () => planImport(entries, papers, isReview),
    [entries, papers, isReview],
  );
  const total = fresh.length + adopted.length + (isReview ? duplicates.length : 0);

  const save = (): void => {
    if (total === 0) return;
    const from = source.trim();
    const created = store.createMany('papers', [
      ...fresh.map((entry) => (isReview ? { ...entry, review: 'to_screen' as const, source: from } : entry)),
      ...(isReview ? duplicates.map((entry) => ({ ...entry, review: 'duplicate' as const, source: from })) : []),
    ]);
    for (const paper of adopted) store.update('papers', paper.id, { review: 'to_assess', source: from });
    toast(
      count(total, tr('référence ajoutée', 'reference added'), tr('références ajoutées', 'references added')),
      () => {
        store.removeMany(
          'papers',
          created.map((paper) => paper.id),
        );
        for (const paper of adopted) store.update('papers', paper.id, { review: 'none', source: paper.source });
      },
    );
    onClose();
  };

  return (
    <Dialog
      title={tr('Importer des références BibTeX', 'Import BibTeX references')}
      wide
      unsaved={text.trim() !== ''}
      onClose={onClose}
      onSubmit={save}
      footer={
        <Button look="primary" type="submit" disabled={total === 0}>
          {total > 0
            ? tr(`Ajouter ${count(total, 'référence')}`, `Add ${count(total, 'reference')}`)
            : tr('Ajouter', 'Add')}
        </Button>
      }
    >
      <div className="grid gap-4">
        <Field label={tr('Fichier .bib', '.bib file')}>
          {(control) => (
            <input
              {...control}
              type="file"
              accept=".bib,.txt,text/plain"
              className="field"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (file) setText(await file.text());
              }}
            />
          )}
        </Field>
        <Field
          label={tr('Ou colle les références ici', 'Or paste the references here')}
          hint={tr(
            'Zotero, Google Scholar, IEEE, ACM ou Scopus savent les exporter.',
            'Zotero, Google Scholar, IEEE, ACM and Scopus can export them.',
          )}
        >
          {(control) => (
            <textarea
              {...control}
              spellCheck={false}
              rows={8}
              className="field font-mono text-sm"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          )}
        </Field>
        <Switch
          label={tr(
            'Ajouter à la revue de littérature, pour les trier',
            'Add to the literature review, to screen them',
          )}
          checked={isReview}
          onChange={setIsReview}
        />
        {isReview && (
          <Field
            label={tr('Base de données', 'Database')}
            hint={tr('Sert au décompte PRISMA', 'Used for the PRISMA counts')}
          >
            {(control) => (
              <>
                <input
                  {...control}
                  dir="auto"
                  className="field"
                  list="review-sources"
                  autoComplete="off"
                  placeholder="Scopus"
                  value={source}
                  onChange={(event) => setSource(event.target.value)}
                />
                <datalist id="review-sources">
                  {distinct([
                    'ACM Digital Library',
                    'Google Scholar',
                    'IEEE Xplore',
                    'Scopus',
                    'SpringerLink',
                    'Web of Science',
                    ...papers.map((paper) => paper.source),
                  ]).map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
        )}
        {text.trim() && (
          <p role="status">
            {count(
              fresh.length,
              tr('nouvelle référence', 'new reference'),
              tr('nouvelles références', 'new references'),
            )}
            {adopted.length > 0 &&
              `, ${count(adopted.length, tr('déjà dans tes lectures', 'already in your reading list'), tr('déjà dans tes lectures', 'already in your reading list'))}`}
            {duplicates.length > 0 &&
              (isReview
                ? `, ${count(duplicates.length, tr('doublon compté à part', 'duplicate counted separately'), tr('doublons comptés à part', 'duplicates counted separately'))}`
                : `, ${count(duplicates.length, tr('déjà dans ta liste', 'already in your list'), tr('déjà dans ta liste', 'already in your list'))}`)}
            .
          </p>
        )}
      </div>
    </Dialog>
  );
}
