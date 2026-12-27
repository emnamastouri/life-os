import type { Day, Domain, Priority, Time } from '@/data/schema';
import { addDays, daysInMonth, today, weekday } from './dates';
import { plain } from './text';

export interface Captured {
  title: string;
  date: Day | null;
  start: Time | null;
  end: Time | null;
  priority: Priority;
  domain: string | null;
  tags: string[];
}

/** Both languages are always understood, whatever the language of the app: people mix them. */
export const WEEKDAYS = [
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
  'dimanche',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];
const MONTHS = [
  'janvier',
  'fevrier',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'aout',
  'septembre',
  'octobre',
  'novembre',
  'decembre',
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const monthNumber = (name: string): number => (MONTHS.indexOf(name) % 12) + 1;
/** Short names accepted after "@", in addition to the label of the domain. */
const ALIASES: Record<string, string[]> = {
  university: ['universite', 'university', 'fac'],
  private: ['prive', 'private', 'eleve', 'student'],
  online: ['ligne', 'online'],
  research: ['phd', 'these', 'thesis', 'recherche', 'research', 'doctorat'],
  freelance: ['client'],
  personal: ['personnel', 'personal'],
};

const pad = (n: number): string => String(n).padStart(2, '0');

function makeDay(year: number, month: number, day: number): Day | null {
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Without a year, the next time this date comes. */
function upcoming(month: number, day: number, reference: Day): Day | null {
  const year = Number(reference.slice(0, 4));
  const candidate = makeDay(year, month, day);
  return candidate && candidate < reference ? makeDay(year + 1, month, day) : candidate;
}

function makeTime(hours: string, minutes?: string): Time | null {
  const h = Number(hours);
  const m = Number(minutes || 0);
  return h < 24 && m < 60 ? `${pad(h)}:${pad(m)}` : null;
}

/** "2pm", "12am". */
function makeTime12(hours: string, minutes: string | undefined, half: string): Time | null {
  const h = Number(hours);
  return h < 1 || h > 12 ? null : makeTime(String((h % 12) + (half === 'pm' ? 12 : 0)), minutes);
}

/**
 * Understand a line such as "Corriger les copies vendredi 14h-16h !1 @univ #examen",
 * or "Grade the papers friday 2-4pm !1 @univ #exam".
 * What is recognised is removed from the title; everything else stays as typed.
 */
export function parseCapture(input: string, domains: Domain[], reference: Day = today()): Captured {
  const result: Captured = {
    title: '',
    date: null,
    start: null,
    end: null,
    priority: 0,
    domain: null,
    tags: [],
  };
  let rest = ` ${input.replace(/\s+/g, ' ').trim()} `;

  /** Try a pattern on the accent-free text, and cut it from the original when `use` accepts it. */
  const take = (pattern: RegExp, use: (match: RegExpMatchArray) => boolean): void => {
    const simplified = [...rest].map((char) => plainChar(char)).join('');
    const match = simplified.match(pattern);
    if (match?.index === undefined || !use(match)) return;
    const chars = [...rest];
    rest = `${chars.slice(0, match.index).join('')} ${chars.slice(match.index + match[0].length).join('')}`;
  };

  // A link may contain "#", "@" or digits: put it aside.
  const links: string[] = [];
  rest = rest.replace(/https?:\/\/\S+/g, (link) => `\u0001${links.push(link) - 1}\u0001`);

  rest = rest.replace(/ #([\p{L}\p{M}\p{N}_-]+)(?= )/gu, (_, tag: string) => {
    if (!result.tags.includes(tag)) result.tags.push(tag);
    return '';
  });

  rest = rest.replace(/ @([\p{L}\p{M}\p{N}_-]+)(?= )/gu, (whole, word: string) => {
    const wanted = plain(word);
    const domain = domains.find(
      ({ id, label }) =>
        plain(label).replace(/\s+/g, '').includes(wanted) || ALIASES[id]?.some((alias) => alias.startsWith(wanted)),
    );
    if (!domain) return whole;
    result.domain = domain.id;
    return '';
  });

  take(/ !([123])(?= )/, (m) => {
    result.priority = Number(m[1]) as Priority;
    return true;
  });
  take(/ (!!|urgent)(?= )/, () => {
    if (result.priority === 0) result.priority = 1;
    return true;
  });

  const setDate = (day: Day | null): boolean => {
    if (!day || result.date) return false;
    result.date = day;
    return true;
  };
  take(/ (?:le |on )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?= )/, (m) =>
    setDate(m[3] ? makeDay(Number(m[3]), Number(m[2]), Number(m[1])) : upcoming(Number(m[2]), Number(m[1]), reference)),
  );
  const setMonthDay = (name: string, day: string, year?: string): boolean => {
    const month = monthNumber(name);
    return setDate(year ? makeDay(Number(year), month, Number(day)) : upcoming(month, Number(day), reference));
  };
  take(
    new RegExp(
      ` (?:le |on )?(?:the )?(\\d{1,2})(?:er|st|nd|rd|th)? (?:of )?(${MONTHS.join('|')})(?: (\\d{4}))?(?= )(?! be )`,
    ),
    (m) => setMonthDay(m[2]!, m[1]!, m[3]),
  );
  take(new RegExp(` (?:on )?(${MONTHS.join('|')}) (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?(?= )`), (m) =>
    setMonthDay(m[1]!, m[2]!, m[3]),
  );
  take(/ (?:apres[- ]demain|(?:the )?day after tomorrow)(?= )/, () => setDate(addDays(reference, 2)));
  take(/ (?:demain|tomorrow)(?= )/, () => setDate(addDays(reference, 1)));
  take(/ (?:aujourd'hui|ce soir|today|tonight|this evening)(?= )/, () => setDate(reference));
  take(/ (?:dans|in) (\d{1,3}) (jours?|semaines?|days?|weeks?)(?= )/, (m) =>
    setDate(addDays(reference, Number(m[1]) * (/^[sw]/.test(m[2]!) ? 7 : 1))),
  );
  take(new RegExp(` (?:on |next |this )?(${WEEKDAYS.join('|')})(?: prochaine?)?(?= )`), (m) => {
    const gap = ((WEEKDAYS.indexOf(m[1]!) % 7) + 1 - weekday(reference) + 7) % 7;
    return setDate(addDays(reference, gap === 0 ? 7 : gap));
  });

  // "2pm-4pm", "2-4pm", "from 11 to 1pm": without its own am or pm, the start borrows the one of the end.
  take(/ (?:from )?(\d{1,2})(?::(\d{2}))? ?(am|pm)? ?(?:-|–|to) ?(\d{1,2})(?::(\d{2}))? ?(am|pm)(?= )/, (m) => {
    const end = makeTime12(m[4]!, m[5], m[6]!);
    let start = makeTime12(m[1]!, m[2], m[3] ?? m[6]!);
    if (start && end && !m[3] && start >= end) start = makeTime12(m[1]!, m[2], 'am');
    if (!start || !end || end <= start) return false;
    result.start = start;
    result.end = end;
    return true;
  });
  take(/ (?:at |a )?(\d{1,2})(?::(\d{2}))? ?(am|pm)(?= )/, (m) => {
    if (result.start) return false;
    result.start = makeTime12(m[1]!, m[2], m[3]!);
    return result.start !== null;
  });

  const HOUR = '(\\d{1,2})(?:h|:)(\\d{2})?';
  take(new RegExp(` (?:de |from )?${HOUR} ?(?:-|–|a|to) ?${HOUR}(?= )`), (m) => {
    if (result.start) return false;
    const start = makeTime(m[1]!, m[2]);
    const end = makeTime(m[3]!, m[4]);
    if (!start || !end || end <= start) return false;
    result.start = start;
    result.end = end;
    return true;
  });
  take(new RegExp(` (?:a |at )?${HOUR}(?= )`), (m) => {
    if (result.start) return false;
    result.start = makeTime(m[1]!, m[2]);
    return result.start !== null;
  });

  result.title = rest
    .replace(/\u0001(\d+)\u0001/g, (_, index: string) => links[Number(index)] ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return result;
}

/** One character in, one character out, so that positions stay aligned with the original text. */
function plainChar(char: string): string {
  const simple = char
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (simple === '’') return "'";
  return simple.length === 1 ? simple : char.length === 1 ? char : '\u0002';
}
