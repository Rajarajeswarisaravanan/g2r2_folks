-- ============================================================================
-- G2R2 Folks PWA - Migration 002: Knowledge Garden Wiki Schema, RLS, Storage & RPCs
-- ============================================================================
-- Run Order:
--   1. supabase/schema.sql
--   2. supabase/migrations/001_team_management.sql
--   3. supabase/migrations/002_wiki_knowledge_garden.sql
--
-- Safe & Idempotent:
--   - Uses CREATE TABLE IF NOT EXISTS, ADD COLUMN IF NOT EXISTS, and DROP POLICY IF EXISTS.
--   - Preserves all existing tables and data.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Helper: Admin check
-- ----------------------------------------------------------------------------
create or replace function public.is_wiki_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.user_id = auth.uid()
      and p.role = 'admin'
  );
$$;

-- ----------------------------------------------------------------------------
-- 1. WIKI_ARTICLES TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.wiki_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text not null default '',
  category text not null default 'General',
  tags text[] not null default '{}',
  emoji text not null default '📝',
  content text not null default '',
  version integer not null default 1,
  origin_group_id text references public.groups(group_id) on delete set null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  owner_name text not null default '',
  owner_role text not null default 'student',
  contributors jsonb not null default '[]'::jsonb,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.wiki_articles add column if not exists slug text;
alter table public.wiki_articles add column if not exists summary text not null default '';
alter table public.wiki_articles add column if not exists category text not null default 'General';
alter table public.wiki_articles add column if not exists tags text[] not null default '{}';
alter table public.wiki_articles add column if not exists emoji text not null default '📝';
alter table public.wiki_articles add column if not exists content text not null default '';
alter table public.wiki_articles add column if not exists version integer not null default 1;
alter table public.wiki_articles add column if not exists origin_group_id text references public.groups(group_id) on delete set null;
alter table public.wiki_articles add column if not exists owner_id uuid references auth.users(id) on delete cascade;
alter table public.wiki_articles add column if not exists owner_name text not null default '';
alter table public.wiki_articles add column if not exists owner_role text not null default 'student';
alter table public.wiki_articles add column if not exists contributors jsonb not null default '[]'::jsonb;
alter table public.wiki_articles add column if not exists archived boolean not null default false;
alter table public.wiki_articles add column if not exists created_at timestamptz not null default now();
alter table public.wiki_articles add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_wiki_articles_updated on public.wiki_articles (updated_at desc);
create index if not exists idx_wiki_articles_owner on public.wiki_articles (owner_id);

-- ----------------------------------------------------------------------------
-- 2. WIKI_VERSIONS TABLE (Immutable history — never deleted)
-- ----------------------------------------------------------------------------
create table if not exists public.wiki_versions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.wiki_articles(id) on delete cascade,
  version integer not null,
  title text not null,
  summary text not null default '',
  content text not null default '',
  editor_id uuid references auth.users(id) on delete set null,
  editor_name text not null default '',
  note text not null default 'Initial version',
  created_at timestamptz not null default now(),
  unique (article_id, version)
);

create index if not exists idx_wiki_versions_article on public.wiki_versions (article_id, version desc);

-- ----------------------------------------------------------------------------
-- 3. WIKI_EDIT_REQUESTS TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.wiki_edit_requests (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.wiki_articles(id) on delete cascade,
  base_version integer not null,
  proposed_title text not null,
  proposed_content text not null,
  note text not null,
  requester_id uuid not null references auth.users(id) on delete cascade,
  requester_name text not null default '',
  requester_role text not null default 'student',
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  reviewer_id uuid references auth.users(id) on delete set null,
  reviewer_comment text not null default '',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- Enforce one pending suggestion per person per article
create unique index if not exists idx_wiki_edit_requests_one_pending_per_user
  on public.wiki_edit_requests (article_id, requester_id)
  where status = 'pending';

create index if not exists idx_wiki_edit_requests_article on public.wiki_edit_requests (article_id, status);
create index if not exists idx_wiki_edit_requests_requester on public.wiki_edit_requests (requester_id);

-- ----------------------------------------------------------------------------
-- 4. WIKI_ATTACHMENTS TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.wiki_attachments (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.wiki_articles(id) on delete cascade,
  file_name text not null,
  file_size integer not null,
  mime_type text not null default 'application/octet-stream',
  storage_path text not null,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_wiki_attachments_article on public.wiki_attachments (article_id);

-- ----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY POLICIES
-- ----------------------------------------------------------------------------
alter table public.wiki_articles enable row level security;
alter table public.wiki_versions enable row level security;
alter table public.wiki_edit_requests enable row level security;
alter table public.wiki_attachments enable row level security;

-- wiki_articles policies
drop policy if exists "wiki_articles_select" on public.wiki_articles;
create policy "wiki_articles_select"
  on public.wiki_articles
  for select
  to authenticated
  using (
    not archived
    or owner_id = auth.uid()
    or public.is_wiki_admin()
  );

drop policy if exists "wiki_articles_insert" on public.wiki_articles;
create policy "wiki_articles_insert"
  on public.wiki_articles
  for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "wiki_articles_update" on public.wiki_articles;
create policy "wiki_articles_update"
  on public.wiki_articles
  for update
  to authenticated
  using (owner_id = auth.uid() or public.is_wiki_admin())
  with check (owner_id = auth.uid() or public.is_wiki_admin());

-- wiki_versions policies (insert-only for owner/admin; never deleted)
drop policy if exists "wiki_versions_select" on public.wiki_versions;
create policy "wiki_versions_select"
  on public.wiki_versions
  for select
  to authenticated
  using (
    exists (
      select 1 from public.wiki_articles a
      where a.id = wiki_versions.article_id
        and (not a.archived or a.owner_id = auth.uid() or public.is_wiki_admin())
    )
  );

drop policy if exists "wiki_versions_insert" on public.wiki_versions;
create policy "wiki_versions_insert"
  on public.wiki_versions
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.wiki_articles a
      where a.id = wiki_versions.article_id
        and (a.owner_id = auth.uid() or public.is_wiki_admin())
    )
  );

-- wiki_edit_requests policies
drop policy if exists "wiki_edit_requests_select" on public.wiki_edit_requests;
create policy "wiki_edit_requests_select"
  on public.wiki_edit_requests
  for select
  to authenticated
  using (
    requester_id = auth.uid()
    or public.is_wiki_admin()
    or exists (
      select 1 from public.wiki_articles a
      where a.id = wiki_edit_requests.article_id
        and a.owner_id = auth.uid()
    )
  );

drop policy if exists "wiki_edit_requests_insert" on public.wiki_edit_requests;
create policy "wiki_edit_requests_insert"
  on public.wiki_edit_requests
  for insert
  to authenticated
  with check (
    requester_id = auth.uid()
    and exists (
      select 1 from public.wiki_articles a
      where a.id = wiki_edit_requests.article_id
        and not a.archived
        and a.owner_id <> auth.uid()
    )
  );

drop policy if exists "wiki_edit_requests_withdraw" on public.wiki_edit_requests;
create policy "wiki_edit_requests_withdraw"
  on public.wiki_edit_requests
  for update
  to authenticated
  using (requester_id = auth.uid() and status = 'pending')
  with check (requester_id = auth.uid() and status = 'withdrawn');

-- wiki_attachments policies
drop policy if exists "wiki_attachments_select" on public.wiki_attachments;
create policy "wiki_attachments_select"
  on public.wiki_attachments
  for select
  to authenticated
  using (
    exists (
      select 1 from public.wiki_articles a
      where a.id = wiki_attachments.article_id
        and (not a.archived or a.owner_id = auth.uid() or public.is_wiki_admin())
    )
  );

drop policy if exists "wiki_attachments_insert" on public.wiki_attachments;
create policy "wiki_attachments_insert"
  on public.wiki_attachments
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.wiki_articles a
      where a.id = wiki_attachments.article_id
        and (a.owner_id = auth.uid() or public.is_wiki_admin())
    )
  );

drop policy if exists "wiki_attachments_delete" on public.wiki_attachments;
create policy "wiki_attachments_delete"
  on public.wiki_attachments
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.wiki_articles a
      where a.id = wiki_attachments.article_id
        and (a.owner_id = auth.uid() or public.is_wiki_admin())
    )
  );

-- ----------------------------------------------------------------------------
-- 6. RPCs: accept_edit_request & decline_edit_request
-- ----------------------------------------------------------------------------
create or replace function public.accept_edit_request(
  request_id uuid,
  reviewer_comment text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.wiki_edit_requests%rowtype;
  v_art public.wiki_articles%rowtype;
  v_next_ver integer;
  v_contribs jsonb;
  v_has_contrib boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_req from public.wiki_edit_requests where id = request_id for update;
  if not found then
    raise exception 'Edit suggestion not found.';
  end if;

  select * into v_art from public.wiki_articles where id = v_req.article_id for update;
  if not found then
    raise exception 'Article not found.';
  end if;

  if v_art.owner_id <> auth.uid() and not public.is_wiki_admin() then
    raise exception 'You can''t accept someone else''s suggestion';
  end if;

  if v_req.status <> 'pending' then
    raise exception 'This suggestion has already been reviewed.';
  end if;

  v_next_ver := coalesce(v_art.version, 1) + 1;

  v_contribs := coalesce(v_art.contributors, '[]'::jsonb);
  select exists (
    select 1
    from jsonb_array_elements(v_contribs) elem
    where elem->>'id' = v_req.requester_id::text
  ) into v_has_contrib;

  if not v_has_contrib then
    v_contribs := v_contribs || jsonb_build_array(
      jsonb_build_object(
        'id', v_req.requester_id::text,
        'name', v_req.requester_name,
        'role', v_req.requester_role
      )
    );
  end if;

  update public.wiki_articles
  set
    title = v_req.proposed_title,
    content = v_req.proposed_content,
    version = v_next_ver,
    contributors = v_contribs,
    updated_at = now()
  where id = v_art.id;

  insert into public.wiki_versions (
    article_id, version, title, summary, content, editor_id, editor_name, note
  ) values (
    v_art.id,
    v_next_ver,
    v_req.proposed_title,
    v_art.summary,
    v_req.proposed_content,
    v_req.requester_id,
    v_req.requester_name,
    v_req.note
  );

  update public.wiki_edit_requests
  set
    status = 'accepted',
    reviewer_id = auth.uid(),
    reviewer_comment = coalesce(accept_edit_request.reviewer_comment, ''),
    reviewed_at = now()
  where id = v_req.id;

  return jsonb_build_object(
    'ok', true,
    'article_id', v_art.id,
    'version', v_next_ver,
    'requester_name', v_req.requester_name
  );
end;
$$;

create or replace function public.decline_edit_request(
  request_id uuid,
  reviewer_comment text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.wiki_edit_requests%rowtype;
  v_art public.wiki_articles%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_req from public.wiki_edit_requests where id = request_id for update;
  if not found then
    raise exception 'Edit suggestion not found.';
  end if;

  select * into v_art from public.wiki_articles where id = v_req.article_id;
  if not found then
    raise exception 'Article not found.';
  end if;

  if v_art.owner_id <> auth.uid() and not public.is_wiki_admin() then
    raise exception 'You can''t decline someone else''s suggestion';
  end if;

  if v_req.status <> 'pending' then
    raise exception 'This suggestion has already been reviewed.';
  end if;

  update public.wiki_edit_requests
  set
    status = 'declined',
    reviewer_id = auth.uid(),
    reviewer_comment = coalesce(decline_edit_request.reviewer_comment, ''),
    reviewed_at = now()
  where id = v_req.id;

  return jsonb_build_object('ok', true, 'article_id', v_art.id);
end;
$$;

grant execute on function public.accept_edit_request(uuid, text) to authenticated;
grant execute on function public.decline_edit_request(uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 7. PRIVATE STORAGE BUCKET "wiki-files" & STORAGE POLICIES
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wiki-files',
  'wiki-files',
  false,
  10485760,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/png',
    'image/jpeg',
    'image/webp',
    'text/plain'
  ]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 10485760;

drop policy if exists "wiki_files_read" on storage.objects;
create policy "wiki_files_read"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'wiki-files'
    and exists (
      select 1 from public.wiki_articles a
      where a.id::text = (storage.foldername(name))[1]
        and (not a.archived or a.owner_id = auth.uid() or public.is_wiki_admin())
    )
  );

drop policy if exists "wiki_files_insert" on storage.objects;
create policy "wiki_files_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'wiki-files'
    and exists (
      select 1 from public.wiki_articles a
      where a.id::text = (storage.foldername(name))[1]
        and (a.owner_id = auth.uid() or public.is_wiki_admin())
    )
  );

drop policy if exists "wiki_files_delete" on storage.objects;
create policy "wiki_files_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'wiki-files'
    and exists (
      select 1 from public.wiki_articles a
      where a.id::text = (storage.foldername(name))[1]
        and (a.owner_id = auth.uid() or public.is_wiki_admin())
    )
  );
