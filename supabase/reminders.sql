-- Life OS: reminders on the phone (optional). Run it after schema.sql, in Supabase > SQL Editor.
-- It can be run again without losing anything.
--
-- The app writes the reminders of the next 30 days here. Every minute, the database looks for the ones that are due
-- and asks the "reminders" Edge Function to send them.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;

begin;

create table if not exists public.push_devices (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The address given by Google, Apple or Mozilla to reach this phone.
  endpoint text not null check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, endpoint)
);

create table if not exists public.reminders (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  send_at timestamptz not null default now(),
  title text not null,
  body text not null default '',
  url text not null default '',
  sent_at timestamptz,
  result text not null default '',
  primary key (user_id, id)
);

create index if not exists reminders_due_idx on public.reminders (send_at) where sent_at is null;

-- One row, read only by the Edge Function and by the job below.
create table if not exists public.push_config (
  id boolean primary key default true check (id),
  cron_secret text not null default gen_random_uuid()::text || gen_random_uuid()::text,
  -- Filled by the Edge Function the first time a phone subscribes.
  function_url text,
  vapid_public text,
  vapid_private jsonb
);
insert into public.push_config default values on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Security: each account sees only its own reminders and phones, nobody sees the keys
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['push_devices', 'reminders']
  loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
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

alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;
grant select, update on public.push_config to service_role;

commit;

-- ---------------------------------------------------------------------------
-- Jobs (scheduling a job with the same name replaces it)
-- ---------------------------------------------------------------------------

select cron.schedule('life-os-reminders', '* * * * *', $$
  select net.http_post(
    url := config.function_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', config.cron_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  from public.push_config as config
  where config.function_url is not null
    and exists (select 1 from public.reminders where sent_at is null and send_at <= now())
$$);

-- Without this, the history of the job above would slowly fill the free database.
select cron.schedule('life-os-cleanup', '17 3 * * *', $$
  delete from public.reminders where send_at < now() - interval '7 days';
  delete from cron.job_run_details where end_time < now() - interval '3 days';
$$);
