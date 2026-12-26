import { tr } from '@/lib/i18n';
import type { Category, Domain, SettingsData, SettingsRow } from './schema';

/** There is one settings row per account; a fixed id keeps devices from creating two. */
export const SETTINGS_ID = '00000000-0000-4000-8000-000000000001';

type Names = Record<string, [fr: string, en: string]>;

const DOMAINS: Names = {
  university: ['Université', 'University'],
  private: ['Cours privés', 'Private lessons'],
  online: ['Cours en ligne', 'Online lessons'],
  research: ['Recherche PhD', 'PhD research'],
  freelance: ['Freelance', 'Freelance'],
  personal: ['Personnel', 'Personal'],
};
const INCOME: Names = {
  university: ['Vacations université', 'University teaching'],
  private: ['Cours privés', 'Private lessons'],
  online: ['Cours en ligne', 'Online lessons'],
  freelance: ['Freelance', 'Freelance'],
  grant: ['Bourse', 'Grant'],
  other: ['Autre', 'Other'],
};
const EXPENSES: Names = {
  food: ['Courses et repas', 'Groceries and meals'],
  transport: ['Transport', 'Transport'],
  bills: ['Factures', 'Bills'],
  housing: ['Logement', 'Housing'],
  research: ['Thèse et formation', 'Thesis and training'],
  work: ['Matériel et outils', 'Equipment and tools'],
  health: ['Santé', 'Health'],
  leisure: ['Loisirs et sorties', 'Leisure and outings'],
  other: ['Autre', 'Other'],
};
const COLORS: Record<string, Domain['color']> = {
  university: 'magenta',
  private: 'orange',
  online: 'aqua',
  research: 'violet',
  freelance: 'yellow',
  personal: 'green',
};

const categories = (names: Names): Category[] =>
  Object.entries(names).map(([id, name]) => ({ id, label: tr(...name), limit: null }));

export const DEFAULT_SETTINGS: SettingsData = {
  name: '',
  currency: 'DT',
  domains: Object.entries(DOMAINS).map(([id, name]) => ({ id, label: tr(...name), color: COLORS[id]! })),
  income_categories: categories(INCOME),
  expense_categories: categories(EXPENSES),
  research_goal_hours: 15,
  show_holidays: true,
  review_criteria: '',
  screensaver: 3,
  weight_goal: null,
  cycle_alert: false,
  reminders: null,
};

/** These domains drive automations (lessons, research timer), so they can be renamed but not removed. */
export const CORE_DOMAINS = ['university', 'private', 'online', 'research', 'personal'];

/** Names that were never changed follow the language of the device; the names chosen by hand stay as they are. */
function translated<T extends { id: string; label: string }>(items: T[], names: Names): T[] {
  return items.map((item) => {
    const name = names[item.id];
    return name?.includes(item.label) ? { ...item, label: tr(...name) } : item;
  });
}

export function readSettings(rows: SettingsRow[]): SettingsData {
  const row = rows.find((candidate) => candidate.id === SETTINGS_ID);
  const settings = { ...DEFAULT_SETTINGS, ...row?.data };
  return {
    ...settings,
    domains: translated(settings.domains, DOMAINS),
    income_categories: translated(settings.income_categories, INCOME),
    expense_categories: translated(settings.expense_categories, EXPENSES),
  };
}
