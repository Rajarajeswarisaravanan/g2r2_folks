-- ============================================================================
-- G2R2 Folks PWA - Migration 001: Team Management, Roles, Memberships & RLS
-- ============================================================================
-- Run Order:
--   1. Ensure supabase/schema.sql has been executed first (creates public.app_state).
--   2. Run this file (supabase/migrations/001_team_management.sql) in:
--      Supabase Dashboard -> SQL Editor
--
-- Safe & Idempotent:
--   - Uses CREATE TABLE IF NOT EXISTS and ADD COLUMN IF NOT EXISTS.
--   - Preserves all existing tables, columns, and student records.
--   - Does NOT drop tables or delete existing data.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. PROFILES TABLE (extends auth.users without altering existing columns)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'student',
  must_change_password boolean not null default false,
  full_name text not null default '',
  email text not null default '',
  username text,
  initials text not null default '',
  college text not null default 'Cohort 2026',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Add missing columns safely if profiles already existed
alter table public.profiles add column if not exists user_id uuid;
alter table public.profiles add column if not exists role text not null default 'student';
alter table public.profiles add column if not exists must_change_password boolean not null default false;
alter table public.profiles add column if not exists full_name text not null default '';
alter table public.profiles add column if not exists email text not null default '';
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists initials text not null default '';
alter table public.profiles add column if not exists college text not null default 'Cohort 2026';
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- Ensure role check constraint exists without conflicting duplicates
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_role_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_role_check
      check (role in ('student', 'lead', 'admin'));
  end if;
end $$;

create unique index if not exists idx_profiles_email_lower
  on public.profiles (lower(email))
  where email <> '';

create unique index if not exists idx_profiles_username_lower
  on public.profiles (lower(username))
  where username is not null and username <> '';

-- ----------------------------------------------------------------------------
-- 2. GROUPS TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.groups (
  group_id text primary key,
  group_name text not null,
  group_description text not null default '',
  lead_user_id uuid references public.profiles(user_id) on delete set null,
  icon text not null default 'groups',
  progress integer not null default 0,
  archived boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.groups add column if not exists group_id text;
alter table public.groups add column if not exists group_name text;
alter table public.groups add column if not exists group_description text not null default '';
alter table public.groups add column if not exists lead_user_id uuid references public.profiles(user_id) on delete set null;
alter table public.groups add column if not exists icon text not null default 'groups';
alter table public.groups add column if not exists progress integer not null default 0;
alter table public.groups add column if not exists archived boolean not null default false;
alter table public.groups add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.groups add column if not exists created_at timestamptz not null default now();
alter table public.groups add column if not exists updated_at timestamptz not null default now();

-- ----------------------------------------------------------------------------
-- 3. GROUP_MEMBERS TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.groups(group_id) on delete cascade,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  membership_role text not null default 'member',
  status text not null default 'pending',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.group_members add column if not exists id uuid default gen_random_uuid();
alter table public.group_members add column if not exists group_id text references public.groups(group_id) on delete cascade;
alter table public.group_members add column if not exists user_id uuid references public.profiles(user_id) on delete cascade;
alter table public.group_members add column if not exists membership_role text not null default 'member';
alter table public.group_members add column if not exists status text not null default 'pending';
alter table public.group_members add column if not exists reviewed_by uuid references auth.users(id) on delete set null;
alter table public.group_members add column if not exists reviewed_at timestamptz;
alter table public.group_members add column if not exists created_at timestamptz not null default now();
alter table public.group_members add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'group_members_role_check'
      and conrelid = 'public.group_members'::regclass
  ) then
    alter table public.group_members
      add constraint group_members_role_check
      check (membership_role in ('member', 'lead'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'group_members_status_check'
      and conrelid = 'public.group_members'::regclass
  ) then
    alter table public.group_members
      add constraint group_members_status_check
      check (status in ('pending', 'active', 'rejected'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'group_members_group_user_unique'
      and conrelid = 'public.group_members'::regclass
  ) then
    alter table public.group_members
      add constraint group_members_group_user_unique
      unique (group_id, user_id);
  end if;
end $$;

-- Enforce strictly ONE active Team Lead per group
create unique index if not exists idx_group_members_one_active_lead
  on public.group_members (group_id)
  where (membership_role = 'lead' and status = 'active');

create index if not exists idx_group_members_user_id
  on public.group_members (user_id);

create index if not exists idx_group_members_group_status
  on public.group_members (group_id, status);

-- ----------------------------------------------------------------------------
-- 4. SECURITY HELPER FUNCTIONS (SECURITY DEFINER to avoid RLS recursion)
-- ----------------------------------------------------------------------------
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.role from public.profiles p where p.user_id = auth.uid() limit 1),
    'anon'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_role() = 'admin';
$$;

create or replace function public.is_active_group_lead(target_group_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = target_group_id
      and gm.user_id = auth.uid()
      and gm.membership_role = 'lead'
      and gm.status = 'active'
  );
$$;

create or replace function public.is_active_group_member(target_group_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = target_group_id
      and gm.user_id = auth.uid()
      and gm.status = 'active'
  );
$$;

-- Lookup email by username/identifier for unified login (keeps existing login UX)
create or replace function public.resolve_login_email(identifier text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.email
  from public.profiles p
  where lower(p.email) = lower(trim(identifier))
     or (p.username is not null and lower(p.username) = lower(trim(identifier)))
  limit 1;
$$;

grant execute on function public.resolve_login_email(text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. TRIGGERS FOR DATA INTEGRITY & PRIVILEGE ESCALATION PREVENTION
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_groups_updated_at on public.groups;
create trigger trg_groups_updated_at
  before update on public.groups
  for each row execute function public.set_updated_at();

drop trigger if exists trg_group_members_updated_at on public.group_members;
create trigger trg_group_members_updated_at
  before update on public.group_members
  for each row execute function public.set_updated_at();

-- Automatically create a student profile when a user signs up in auth.users.
-- Always defaults role to 'student' regardless of client metadata.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_initials text;
begin
  v_name := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(coalesce(new.email, 'user'), '@', 1));
  v_initials := upper(
    coalesce(substring(split_part(v_name, ' ', 1) from 1 for 1), '') ||
    coalesce(substring(split_part(v_name, ' ', 2) from 1 for 1), '')
  );
  if v_initials = '' then
    v_initials := 'GF';
  end if;

  insert into public.profiles (
    user_id,
    role,
    must_change_password,
    full_name,
    email,
    initials,
    college
  )
  values (
    new.id,
    'student',
    false,
    v_name,
    lower(coalesce(new.email, '')),
    v_initials,
    coalesce(nullif(trim(new.raw_user_meta_data->>'college'), ''), 'Cohort 2026')
  )
  on conflict (user_id) do update
    set email = excluded.email,
        full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end;

  -- If the student selected teams at signup, enqueue pending member rows safely
  if nullif(trim(new.raw_user_meta_data->>'primary_team_id'), '') is not null then
    insert into public.group_members (group_id, user_id, membership_role, status)
    select g.group_id, new.id, 'member', 'pending'
    from public.groups g
    where g.group_id = trim(new.raw_user_meta_data->>'primary_team_id')
      and g.archived = false
    on conflict (group_id, user_id) do nothing;
  end if;

  if nullif(trim(new.raw_user_meta_data->>'secondary_team_id'), '') is not null
     and trim(new.raw_user_meta_data->>'secondary_team_id') <> 'none'
     and trim(new.raw_user_meta_data->>'secondary_team_id') is distinct from trim(coalesce(new.raw_user_meta_data->>'primary_team_id', '')) then
    insert into public.group_members (group_id, user_id, membership_role, status)
    select g.group_id, new.id, 'member', 'pending'
    from public.groups g
    where g.group_id = trim(new.raw_user_meta_data->>'secondary_team_id')
      and g.archived = false
    on conflict (group_id, user_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Prevent non-admin users from escalating their own role
create or replace function public.protect_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Allow service_role / SQL editor (auth.uid() is null) or an authenticated admin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Only administrators can change user roles.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_changes on public.profiles;
create trigger trg_protect_profile_changes
  before update on public.profiles
  for each row execute function public.protect_profile_changes();

-- Prevent non-admin users from reassigning group lead or archiving groups
create or replace function public.protect_group_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.lead_user_id is distinct from old.lead_user_id or new.archived is distinct from old.archived then
      raise exception 'Only administrators can assign team leads or archive groups.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_group_changes on public.groups;
create trigger trg_protect_group_changes
  before update on public.groups
  for each row execute function public.protect_group_changes();

-- Prevent students from self-assigning as lead or self-approving membership
create or replace function public.protect_group_membership_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      if new.user_id is distinct from auth.uid() then
        raise exception 'Cannot create membership for another user.';
      end if;
      new.membership_role := 'member';
      new.status := 'pending';
    elsif tg_op = 'UPDATE' then
      raise exception 'Only administrators can approve or modify memberships.';
    end if;
  end if;

  if new.status in ('active', 'rejected') and new.reviewed_at is null then
    new.reviewed_at := now();
    if auth.uid() is not null then
      new.reviewed_by := auth.uid();
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_group_membership_changes on public.group_members;
create trigger trg_protect_group_membership_changes
  before insert or update on public.group_members
  for each row execute function public.protect_group_membership_changes();

-- Keep groups.lead_user_id synchronized with the single active lead membership
create or replace function public.sync_group_lead_column()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.membership_role = 'lead' and old.status = 'active' then
      update public.groups
      set lead_user_id = null
      where group_id = old.group_id and lead_user_id = old.user_id;
    end if;
    return old;
  end if;

  if new.membership_role = 'lead' and new.status = 'active' then
    update public.groups
    set lead_user_id = new.user_id
    where group_id = new.group_id;
  elsif tg_op = 'UPDATE' and old.membership_role = 'lead' and old.status = 'active' and (new.membership_role <> 'lead' or new.status <> 'active') then
    update public.groups
    set lead_user_id = null
    where group_id = new.group_id and lead_user_id = new.user_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sync_group_lead_column on public.group_members;
create trigger trg_sync_group_lead_column
  after insert or update or delete on public.group_members
  for each row execute function public.sync_group_lead_column();

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;

-- PROFILES POLICIES
drop policy if exists "Profiles: own, team lead cohort, or admin read" on public.profiles;
create policy "Profiles: own, team lead cohort, or admin read"
  on public.profiles
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1
      from public.group_members gm_lead
      join public.group_members gm_stu on gm_stu.group_id = gm_lead.group_id
      where gm_lead.user_id = auth.uid()
        and gm_lead.membership_role = 'lead'
        and gm_lead.status = 'active'
        and gm_stu.user_id = public.profiles.user_id
    )
  );

drop policy if exists "Profiles: self insert as student only" on public.profiles;
create policy "Profiles: self insert as student only"
  on public.profiles
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and role = 'student'
  );

drop policy if exists "Profiles: own update or admin" on public.profiles;
create policy "Profiles: own update or admin"
  on public.profiles
  for update
  to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists "Profiles: admin delete" on public.profiles;
create policy "Profiles: admin delete"
  on public.profiles
  for delete
  to authenticated
  using (public.is_admin());

-- GROUPS POLICIES
-- Public read of active groups is allowed so the signup form can list selectable teams.
drop policy if exists "Groups: read active groups or admin" on public.groups;
create policy "Groups: read active groups or admin"
  on public.groups
  for select
  to anon, authenticated
  using (
    archived = false
    or public.is_admin()
    or public.is_active_group_lead(group_id)
    or public.is_active_group_member(group_id)
  );

drop policy if exists "Groups: admin insert" on public.groups;
create policy "Groups: admin insert"
  on public.groups
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Groups: admin or assigned lead update" on public.groups;
create policy "Groups: admin or assigned lead update"
  on public.groups
  for update
  to authenticated
  using (public.is_admin() or public.is_active_group_lead(group_id))
  with check (public.is_admin() or public.is_active_group_lead(group_id));

drop policy if exists "Groups: admin delete" on public.groups;
create policy "Groups: admin delete"
  on public.groups
  for delete
  to authenticated
  using (public.is_admin());

-- GROUP_MEMBERS POLICIES
drop policy if exists "Group members: self, assigned lead, or admin read" on public.group_members;
create policy "Group members: self, assigned lead, or admin read"
  on public.group_members
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
    or public.is_active_group_lead(group_id)
  );

drop policy if exists "Group members: student request pending or admin insert" on public.group_members;
create policy "Group members: student request pending or admin insert"
  on public.group_members
  for insert
  to authenticated
  with check (
    public.is_admin()
    or (
      user_id = auth.uid()
      and membership_role = 'member'
      and status = 'pending'
    )
  );

drop policy if exists "Group members: admin update" on public.group_members;
create policy "Group members: admin update"
  on public.group_members
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Group members: admin or self withdraw" on public.group_members;
create policy "Group members: admin or self withdraw"
  on public.group_members
  for delete
  to authenticated
  using (
    public.is_admin()
    or (user_id = auth.uid() and status = 'pending')
  );

-- APP_STATE POLICIES (tighten existing public writes to authenticated users)
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'app_state'
  ) then
    drop policy if exists "Allow public insert of app_state" on public.app_state;
    drop policy if exists "Allow authenticated insert of app_state" on public.app_state;
    create policy "Allow authenticated insert of app_state"
      on public.app_state
      for insert
      to authenticated
      with check (auth.uid() is not null);

    drop policy if exists "Allow public update of app_state" on public.app_state;
    drop policy if exists "Allow authenticated update of app_state" on public.app_state;
    create policy "Allow authenticated update of app_state"
      on public.app_state
      for update
      to authenticated
      using (auth.uid() is not null)
      with check (auth.uid() is not null);

    drop policy if exists "Allow public delete of app_state" on public.app_state;
    drop policy if exists "Allow admin delete of app_state" on public.app_state;
    create policy "Allow admin delete of app_state"
      on public.app_state
      for delete
      to authenticated
      using (public.is_admin());
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 7. ENABLE REALTIME IDEMPOTENTLY FOR NEW TABLES
-- ----------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array['profiles', 'groups', 'group_members'] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
