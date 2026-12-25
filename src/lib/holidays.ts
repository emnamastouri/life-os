import type { Day } from '@/data/schema';
import { fromDay } from './dates';
import { tr } from './i18n';

/** Tunisian public holidays with a fixed date (month-day). */
const FIXED: Record<string, string> = {
  '01-01': tr("Jour de l'an", "New Year's Day"),
  '03-20': tr("Fête de l'indépendance", 'Independence Day'),
  '04-09': tr('Journée des martyrs', "Martyrs' Day"),
  '05-01': tr('Fête du travail', 'Labour Day'),
  '07-25': tr('Fête de la République', 'Republic Day'),
  '08-13': tr('Fête de la femme', "Women's Day"),
  '10-15': tr("Fête de l'évacuation", 'Evacuation Day'),
  '12-17': tr('Fête de la révolution', 'Revolution Day'),
};

/** Religious holidays (Hijri month-day). The real date depends on the moon: it may move by a day or two. */
const HIJRI: Record<string, string> = {
  '1-1': tr('Nouvel an hégirien', 'Islamic New Year'),
  '3-12': tr('Mouled', 'Mawlid'),
  '10-1': tr('Aïd el-Fitr', 'Eid al-Fitr'),
  '10-2': tr('Aïd el-Fitr', 'Eid al-Fitr'),
  '12-10': tr('Aïd el-Idha', 'Eid al-Adha'),
  '12-11': tr('Aïd el-Idha', 'Eid al-Adha'),
};

let hijri: Intl.DateTimeFormat | null = null;
try {
  hijri = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { month: 'numeric', day: 'numeric' });
} catch {
  hijri = null;
}

/** The holidays whose date is certain. */
export const isFixedHoliday = (day: Day): boolean => day.slice(5) in FIXED;

export function holidayOn(day: Day): string | null {
  const fixed = FIXED[day.slice(5)];
  if (fixed) return fixed;
  if (!hijri) return null;
  const parts = hijri.formatToParts(fromDay(day));
  const read = (type: string): number => Number(parts.find((part) => part.type === type)?.value);
  const name = HIJRI[`${read('month')}-${read('day')}`];
  return name ? tr(`${name} (date à confirmer)`, `${name} (date to be confirmed)`) : null;
}
