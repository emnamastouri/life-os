import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Domain, SettingsRow } from '@/data/schema';

/** The language is read when the app starts: load the modules again, on a device set to English. */
async function load() {
  vi.stubGlobal('document', {});
  vi.stubGlobal('localStorage', { getItem: (key: string) => (key === 'lifeos:lang' ? 'en' : null) });
  vi.resetModules();
  return {
    ...(await import('@/lib/i18n')),
    ...(await import('@/lib/dates')),
    ...(await import('@/lib/text')),
    ...(await import('@/lib/capture')),
    ...(await import('@/lib/timetable')),
    ...(await import('@/lib/holidays')),
    ...(await import('@/data/defaults')),
    ...(await import('@/lib/reminders')),
  };
}

let app: Awaited<ReturnType<typeof load>>;
beforeAll(async () => {
  app = await load();
});

/** A Thursday. */
const DAY = '2026-12-24';

describe('in English', () => {
  it('writes dates, countdowns and periods', () => {
    expect(app.lang).toBe('en');
    expect(app.longDay(DAY)).toMatch(/^Thursday,? 24 December$/);
    expect(app.period('2026-12-21', '2026-12-27')).toBe('21 to 27 December 2026');
    expect(['2026-12-24', '2026-12-25', '2026-12-23', '2026-12-28'].map((day) => app.relativeDay(day, DAY))).toEqual([
      'today',
      'tomorrow',
      'yesterday',
      'Monday',
    ]);
    expect(app.countdown('2026-12-27', DAY)).toBe('3 d left');
    expect(app.countdown('2026-12-22', DAY)).toBe('2 d late');
  });

  it('counts: only 1 is singular', () => {
    expect([0, 1, 2].map((n) => app.count(n, 'task'))).toEqual(['0 tasks', '1 task', '2 tasks']);
  });

  it('writes amounts with a point, and a space between thousands', () => {
    expect(app.money(1250.5, 'DT').replace(/\s/g, ' ')).toBe('1 250.5 DT');
    expect(app.parseAmount('1,250.5')).toBe(1250.5);
    expect(app.parseAmount('1.250,5')).toBe(1250.5);
    expect(app.parseAmount('45,5')).toBe(45.5);
  });

  it('names the holidays and the days of the week', () => {
    expect(app.holidayOn('2027-01-01')).toBe("New Year's Day");
    expect(app.WEEKDAY_NAMES[0]).toBe('Monday');
  });

  it('translates the names that were never changed, and only those', () => {
    const data = {
      ...app.DEFAULT_SETTINGS,
      domains: [
        { id: 'university', label: 'Université', color: 'magenta' },
        { id: 'private', label: 'Mes élèves', color: 'orange' },
      ] satisfies Domain[],
    };
    const rows = [{ id: app.SETTINGS_ID, data }] as unknown as SettingsRow[];
    expect(app.readSettings(rows).domains.map((domain) => domain.label)).toEqual(['University', 'Mes élèves']);
  });

  it('prepares the reminders', () => {
    const data = {
      events: [],
      tasks: [],
      milestones: [],
      bills: [{ title: 'Internet', due_date: '2026-12-27', status: 'pending' }],
      meetings: [{ date: '2026-12-25', people: 'A. B.' }],
    };
    expect(app.morningSummary(data as never, DAY)).toBe('Meeting tomorrow with A. B.\nBill Internet in 3 days');
  });
});

describe('capture in both languages', () => {
  const read = (text: string) => app.parseCapture(text, app.DEFAULT_SETTINGS.domains, DAY);

  it.each([
    ['Grade the papers friday 2pm-4pm !1 @univ #exam', 'Grade the papers', '2026-12-25', '14:00', '16:00'],
    ['Corriger les copies vendredi 14h-16h', 'Corriger les copies', '2026-12-25', '14:00', '16:00'],
    ['Call the bank tomorrow at 9:30', 'Call the bank', '2026-12-25', '09:30', null],
    ['Seminar on monday from 11 to 1pm', 'Seminar', '2026-12-28', '11:00', '13:00'],
    ['Lab 2-4pm next tuesday', 'Lab', '2026-12-29', '14:00', '16:00'],
    ['Lunch today 12pm', 'Lunch', '2026-12-24', '12:00', null],
    ['Send the draft in 2 weeks', 'Send the draft', '2027-01-07', null, null],
    ['Defence march 5th', 'Defence', '2027-03-05', null, null],
    ['Rent on the 1st of january 2027', 'Rent', '2027-01-01', null, null],
    ['Dentiste après-demain à 8h', 'Dentiste', '2026-12-26', '08:00', null],
    ['Read chapter 3 may be long', 'Read chapter 3 may be long', null, null, null],
    ['Buy 2 notebooks', 'Buy 2 notebooks', null, null, null],
  ])('%s', (text, title, date, start, end) => {
    const { title: t, date: d, start: s, end: e } = read(text);
    expect([t, d, s, e]).toEqual([title, date, start, end]);
  });

  it('finds the area by its name in either language', () => {
    expect(
      ['univ', 'fac', 'student', 'eleve', 'thesis', 'phd', 'perso', 'personal'].map((w) => read(`x @${w}`).domain),
    ).toEqual(['university', 'university', 'private', 'private', 'research', 'research', 'personal', 'personal']);
  });

  it('reads a timetable', () => {
    const lines =
      'Tuesday 8:30-10:00 Algorithms lab room B12\nMercredi\n10h15 - 11h45 TD labo salle B12\nFriday 2pm-4pm Networks (Lab 3)';
    expect(app.parseTimetable(lines).map((c) => [c.day, c.start, c.end, c.title, c.location])).toEqual([
      [2, '08:30', '10:00', 'Algorithms lab', 'Room B12'],
      [3, '10:15', '11:45', 'TD labo', 'Salle B12'],
      [5, '14:00', '16:00', 'Networks', 'Lab 3'],
    ]);
  });
});
