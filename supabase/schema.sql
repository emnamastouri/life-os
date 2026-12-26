-- Life OS: database schema for Supabase.
--
-- How to use: Supabase dashboard > SQL Editor > New query > paste this whole file > Run.
-- The script can be run again without losing data.
--
-- Security model
--   * Every table has Row Level Security, with one rule: a signed-in user reads and writes only their own rows.
--   * Visitors who are not signed in ("anon") have no access to these tables at all.
--   * One exception, off by default: the automatic archive, at the end of this file.
--
-- Sync model
--   * `updated_at` is set by the device that made the change. The most recent change wins.
--   * `synced_at` is set by the server. Devices ask for "everything that changed since my last sync".
--   * Rows are never removed by the app: `deleted` is set to true, so that the other devices learn about it.
--   * Links between tables (student_id, bill_id...) are deliberately not foreign keys: a device that comes back
--     online may send a row before the row it points to.

begin;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.settings (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  data        jsonb       not null default '{}',
  primary key (user_id, id)
);

create table if not exists public.students (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  name        text        not null default '',
  kind        text        not null default 'private' check (kind in ('private', 'online', 'institution')),
  subject     text        not null default '',
  level       text        not null default '',
  rate        numeric(12, 3),
  rate_unit   text        not null default 'hour' check (rate_unit in ('hour', 'session')),
  contact     text        not null default '',
  notes       text        not null default '',
  active      boolean     not null default true,
  -- Usual rhythm, typed before the periods existed (see pay_periods): weeks, days of the week, lessons a day.
  pay_weeks   smallint    check (pay_weeks between 1 and 52),
  week_days   jsonb       not null default '[]',
  day_lessons smallint    not null default 1 check (day_lessons between 1 and 12),
  primary key (user_id, id)
);

create table if not exists public.events (
  user_id      uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id           uuid        not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  synced_at    timestamptz not null default now(),
  deleted      boolean     not null default false,
  title        text        not null default '',
  domain       text        not null default 'personal',
  date         date        not null,
  end_date     date,
  all_day      boolean     not null default false,
  -- Local wall-clock times ("08:30"): a class stays at 08:30 whatever the time zone of the device.
  start_time   text        check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time     text        check (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  location     text        not null default '',
  url          text        not null default '',
  notes        text        not null default '',
  repeat       text        not null default 'none'
               check (repeat in ('none', 'daily', 'weekly', 'biweekly', 'monthly', 'yearly')),
  repeat_until date,
  exdates      jsonb       not null default '[]',
  student_id   uuid,
  primary key (user_id, id)
);

create table if not exists public.tasks (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  title       text        not null default '',
  notes       text        not null default '',
  status      text        not null default 'inbox' check (status in ('inbox', 'todo', 'done')),
  priority    smallint    not null default 0 check (priority between 0 and 3),
  due_date    date,
  domain      text,
  tags        jsonb       not null default '[]',
  subtasks    jsonb       not null default '[]',
  done_at     timestamptz,
  primary key (user_id, id)
);

create table if not exists public.milestones (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  title       text        not null default '',
  kind        text        not null default 'milestone'
              check (kind in ('milestone', 'deliverable', 'submission', 'talk', 'training', 'admin')),
  venue       text        not null default '',
  due_date    date,
  status      text        not null default 'todo'
              check (status in ('todo', 'doing', 'submitted', 'revision', 'accepted', 'rejected', 'done', 'dropped')),
  submitted_on date,
  decision_on date,
  url         text        not null default '',
  notes       text        not null default '',
  done_at     timestamptz,
  primary key (user_id, id)
);

create table if not exists public.papers (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  title       text        not null default '',
  authors     text        not null default '',
  year        integer,
  venue       text        not null default '',
  url         text        not null default '',
  bibkey      text        not null default '',
  status      text        not null default 'to_read'
              check (status in ('to_read', 'reading', 'to_summarize', 'done')),
  priority    smallint    not null default 0 check (priority between 0 and 3),
  tags        jsonb       not null default '[]',
  note        jsonb       not null default '{}',
  read_on     date,
  -- Systematic review (PRISMA): stage, reason of an exclusion, and the database it comes from.
  review      text        not null default 'none'
              check (review in ('none', 'to_screen', 'excluded_title', 'to_assess', 'excluded_full', 'included', 'duplicate')),
  review_reason text      not null default '',
  source      text        not null default '',
  primary key (user_id, id)
);

create table if not exists public.research_sessions (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  date        date        not null,
  minutes     integer     not null default 0 check (minutes >= 0),
  activity    text        not null default 'reading'
              check (activity in ('reading', 'writing', 'experiment', 'analysis', 'meeting', 'other')),
  note        text        not null default '',
  primary key (user_id, id)
);

create table if not exists public.meetings (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  date        date        not null,
  people      text        not null default '',
  agenda      text        not null default '',
  decisions   text        not null default '',
  actions     jsonb       not null default '[]',
  primary key (user_id, id)
);

create table if not exists public.sections (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  chapter     text        not null default '',
  title       text        not null default '',
  status      text        not null default 'todo' check (status in ('todo', 'draft', 'review', 'done')),
  words       integer     not null default 0 check (words >= 0),
  target      integer     check (target >= 0),
  notes       text        not null default '',
  primary key (user_id, id)
);

create table if not exists public.experiments (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  title       text        not null default '',
  date        date        not null,
  status      text        not null default 'planned' check (status in ('planned', 'running', 'done', 'dropped')),
  hypothesis  text        not null default '',
  setup       text        not null default '',
  result      text        not null default '',
  conclusion  text        not null default '',
  tags        jsonb       not null default '[]',
  url         text        not null default '',
  primary key (user_id, id)
);

create table if not exists public.transactions (
  user_id     uuid           not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid           not null,
  created_at  timestamptz    not null default now(),
  updated_at  timestamptz    not null default now(),
  synced_at   timestamptz    not null default now(),
  deleted     boolean        not null default false,
  date        date           not null,
  kind        text           not null default 'expense' check (kind in ('income', 'expense')),
  amount      numeric(12, 3) not null default 0 check (amount >= 0),
  category    text           not null default 'other',
  label       text           not null default '',
  bill_id     uuid,
  student_id  uuid,
  period_id   uuid,
  primary key (user_id, id)
);

-- Days worked for an institution and paid together. The checked days are lessons, the sums received are transactions.
create table if not exists public.pay_periods (
  user_id     uuid           not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid           not null,
  created_at  timestamptz    not null default now(),
  updated_at  timestamptz    not null default now(),
  synced_at   timestamptz    not null default now(),
  deleted     boolean        not null default false,
  student_id  uuid           not null,
  start_on    date           not null,
  due_on      date           not null,
  days        smallint       not null default 20 check (days between 1 and 366),
  week_days   jsonb          not null default '[]',
  day_lessons smallint       not null default 1 check (day_lessons between 1 and 12),
  minutes     integer        not null default 60 check (minutes >= 0),
  amount      numeric(12, 3) check (amount >= 0),
  notes       text           not null default '',
  primary key (user_id, id)
);

create table if not exists public.lessons (
  user_id        uuid           not null default auth.uid() references auth.users (id) on delete cascade,
  id             uuid           not null,
  created_at     timestamptz    not null default now(),
  updated_at     timestamptz    not null default now(),
  synced_at      timestamptz    not null default now(),
  deleted        boolean        not null default false,
  student_id     uuid           not null,
  kind           text           not null default 'lesson' check (kind in ('lesson', 'exam', 'online')),
  date           date           not null,
  minutes        integer        not null default 60 check (minutes >= 0),
  subject        text           not null default '',
  place          text           not null default '',
  -- Empty while the amount is not known: a sum often pays several lessons at once.
  amount         numeric(12, 3) check (amount >= 0),
  topic          text           not null default '',
  next_step      text           not null default '',
  event_id       uuid,
  paid_on        date,
  transaction_id uuid,
  primary key (user_id, id)
);

create table if not exists public.bills (
  user_id     uuid           not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid           not null,
  created_at  timestamptz    not null default now(),
  updated_at  timestamptz    not null default now(),
  synced_at   timestamptz    not null default now(),
  deleted     boolean        not null default false,
  title       text           not null default '',
  amount      numeric(12, 3) not null default 0 check (amount >= 0),
  due_date    date           not null,
  repeat      text           not null default 'none'
              check (repeat in ('none', 'monthly', 'quarterly', 'yearly')),
  anchor_day  smallint       not null default 1 check (anchor_day between 1 and 31),
  category    text           not null default 'bills',
  status      text           not null default 'pending' check (status in ('pending', 'paid')),
  paid_on     date,
  next_id     uuid,
  notes       text           not null default '',
  primary key (user_id, id)
);

create table if not exists public.savings_goals (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  title       text        not null default '',
  target      numeric(12, 3) check (target >= 0),
  target_date date,
  wish_id     uuid,
  event_id    uuid,
  status      text        not null default 'open' check (status in ('open', 'done')),
  done_on     date,
  notes       text        not null default '',
  primary key (user_id, id)
);

-- Money set aside (positive) or taken back (negative).
create table if not exists public.savings_moves (
  user_id     uuid           not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid           not null,
  created_at  timestamptz    not null default now(),
  updated_at  timestamptz    not null default now(),
  synced_at   timestamptz    not null default now(),
  deleted     boolean        not null default false,
  goal_id     uuid           not null,
  date        date           not null,
  amount      numeric(12, 3) not null default 0,
  note        text           not null default '',
  primary key (user_id, id)
);

create table if not exists public.wishes (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  title       text        not null default '',
  kind        text        not null default 'buy' check (kind in ('buy', 'do', 'goal')),
  price       numeric(12, 3),
  url         text        not null default '',
  priority    smallint    not null default 0 check (priority between 0 and 3),
  target_date date,
  status      text        not null default 'open' check (status in ('open', 'done')),
  done_on     date,
  notes       text        not null default '',
  primary key (user_id, id)
);

create table if not exists public.media (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  title       text        not null default '',
  kind        text        not null default 'movie' check (kind in ('movie', 'series')),
  status      text        not null default 'to_watch' check (status in ('to_watch', 'watching', 'watched')),
  platform    text        not null default '',
  genre       text        not null default '',
  season      integer,
  episode     integer,
  rating      smallint    check (rating between 1 and 5),
  watched_on  date,
  comment     text        not null default '',
  primary key (user_id, id)
);

-- Vision board. The image is stored reduced, as text: it works offline and is part of the exports and of the archive.
create table if not exists public.visions (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  words       text        not null default '',
  why         text        not null default '',
  image       text        not null default '' check (length(image) <= 700000 and (image = '' or image like 'data:image/%')),
  look        text        not null default 'rose' check (look in ('rose', 'plum', 'coral', 'olive', 'sea', 'night')),
  pinned      boolean     not null default false,
  done_on     date,
  primary key (user_id, id)
);

-- Health: one row per period, and one row per day for the weight and the symptoms.
create table if not exists public.cycles (
  user_id     uuid          not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid          not null,
  created_at  timestamptz   not null default now(),
  updated_at  timestamptz   not null default now(),
  synced_at   timestamptz   not null default now(),
  deleted     boolean       not null default false,
  start_on    date          not null,
  end_on      date,
  notes       text          not null default '',
  primary key (user_id, id)
);

create table if not exists public.health_days (
  user_id     uuid          not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid          not null,
  created_at  timestamptz   not null default now(),
  updated_at  timestamptz   not null default now(),
  synced_at   timestamptz   not null default now(),
  deleted     boolean       not null default false,
  date        date          not null,
  weight      numeric(5, 2) check (weight between 20 and 400),
  flow        smallint      not null default 0 check (flow between 0 and 3),
  symptoms    jsonb         not null default '[]',
  notes       text          not null default '',
  primary key (user_id, id)
);

create table if not exists public.reviews (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id          uuid        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  synced_at   timestamptz not null default now(),
  deleted     boolean     not null default false,
  week_start  date        not null,
  wins        text        not null default '',
  blockers    text        not null default '',
  focus       text        not null default '',
  primary key (user_id, id)
);

-- ---------------------------------------------------------------------------
-- Upgrades: what "create table if not exists" does not change in a database created with an older version
-- ---------------------------------------------------------------------------

alter table public.milestones
  add column if not exists submitted_on date,
  add column if not exists decision_on date,
  drop constraint if exists milestones_status_check,
  add constraint milestones_status_check
    check (status in ('todo', 'doing', 'submitted', 'revision', 'accepted', 'rejected', 'done', 'dropped'));

alter table public.papers
  add column if not exists review text not null default 'none',
  add column if not exists review_reason text not null default '',
  add column if not exists source text not null default '',
  drop constraint if exists papers_review_check,
  add constraint papers_review_check
    check (review in ('none', 'to_screen', 'excluded_title', 'to_assess', 'excluded_full', 'included', 'duplicate'));

alter table public.transactions
  add column if not exists student_id uuid,
  add column if not exists period_id uuid;

alter table public.lessons
  add column if not exists subject text not null default '',
  add column if not exists place text not null default '',
  alter column amount drop not null,
  alter column amount drop default,
  add column if not exists kind text not null default 'lesson' check (kind in ('lesson', 'exam', 'online'));

alter table public.students
  add column if not exists pay_weeks smallint check (pay_weeks between 1 and 52),
  add column if not exists week_days jsonb not null default '[]',
  add column if not exists day_lessons smallint not null default 1 check (day_lessons between 1 and 12);

-- ---------------------------------------------------------------------------
-- Sync: the most recent change wins, and the server dates every write
-- ---------------------------------------------------------------------------

create or replace function public.life_os_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- A device that was offline may send an old version: keep the stored one. Its synced_at still moves,
  -- so that this device receives the newer version at its next sync.
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    new := old;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end;
$$;

revoke all on function public.life_os_before_write() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Same trigger, index, privileges and security rule on every table
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'settings', 'students', 'events', 'tasks', 'milestones', 'papers', 'research_sessions',
    'meetings', 'sections', 'experiments', 'transactions', 'lessons', 'pay_periods', 'bills',
    'savings_goals', 'savings_moves', 'wishes', 'media', 'visions', 'cycles', 'health_days',
    'reviews'
  ]
  loop
    execute format('drop trigger if exists life_os_before_write on public.%I', t);
    execute format(
      'create trigger life_os_before_write before insert or update on public.%I
         for each row execute function public.life_os_before_write()', t);

    execute format('create index if not exists %I on public.%I (user_id, synced_at, id)', t || '_sync_idx', t);

    -- Since 2026, Supabase no longer opens new tables to the API: signed-in users need an explicit grant.
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);

    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "owner only" on public.%I', t);
    execute format(
      'create policy "owner only" on public.%I
         for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Automatic archive
-- ---------------------------------------------------------------------------
-- A private GitHub repository copies everything several times a day (folder "archive/" of the project).
-- It has no password and no account: it shows a random code of 256 bits. Only a hash of this code is stored here,
-- and the code can do one thing: read the data of the person who created it.

create table if not exists public.archive_access (
  user_id       uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
  code_hash     text        not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at    timestamptz not null default now(),
  last_saved_at timestamptz
);

revoke all on public.archive_access from anon, authenticated;
grant select, insert, update, delete on public.archive_access to authenticated;
alter table public.archive_access enable row level security;
drop policy if exists "owner only" on public.archive_access;
create policy "owner only" on public.archive_access
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.life_os_archive_owner(code text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner uuid;
begin
  select a.user_id into owner
  from public.archive_access a
  where a.code_hash = encode(sha256(convert_to(code, 'UTF8')), 'hex');
  if owner is null then
    raise exception 'unknown archive code' using errcode = '28000';
  end if;
  return owner;
end;
$$;

-- The same file as "Export" in the app, with the deleted rows, so that it can be imported there.
create or replace function public.life_os_archive(code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner uuid := public.life_os_archive_owner(code);
  tables jsonb := '{}';
  t text;
  content jsonb;
begin
  -- Every synchronised table has this trigger: a table added later is archived without changing this function.
  for t in
    select c.relname
    from pg_catalog.pg_trigger g
    join pg_catalog.pg_class c on c.oid = g.tgrelid
    where g.tgname = 'life_os_before_write' and c.relnamespace = 'public'::regnamespace
    order by c.relname
  loop
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(r) - ''user_id'' - ''synced_at'' order by r.id), ''[]'')
         from public.%I r where r.user_id = $1', t)
      into content using owner;
    tables := tables || jsonb_build_object(t, content);
  end loop;
  return jsonb_build_object('format', 'life-os-backup', 'version', 1, 'exported_at', now(), 'tables', tables);
end;
$$;

-- Called once the copy is safely stored, so that the app can show its date and warn when it stops.
create or replace function public.life_os_archive_saved(code text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.archive_access set last_saved_at = now() where user_id = public.life_os_archive_owner(code);
$$;

revoke all on function public.life_os_archive_owner(text) from public, anon, authenticated;
revoke all on function public.life_os_archive(text) from public, anon, authenticated;
revoke all on function public.life_os_archive_saved(text) from public, anon, authenticated;
grant execute on function public.life_os_archive(text) to anon, authenticated;
grant execute on function public.life_os_archive_saved(text) to anon, authenticated;

commit;
