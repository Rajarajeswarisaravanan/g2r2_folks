-- G2R2 Folks PWA - Supabase State & Realtime Schema
-- Run this in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/bkbpeymltnprayrqpnfj/sql

create table if not exists public.app_state (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security (RLS)
alter table public.app_state enable row level security;

-- Allow anon and authenticated clients to read/write the shared cohort workspace state.
-- For stricter production security, migrate to Supabase Auth and scope policies to authenticated roles.
drop policy if exists "Allow public read of app_state" on public.app_state;
create policy "Allow public read of app_state"
  on public.app_state
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow public insert of app_state" on public.app_state;
create policy "Allow public insert of app_state"
  on public.app_state
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Allow public update of app_state" on public.app_state;
create policy "Allow public update of app_state"
  on public.app_state
  for update
  to anon, authenticated
  using (true)
  with check (true);

-- Enable Realtime updates for app_state idempotently
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'app_state'
  ) then
    alter publication supabase_realtime add table public.app_state;
  end if;
end $$;
