import { beforeEach, describe, expect, it } from 'vitest';
import type { PaperRow } from '@/data/schema';
import { store } from '@/data/store';
import { parseBibtex, toBibtex } from '@/lib/bibtex';
import { dueFor } from '@/lib/dates';
import { countPrisma, describePrisma, planImport } from '@/lib/prisma';

beforeEach(async () => {
  await store.open(crypto.randomUUID());
});

const paper = (title: string, fields: Partial<PaperRow> = {}): PaperRow => store.create('papers', { title, ...fields });

describe('literature review', () => {
  it('counts every reference exactly once', () => {
    paper('Hors revue');
    paper('A', { review: 'to_screen', source: 'Scopus' });
    paper('B', { review: 'excluded_title', source: 'scopus' });
    paper('C', { review: 'to_assess', source: 'IEEE Xplore' });
    paper('D', { review: 'excluded_full', source: 'Scopus', review_reason: 'Pas de données' });
    paper('E', { review: 'included', source: 'Scopus' });
    paper('E', { review: 'duplicate', source: 'IEEE Xplore' });
    const counts = countPrisma(store.list('papers'));
    expect(counts).toMatchObject({
      identified: 6,
      sources: [
        { label: 'Scopus', count: 4 },
        { label: 'IEEE Xplore', count: 2 },
      ],
      duplicates: 1,
      toScreen: 1,
      screened: 4,
      excludedOnTitle: 1,
      toAssess: 1,
      assessed: 2,
      excludedOnText: 1,
      included: 1,
    });
    expect(describePrisma(counts)).toContain('1 exclu (Pas de données : 1)');
  });

  it('tells new references, known ones and duplicates apart', () => {
    const entries = parseBibtex(
      ['Un', 'Deux', 'deux', 'Trois'].map((title, i) => `@article{k${i}, title={${title}}}`).join('\n'),
    );
    const papers = [paper('Un'), paper('Trois', { review: 'excluded_title' })];
    const review = planImport(entries, papers, true);
    expect(review.fresh.map((entry) => entry.title)).toEqual(['Deux']);
    expect(review.adopted.map((row) => row.title)).toEqual(['Un']);
    expect(review.duplicates.map((entry) => entry.title)).toEqual(['deux', 'Trois']);
    expect(planImport(entries, papers, false)).toMatchObject({ adopted: [], fresh: [{ title: 'Deux' }] });
  });
});

describe('BibTeX export', () => {
  it('can be read back', () => {
    const entries = [
      {
        bibkey: 'doe2024',
        title: 'Graphs & trees',
        authors: 'Jane Doe, Ali Ben Salah',
        year: 2024,
        venue: 'Journal of Tests',
        url: 'https://doi.org/10.1/x_y',
      },
      {
        bibkey: '',
        title: 'Réseaux profonds',
        authors: 'Zoé Été',
        year: 2023,
        venue: 'Proceedings of Something',
        url: 'https://example.org/a_b%20c',
      },
    ];
    const text = toBibtex(entries);
    expect(text).toContain('@inproceedings{ete2023reseaux,');
    expect(parseBibtex(text)).toEqual([entries[0], { ...entries[1], bibkey: 'ete2023reseaux' }]);
  });

  it('never gives the same key twice', () => {
    const entry = { bibkey: 'k', title: 'T', authors: '', year: null, venue: '', url: '' };
    expect(toBibtex([entry, entry]).match(/^@.*$/gm)).toEqual(['@misc{k,', '@misc{k-2,']);
  });
});

it('plans a task for the end of the week', () => {
  // 2027-01-06 is a Wednesday, 2027-01-09 a Saturday.
  expect([dueFor('this', '2027-01-06'), dueFor('next', '2027-01-06'), dueFor('later', '2027-01-06')]).toEqual([
    '2027-01-08',
    '2027-01-15',
    null,
  ]);
  expect([dueFor('this', '2027-01-09'), dueFor('next', '2027-01-09')]).toEqual(['2027-01-10', '2027-01-15']);
});
