/**
 * The data model: one TypeScript type per table, plus a small runtime description of the columns.
 * The runtime part is used to fill default values and to clean imported files.
 * Any change here must also be made in supabase/schema.sql (tests/schema.test.ts checks that they match).
 */

/** Calendar day, "2026-12-24". */
export type Day = string;
/** Local wall-clock time, "14:30". */
export type Time = string;

export interface BaseRow {
  id: string;
  created_at: string;
  updated_at: string;
  deleted: boolean;
}

export type Repeat = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';

export interface EventRow extends BaseRow {
  title: string;
  domain: string;
  date: Day;
  /** Last day of an all-day event that lasts several days. */
  end_date: Day | null;
  all_day: boolean;
  start_time: Time | null;
  end_time: Time | null;
  location: string;
  url: string;
  notes: string;
  repeat: Repeat;
  repeat_until: Day | null;
  /** Days removed from a repeating event (holiday, cancelled class...). */
  exdates: Day[];
  student_id: string | null;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

/** 0 = none, 1 = high, 2 = medium, 3 = low. */
export type Priority = 0 | 1 | 2 | 3;

export interface TaskRow extends BaseRow {
  title: string;
  notes: string;
  status: 'inbox' | 'todo' | 'done';
  priority: Priority;
  due_date: Day | null;
  domain: string | null;
  tags: string[];
  subtasks: Subtask[];
  done_at: string | null;
}

export type MilestoneKind = 'milestone' | 'deliverable' | 'submission' | 'talk' | 'training' | 'admin';
export type MilestoneStatus =
  'todo' | 'doing' | 'submitted' | 'revision' | 'accepted' | 'rejected' | 'done' | 'dropped';

export interface MilestoneRow extends BaseRow {
  title: string;
  kind: MilestoneKind;
  /** Conference, journal, laboratory... */
  venue: string;
  due_date: Day | null;
  status: MilestoneStatus;
  /** For a submission: when it was sent, and when the answer came. */
  submitted_on: Day | null;
  decision_on: Day | null;
  url: string;
  notes: string;
  done_at: string | null;
}

export type PaperStatus = 'to_read' | 'reading' | 'to_summarize' | 'done';

/** Where a reference stands in the systematic review (PRISMA). "none": it is only on the reading list. */
export type ReviewStage =
  'none' | 'to_screen' | 'excluded_title' | 'to_assess' | 'excluded_full' | 'included' | 'duplicate';

export interface PaperNote {
  question: string;
  method: string;
  results: string;
  limits: string;
  use: string;
}

export interface PaperRow extends BaseRow {
  title: string;
  authors: string;
  year: number | null;
  venue: string;
  url: string;
  bibkey: string;
  status: PaperStatus;
  priority: Priority;
  tags: string[];
  note: PaperNote;
  read_on: Day | null;
  review: ReviewStage;
  /** Why it was excluded. */
  review_reason: string;
  /** The database it comes from: Scopus, IEEE Xplore... */
  source: string;
}

export type ResearchActivity = 'reading' | 'writing' | 'experiment' | 'analysis' | 'meeting' | 'other';

export interface ResearchSessionRow extends BaseRow {
  date: Day;
  minutes: number;
  activity: ResearchActivity;
  note: string;
}

export interface MeetingAction {
  id: string;
  title: string;
  due: Day | null;
}

export interface MeetingRow extends BaseRow {
  date: Day;
  people: string;
  /** What to bring up. */
  agenda: string;
  /** What was said and decided. */
  decisions: string;
  /** Each action is also a task: its id comes from the meeting and the action (see actions.ts). */
  actions: MeetingAction[];
}

export type SectionStatus = 'todo' | 'draft' | 'review' | 'done';

/** A part of the thesis or of an article being written. */
export interface SectionRow extends BaseRow {
  chapter: string;
  title: string;
  status: SectionStatus;
  words: number;
  target: number | null;
  notes: string;
}

export type ExperimentStatus = 'planned' | 'running' | 'done' | 'dropped';

export interface ExperimentRow extends BaseRow {
  title: string;
  date: Day;
  status: ExperimentStatus;
  hypothesis: string;
  setup: string;
  result: string;
  conclusion: string;
  tags: string[];
  url: string;
}

export interface StudentRow extends BaseRow {
  /** A pupil, a group, or an institution that pays teaching hours. */
  name: string;
  kind: 'private' | 'online' | 'institution';
  subject: string;
  level: string;
  /** The usual rate, when there is one. */
  rate: number | null;
  rate_unit: 'hour' | 'session';
  contact: string;
  notes: string;
  active: boolean;
  /** Usual rhythm, typed before the periods existed: it only fills the first one (see PayPeriodRow). */
  pay_weeks: number | null;
  week_days: number[];
  day_lessons: number;
}

/**
 * Days worked for an institution and paid together. The checked days are its lessons and the sums received are
 * transactions, so nothing is counted twice (see lib/periods.ts).
 */
export interface PayPeriodRow extends BaseRow {
  student_id: string;
  start_on: Day;
  /** When the payment is expected. Missed days may push it back. */
  due_on: Day;
  /** Days to work before the payment. */
  days: number;
  /** Days worked in a full week, 1 = Monday. */
  week_days: number[];
  /** Lessons on each day, and the length of one. */
  day_lessons: number;
  minutes: number;
  /** The whole payment, or null while it is not known. */
  amount: number | null;
  notes: string;
}

/** What was done: only lessons count towards a paid period (see lib/periods.ts). */
export type WorkKind = 'lesson' | 'exam' | 'online';

export interface LessonRow extends BaseRow {
  student_id: string;
  kind: WorkKind;
  date: Day;
  minutes: number;
  subject: string;
  place: string;
  /** Null while it is not known (the person pays a sum after a few lessons), 0 for a free lesson. */
  amount: number | null;
  /** What was done. */
  topic: string;
  /** What to prepare for the next lesson. */
  next_step: string;
  /** Calendar event that this lesson comes from. */
  event_id: string | null;
  paid_on: Day | null;
  transaction_id: string | null;
}

export interface TransactionRow extends BaseRow {
  date: Day;
  kind: 'income' | 'expense';
  amount: number;
  category: string;
  label: string;
  bill_id: string | null;
  /** Who paid, for a sum received for lessons. */
  student_id: string | null;
  /** The period it pays for, in part or in full. */
  period_id: string | null;
}

export type BillRepeat = 'none' | 'monthly' | 'quarterly' | 'yearly';

export interface BillRow extends BaseRow {
  title: string;
  amount: number;
  due_date: Day;
  repeat: BillRepeat;
  /** Day of the month of the first due date, so that "the 31st" survives February. */
  anchor_day: number;
  category: string;
  status: 'pending' | 'paid';
  paid_on: Day | null;
  /** The bill created for the next period when this one was paid. */
  next_id: string | null;
  notes: string;
}

/** Something to save for: a wish, an event, or anything else. */
export interface SavingsGoalRow extends BaseRow {
  title: string;
  /** Null when there is no precise sum to reach. */
  target: number | null;
  target_date: Day | null;
  wish_id: string | null;
  /** The date then follows the event (see goalDate in lib/savings.ts). */
  event_id: string | null;
  status: 'open' | 'done';
  done_on: Day | null;
  notes: string;
}

/** Money set aside for a goal, or taken back when negative. It is neither an income nor an expense. */
export interface SavingsMoveRow extends BaseRow {
  goal_id: string;
  date: Day;
  amount: number;
  note: string;
}

export interface WishRow extends BaseRow {
  title: string;
  kind: 'buy' | 'do' | 'goal';
  price: number | null;
  url: string;
  priority: Priority;
  target_date: Day | null;
  status: 'open' | 'done';
  done_on: Day | null;
  notes: string;
}

export interface MediaRow extends BaseRow {
  title: string;
  kind: 'movie' | 'series';
  status: 'to_watch' | 'watching' | 'watched';
  platform: string;
  genre: string;
  season: number | null;
  episode: number | null;
  /** 1 to 5, or null when not rated. */
  rating: number | null;
  watched_on: Day | null;
  comment: string;
}

/** Backgrounds of the cards without an image: white text stays readable on all of them (see index.css). */
export const VISION_LOOKS = ['rose', 'plum', 'coral', 'olive', 'sea', 'night'] as const;
export type VisionLook = (typeof VISION_LOOKS)[number];

/** Something the person wants to live, make or become: an image, some words, or both. */
export interface VisionRow extends BaseRow {
  words: string;
  why: string;
  /** The image itself, reduced and written as a data address (see lib/images.ts). Empty for words only. */
  image: string;
  look: VisionLook;
  /** Shown first on the board. */
  pinned: boolean;
  done_on: Day | null;
}

/** One period. The end stays null until it is noted. */
export interface CycleRow extends BaseRow {
  start_on: Day;
  end_on: Day | null;
  notes: string;
}

export const SYMPTOMS = [
  'cramps',
  'tired',
  'headache',
  'back',
  'bloating',
  'breasts',
  'skin',
  'mood',
  'cravings',
  'sleep',
] as const;
export type Symptom = (typeof SYMPTOMS)[number];

/** What was noted about one day. There is one row per day at most: its id comes from the date. */
export interface HealthDayRow extends BaseRow {
  date: Day;
  /** Kilograms. */
  weight: number | null;
  /** 0 when not noted, then light, medium, heavy. */
  flow: 0 | 1 | 2 | 3;
  symptoms: Symptom[];
  notes: string;
}

export interface WeightGoal {
  start: number;
  goal: number;
  since: Day;
  /** Centimetres, only used to check that the goal stays healthy. */
  height: number | null;
}

export interface ReviewRow extends BaseRow {
  /** Monday of the week under review. */
  week_start: Day;
  wins: string;
  blockers: string;
  focus: string;
}

export interface Domain {
  id: string;
  label: string;
  color: ColorName;
}

export interface Category {
  id: string;
  label: string;
  /** Monthly ceiling, for expenses only. */
  limit: number | null;
}

/** Notifications sent to the phone when the app is closed. */
export interface ReminderSettings {
  /** Time of the morning summary, or null for none. */
  morning: Time | null;
  /** Minutes before each timed event, or null for none. */
  before: number | null;
}

export interface SettingsData {
  name: string;
  currency: string;
  domains: Domain[];
  income_categories: Category[];
  expense_categories: Category[];
  research_goal_hours: number;
  show_holidays: boolean;
  /** Inclusion and exclusion criteria of the systematic review. */
  review_criteria: string;
  /** Minutes without any gesture before the vision board fills the screen. Null for never. */
  screensaver: number | null;
  weight_goal: WeightGoal | null;
  /** Announce the next period in Today and in the morning reminder. Off unless asked for: others may see them. */
  cycle_alert: boolean;
  reminders: ReminderSettings | null;
}

export interface SettingsRow extends BaseRow {
  data: Partial<SettingsData>;
}

export interface Tables {
  events: EventRow;
  tasks: TaskRow;
  milestones: MilestoneRow;
  papers: PaperRow;
  research_sessions: ResearchSessionRow;
  meetings: MeetingRow;
  sections: SectionRow;
  experiments: ExperimentRow;
  students: StudentRow;
  lessons: LessonRow;
  pay_periods: PayPeriodRow;
  transactions: TransactionRow;
  bills: BillRow;
  savings_goals: SavingsGoalRow;
  savings_moves: SavingsMoveRow;
  wishes: WishRow;
  media: MediaRow;
  visions: VisionRow;
  cycles: CycleRow;
  health_days: HealthDayRow;
  reviews: ReviewRow;
  settings: SettingsRow;
}

export type TableName = keyof Tables;
export type AnyRow = Tables[TableName];
export type Fields<T extends TableName> = Omit<Tables[T], keyof BaseRow>;

export const COLORS = ['blue', 'orange', 'aqua', 'yellow', 'magenta', 'green', 'violet', 'red'] as const;
export type ColorName = (typeof COLORS)[number];

type FieldSpec =
  | { type: 'text' | 'bool' | 'day' | 'time' | 'stamp' | 'uuid' | 'image'; nullable?: boolean; default: unknown }
  | { type: 'num' | 'int'; min?: number; max?: number; nullable?: boolean; default: unknown }
  | { type: 'enum'; values: readonly (string | number)[]; default: unknown }
  | { type: 'list' | 'object'; default: unknown };

const text = (value = ''): FieldSpec => ({ type: 'text', default: value });
const textOrNull: FieldSpec = { type: 'text', nullable: true, default: null };
const money = (value: number): FieldSpec => ({ type: 'num', min: 0, default: value });
const signedMoney: FieldSpec = { type: 'num', default: 0 };
const moneyOrNull: FieldSpec = { type: 'num', min: 0, nullable: true, default: null };
const int = (value: number, min = 0, max = 100_000): FieldSpec => ({ type: 'int', min, max, default: value });
const intOrNull = (min = 0, max = 100_000): FieldSpec => ({ type: 'int', min, max, nullable: true, default: null });
const bool = (value: boolean): FieldSpec => ({ type: 'bool', default: value });
/** Required day: null here means "today" is filled in by blankRow. */
const day: FieldSpec = { type: 'day', default: null };
const dayOrNull: FieldSpec = { type: 'day', nullable: true, default: null };
const timeOrNull: FieldSpec = { type: 'time', nullable: true, default: null };
const stampOrNull: FieldSpec = { type: 'stamp', nullable: true, default: null };
const uuid: FieldSpec = { type: 'uuid', default: '' };
const uuidOrNull: FieldSpec = { type: 'uuid', nullable: true, default: null };
const oneOf = (...values: (string | number)[]): FieldSpec => ({ type: 'enum', values, default: values[0] });
const list: FieldSpec = { type: 'list', default: [] };
const object = (value: object = {}): FieldSpec => ({ type: 'object', default: value });

export const EMPTY_NOTE: PaperNote = { question: '', method: '', results: '', limits: '', use: '' };

export const SPECS: { [T in TableName]: Record<keyof Fields<T>, FieldSpec> } = {
  settings: { data: object() },
  students: {
    name: text(),
    kind: oneOf('private', 'online', 'institution'),
    subject: text(),
    level: text(),
    rate: moneyOrNull,
    rate_unit: oneOf('hour', 'session'),
    contact: text(),
    notes: text(),
    active: bool(true),
    pay_weeks: intOrNull(1, 52),
    week_days: list,
    day_lessons: int(1, 1, 12),
  },
  events: {
    title: text(),
    domain: text('personal'),
    date: day,
    end_date: dayOrNull,
    all_day: bool(false),
    start_time: timeOrNull,
    end_time: timeOrNull,
    location: text(),
    url: text(),
    notes: text(),
    repeat: oneOf('none', 'daily', 'weekly', 'biweekly', 'monthly', 'yearly'),
    repeat_until: dayOrNull,
    exdates: list,
    student_id: uuidOrNull,
  },
  tasks: {
    title: text(),
    notes: text(),
    status: oneOf('inbox', 'todo', 'done'),
    priority: oneOf(0, 1, 2, 3),
    due_date: dayOrNull,
    domain: textOrNull,
    tags: list,
    subtasks: list,
    done_at: stampOrNull,
  },
  milestones: {
    title: text(),
    kind: oneOf('milestone', 'deliverable', 'submission', 'talk', 'training', 'admin'),
    venue: text(),
    due_date: dayOrNull,
    status: oneOf('todo', 'doing', 'submitted', 'revision', 'accepted', 'rejected', 'done', 'dropped'),
    submitted_on: dayOrNull,
    decision_on: dayOrNull,
    url: text(),
    notes: text(),
    done_at: stampOrNull,
  },
  papers: {
    title: text(),
    authors: text(),
    year: intOrNull(0, 9999),
    venue: text(),
    url: text(),
    bibkey: text(),
    status: oneOf('to_read', 'reading', 'to_summarize', 'done'),
    priority: oneOf(0, 1, 2, 3),
    tags: list,
    note: object(EMPTY_NOTE),
    read_on: dayOrNull,
    review: oneOf('none', 'to_screen', 'excluded_title', 'to_assess', 'excluded_full', 'included', 'duplicate'),
    review_reason: text(),
    source: text(),
  },
  research_sessions: {
    date: day,
    minutes: int(0),
    activity: oneOf('reading', 'writing', 'experiment', 'analysis', 'meeting', 'other'),
    note: text(),
  },
  meetings: { date: day, people: text(), agenda: text(), decisions: text(), actions: list },
  sections: {
    chapter: text(),
    title: text(),
    status: oneOf('todo', 'draft', 'review', 'done'),
    words: int(0),
    target: intOrNull(),
    notes: text(),
  },
  experiments: {
    title: text(),
    date: day,
    status: oneOf('planned', 'running', 'done', 'dropped'),
    hypothesis: text(),
    setup: text(),
    result: text(),
    conclusion: text(),
    tags: list,
    url: text(),
  },
  transactions: {
    date: day,
    kind: oneOf('expense', 'income'),
    amount: money(0),
    category: text('other'),
    label: text(),
    bill_id: uuidOrNull,
    student_id: uuidOrNull,
    period_id: uuidOrNull,
  },
  pay_periods: {
    student_id: uuid,
    start_on: day,
    due_on: day,
    days: int(20, 1, 366),
    week_days: list,
    day_lessons: int(1, 1, 12),
    minutes: int(60),
    amount: moneyOrNull,
    notes: text(),
  },
  lessons: {
    student_id: uuid,
    kind: oneOf('lesson', 'exam', 'online'),
    date: day,
    minutes: int(60),
    subject: text(),
    place: text(),
    amount: moneyOrNull,
    topic: text(),
    next_step: text(),
    event_id: uuidOrNull,
    paid_on: dayOrNull,
    transaction_id: uuidOrNull,
  },
  bills: {
    title: text(),
    amount: money(0),
    due_date: day,
    repeat: oneOf('none', 'monthly', 'quarterly', 'yearly'),
    anchor_day: int(1, 1, 31),
    category: text('bills'),
    status: oneOf('pending', 'paid'),
    paid_on: dayOrNull,
    next_id: uuidOrNull,
    notes: text(),
  },
  savings_goals: {
    title: text(),
    target: moneyOrNull,
    target_date: dayOrNull,
    wish_id: uuidOrNull,
    event_id: uuidOrNull,
    status: oneOf('open', 'done'),
    done_on: dayOrNull,
    notes: text(),
  },
  savings_moves: { goal_id: uuid, date: day, amount: signedMoney, note: text() },
  wishes: {
    title: text(),
    kind: oneOf('buy', 'do', 'goal'),
    price: moneyOrNull,
    url: text(),
    priority: oneOf(0, 1, 2, 3),
    target_date: dayOrNull,
    status: oneOf('open', 'done'),
    done_on: dayOrNull,
    notes: text(),
  },
  media: {
    title: text(),
    kind: oneOf('movie', 'series'),
    status: oneOf('to_watch', 'watching', 'watched'),
    platform: text(),
    genre: text(),
    season: intOrNull(),
    episode: intOrNull(),
    rating: intOrNull(1, 5),
    watched_on: dayOrNull,
    comment: text(),
  },
  visions: {
    words: text(),
    why: text(),
    image: { type: 'image', default: '' },
    look: oneOf(...VISION_LOOKS),
    pinned: bool(false),
    done_on: dayOrNull,
  },
  cycles: { start_on: day, end_on: dayOrNull, notes: text() },
  health_days: {
    date: day,
    weight: { type: 'num', min: 20, max: 400, nullable: true, default: null },
    flow: oneOf(0, 1, 2, 3),
    symptoms: list,
    notes: text(),
  },
  reviews: { week_start: day, wins: text(), blockers: text(), focus: text() },
};

export const TABLES = Object.keys(SPECS) as TableName[];

/** The same limit as in schema.sql. Images are written well below it. */
export const MAX_IMAGE = 700_000;
const IMAGE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/;
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRealDay(value: string): boolean {
  if (!DAY.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDate() === d;
}

function isValid(spec: FieldSpec, value: unknown): boolean {
  if (value === null) return 'nullable' in spec && spec.nullable === true;
  switch (spec.type) {
    case 'text':
      return typeof value === 'string';
    case 'num':
    case 'int':
      return (
        typeof value === 'number' &&
        Number.isFinite(value) &&
        (spec.type === 'num' || Number.isInteger(value)) &&
        value >= (spec.min ?? -Infinity) &&
        value <= (spec.max ?? Infinity)
      );
    case 'image':
      return typeof value === 'string' && value.length <= MAX_IMAGE && (value === '' || IMAGE.test(value));
    case 'bool':
      return typeof value === 'boolean';
    case 'day':
      return typeof value === 'string' && isRealDay(value);
    case 'time':
      return typeof value === 'string' && TIME.test(value);
    case 'stamp':
      return typeof value === 'string' && !Number.isNaN(Date.parse(value));
    case 'uuid':
      return typeof value === 'string' && UUID.test(value);
    case 'enum':
      return spec.values.includes(value as string | number);
    case 'list':
      return Array.isArray(value);
    case 'object':
      return typeof value === 'object' && !Array.isArray(value);
  }
}

/** Default values of a table. `today` fills the required days. */
export function blankFields<T extends TableName>(table: T, today: Day): Fields<T> {
  const fields: Record<string, unknown> = {};
  for (const [key, spec] of Object.entries(SPECS[table]) as [string, FieldSpec][]) {
    const isRequiredDay = spec.type === 'day' && !spec.nullable;
    fields[key] = isRequiredDay ? today : structuredClone(spec.default);
  }
  return fields as Fields<T>;
}

/**
 * Turn an unknown value (imported file, server answer) into a valid row, or null when it cannot be one.
 * Unknown columns are dropped and invalid optional values fall back to their default.
 */
export function cleanRow<T extends TableName>(table: T, value: unknown): Tables[T] | null {
  if (typeof value !== 'object' || value === null) return null;
  const input = value as Record<string, unknown>;
  if (typeof input.id !== 'string' || !UUID.test(input.id)) return null;
  const stamp = (candidate: unknown, fallback: string): string =>
    typeof candidate === 'string' && !Number.isNaN(Date.parse(candidate)) ? candidate : fallback;
  const updated = stamp(input.updated_at, new Date(0).toISOString());
  const row: Record<string, unknown> = {
    id: input.id.toLowerCase(),
    created_at: stamp(input.created_at, updated),
    updated_at: updated,
    deleted: input.deleted === true,
  };
  for (const [key, spec] of Object.entries(SPECS[table]) as [string, FieldSpec][]) {
    const candidate = input[key];
    if (candidate !== undefined && isValid(spec, candidate)) {
      row[key] = candidate;
      continue;
    }
    const isRequired = spec.type === 'uuid' && !spec.nullable;
    const isRequiredDay = spec.type === 'day' && !spec.nullable;
    if (isRequired || isRequiredDay) return null;
    row[key] = structuredClone(spec.default);
  }
  return row as unknown as Tables[T];
}
