import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@/data/defaults';
import { blankFields, type EventRow } from '@/data/schema';
import { parseBibtex } from '@/lib/bibtex';
import { parseCapture } from '@/lib/capture';
import { addDays, addMonths, countdown, daysBetween, duration, period, startOfWeek, weekday } from '@/lib/dates';
import { holidayOn } from '@/lib/holidays';
import { placeSideBySide } from '@/lib/layout';
import { isOn, occurrencesBetween, startsBetween } from '@/lib/recurrence';
import { money, parseAmount, safeUrl } from '@/lib/text';

const event = (fields: Partial<EventRow>): EventRow => ({
  id: crypto.randomUUID(),
  created_at: '',
  updated_at: '',
  deleted: false,
  ...blankFields('events', '2026-12-24'),
  ...fields,
});

describe('dates', () => {
  it('names a week, inside one month or across two', () => {
    expect(period('2026-12-21', '2026-12-27')).toBe('21 au 27 décembre 2026');
    expect(period('2026-12-28', '2027-01-03')).toBe('28 déc. au 3 janvier 2027');
  });

  it('computes days, weeks and months', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29');
    expect(daysBetween('2026-12-24', '2027-01-01')).toBe(8);
    expect(weekday('2026-12-24')).toBe(4);
    expect(startOfWeek('2026-12-27')).toBe('2026-12-21');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-02-28', 1, 31)).toBe('2027-03-31');
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
  });
  it('writes delays and durations', () => {
    expect(countdown('2026-12-27', '2026-12-24')).toBe('J-3');
    expect(countdown('2026-12-22', '2026-12-24')).toBe('2 j de retard');
    expect([duration(45), duration(60), duration(95)]).toEqual(['45 min', '1 h', '1 h 35']);
  });
});

describe('repeating events', () => {
  it('weekly, with an end and a cancelled day', () => {
    const course = event({ date: '2026-09-15', repeat: 'weekly', repeat_until: '2026-12-29', exdates: ['2026-12-22'] });
    expect(startsBetween(course, '2026-12-08', '2027-01-20')).toEqual(['2026-12-08', '2026-12-15', '2026-12-29']);
  });
  it('every two weeks keeps its rhythm', () => {
    const course = event({ date: '2026-12-01', repeat: 'biweekly' });
    expect(startsBetween(course, '2026-12-09', '2027-01-13')).toEqual(['2026-12-15', '2026-12-29', '2027-01-12']);
  });
  it('monthly on the 31st and yearly on 29 February', () => {
    expect(startsBetween(event({ date: '2027-01-31', repeat: 'monthly' }), '2027-02-01', '2027-04-30')).toEqual([
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
    expect(startsBetween(event({ date: '2024-02-29', repeat: 'yearly' }), '2027-01-01', '2028-12-31')).toEqual([
      '2027-02-28',
      '2028-02-29',
    ]);
  });
  it('shows an event that lasts several days on each of them', () => {
    const trip = event({ date: '2026-12-11', end_date: '2026-12-13', all_day: true });
    const [found] = occurrencesBetween([trip], '2026-12-13', '2026-12-19');
    expect(found && isOn(found, '2026-12-13')).toBe(true);
    expect(occurrencesBetween([trip], '2026-12-14', '2026-12-20')).toEqual([]);
  });
});

it('places overlapping events side by side', () => {
  const slots = placeSideBySide([
    { item: 'a', start: 0, end: 60 },
    { item: 'b', start: 30, end: 90 },
    { item: 'c', start: 60, end: 120 },
    { item: 'd', start: 200, end: 230 },
  ]);
  expect(slots.map(({ item, column, columns }) => [item, column, columns])).toEqual([
    ['a', 0, 2],
    ['b', 1, 2],
    ['c', 0, 2],
    ['d', 0, 1],
  ]);
});

describe('quick capture', () => {
  // 2026-12-24 is a Thursday.
  const parse = (text: string) => parseCapture(text, DEFAULT_SETTINGS.domains, '2026-12-24');
  it.each([
    ['Corriger les copies demain', 'Corriger les copies', '2026-12-25'],
    ['Appeler le labo après-demain', 'Appeler le labo', '2026-12-26'],
    ['Rendre le rapport vendredi', 'Rendre le rapport', '2026-12-25'],
    ['Réunion jeudi', 'Réunion', '2026-12-31'],
    ['Payer le loyer le 05/01', 'Payer le loyer', '2027-01-05'],
    ['Soumission 1er février', 'Soumission', '2027-02-01'],
    ['Relancer dans 2 semaines', 'Relancer', '2027-01-07'],
    ['Lire le chapitre 3', 'Lire le chapitre 3', null],
    ['Date impossible 31/02', 'Date impossible 31/02', null],
    ['Finir le TP aujourd’hui', 'Finir le TP', '2026-12-24'],
    ['Aller au marché du mardi', 'Aller au marché du', '2026-12-29'],
  ])('%s', (text, title, date) => {
    expect(parse(text)).toMatchObject({ title, date });
  });
  it('reads times, priority, domain and tags together', () => {
    expect(parse('Séance Algèbre samedi 14h-15h30 !1 @prive #bac #maths')).toEqual({
      title: 'Séance Algèbre',
      date: '2026-12-26',
      start: '14:00',
      end: '15:30',
      priority: 1,
      domain: 'private',
      tags: ['bac', 'maths'],
    });
    expect(parse('Cours à 8h30 @fac')).toMatchObject({ title: 'Cours', start: '08:30', domain: 'university' });
    expect(parse('TD de 10h à 12h')).toMatchObject({ title: 'TD', start: '10:00', end: '12:00' });
  });
  it('does what the README promises', () => {
    expect(parse('Corriger les copies demain !1 @univ #examen')).toMatchObject({
      title: 'Corriger les copies',
      date: '2026-12-25',
      priority: 1,
      domain: 'university',
      tags: ['examen'],
    });
    expect(parse('Cours de maths jeudi 14h-15h30 @privé')).toMatchObject({
      title: 'Cours de maths',
      start: '14:00',
      end: '15:30',
      domain: 'private',
    });
    expect(parse('Idée pour le chapitre 3')).toMatchObject({
      title: 'Idée pour le chapitre 3',
      date: null,
      priority: 0,
    });
  });
  it('leaves links and unknown words alone', () => {
    const link = 'https://arxiv.org/abs/2401.12345#14h';
    expect(parse(`Lire ${link} demain`)).toMatchObject({ title: `Lire ${link}`, date: '2026-12-25', start: null });
    expect(parse('Écrire à @inconnu')).toMatchObject({ title: 'Écrire à @inconnu', domain: null });
    expect(parse('شراء كتاب demain').title).toBe('شراء كتاب');
    expect(parse('Fêter 🎉 demain').title).toBe('Fêter 🎉');
  });
});

describe('text', () => {
  it('reads and writes amounts', () => {
    expect([
      parseAmount('12,5'),
      parseAmount('1 250'),
      parseAmount('45.125'),
      parseAmount('abc'),
      parseAmount('-3'),
    ]).toEqual([12.5, 1250, 45.125, null, null]);
    expect(money(1250.5, 'DT').replace(/\s/g, ' ')).toBe('1 250,5 DT');
    expect(money(0.1 + 0.2, 'DT').replace(/\s/g, ' ')).toBe('0,3 DT');
  });
  it('only opens web links', () => {
    expect(safeUrl('meet.google.com/abc')).toBe('https://meet.google.com/abc');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('')).toBeNull();
  });
});

it('knows public holidays', () => {
  expect(holidayOn('2027-03-20')).toBe("Fête de l'indépendance");
  expect(holidayOn('2026-12-24')).toBeNull();
  // Aïd el-Fitr 2026 was on 20 March (calculated date).
  expect(holidayOn('2026-03-21')).toMatch(/Aïd el-Fitr/);
});

it('reads BibTeX', () => {
  const entries = parseBibtex(String.raw`
    @comment{ignore}
    @article{doe2024, title = {A {Neuro-Symbolic} Tutor}, author = "Doe, Jane and M{\"u}ller, J\'er\^ome",
      journal = {IEEE Trans. \& Learning}, year = 2024, doi = {10.1109/abc.2024.1} }
    @inproceedings{key2, title={Second, with comma}, booktitle={Proc. of X}, date={2023-05-01}, url={https://x.org/a}}
    @misc{empty, author={Nobody}}`);
  expect(entries).toEqual([
    {
      bibkey: 'doe2024',
      title: 'A Neuro-Symbolic Tutor',
      authors: 'Jane Doe, Jérôme Müller',
      year: 2024,
      venue: 'IEEE Trans. & Learning',
      url: 'https://doi.org/10.1109/abc.2024.1',
    },
    {
      bibkey: 'key2',
      title: 'Second, with comma',
      authors: '',
      year: 2023,
      venue: 'Proc. of X',
      url: 'https://x.org/a',
    },
  ]);
});
