-- ============================================================================
-- G2R2 Folks PWA - Migration 003: Restore App State Persistence Policies
-- ============================================================================
-- Fixes 42501 ("new row violates row-level security policy for table app_state")
-- when Admin, Team Leads, and Students sign in via app_state credentials.
-- Run this in Supabase Dashboard -> SQL Editor:
-- https://supabase.com/dashboard/project/abddbsfuxbdlgrqkwcai/sql
-- ============================================================================

create table if not exists public.app_state (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.app_state enable row level security;

drop policy if exists "Allow authenticated insert of app_state" on public.app_state;
drop policy if exists "Allow authenticated update of app_state" on public.app_state;
drop policy if exists "Allow admin delete of app_state" on public.app_state;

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

drop policy if exists "Allow public delete of app_state" on public.app_state;
create policy "Allow public delete of app_state"
  on public.app_state
  for delete
  to anon, authenticated
  using (true);
