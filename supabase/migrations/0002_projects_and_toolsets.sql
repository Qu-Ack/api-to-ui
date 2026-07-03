-- ── projects + toolset_versions ──────────────────────────────────────────────
--
-- New tables for the refactored main-service architecture. Deliberately NOT
-- reusing the legacy `workspaces`/`sessions`/`messages` tables: those are
-- keyed to Clerk user IDs (text, RLS via auth.jwt()->>'sub') from an earlier
-- prototype and are left untouched. `projects` is the new equivalent,
-- ownership-scoped via native Supabase auth.uid() (uuid), matching the
-- `profiles` table's convention.
--
-- `profiles` (auth.users mirror) and its `handle_new_user()` trigger already
-- exist and are reused as-is for "basic user tables" — no change needed there.

create table if not exists public.projects (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  name           text not null,
  spec_source    jsonb not null,   -- { "type": "url", "url": "..." } | { "type": "inline", "content": "..." }
  model          text not null default 'gpt-4o',
  status         text not null default 'pending' check (status in ('pending', 'ready', 'error')),
  error_message  text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists projects_user_id_idx on public.projects using btree (user_id);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

create table if not exists public.toolset_versions (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references public.projects(id) on delete cascade,
  version         integer not null,
  storage_path    text not null,   -- toolsets/{user_id}/{project_id}/v{version}.msgpack
  checksum        text not null,
  size_bytes      integer not null,
  endpoint_count  integer not null,
  created_at      timestamptz not null default now(),
  unique (project_id, version)
);

create index if not exists toolset_versions_project_id_idx on public.toolset_versions using btree (project_id, version desc);

-- ── RLS — projects ───────────────────────────────────────────────────────────

alter table public.projects enable row level security;

create policy "projects: owner select" on public.projects
  for select using (auth.uid() = user_id);
create policy "projects: owner insert" on public.projects
  for insert with check (auth.uid() = user_id);
create policy "projects: owner update" on public.projects
  for update using (auth.uid() = user_id);
create policy "projects: owner delete" on public.projects
  for delete using (auth.uid() = user_id);

-- ── RLS — toolset_versions (owner via parent project) ────────────────────────

alter table public.toolset_versions enable row level security;

create policy "toolset_versions: owner select" on public.toolset_versions
  for select using (
    project_id in (select id from public.projects where user_id = auth.uid())
  );
create policy "toolset_versions: owner insert" on public.toolset_versions
  for insert with check (
    project_id in (select id from public.projects where user_id = auth.uid())
  );
create policy "toolset_versions: owner delete" on public.toolset_versions
  for delete using (
    project_id in (select id from public.projects where user_id = auth.uid())
  );

-- ── Storage bucket — toolsets (private, scoped to auth.uid() path prefix) ────

insert into storage.buckets (id, name, public)
values ('toolsets', 'toolsets', false)
on conflict (id) do nothing;

-- Object paths must be "{user_id}/{project_id}/v{version}.msgpack" — enforce
-- that the first path segment matches the caller's own uid, at the storage
-- layer itself (defense in depth beyond application-level scoping).
create policy "toolsets: owner select" on storage.objects
  for select using (
    bucket_id = 'toolsets' and auth.uid()::text = (storage.foldername(name))[1]
  );
create policy "toolsets: owner insert" on storage.objects
  for insert with check (
    bucket_id = 'toolsets' and auth.uid()::text = (storage.foldername(name))[1]
  );
create policy "toolsets: owner update" on storage.objects
  for update using (
    bucket_id = 'toolsets' and auth.uid()::text = (storage.foldername(name))[1]
  );
create policy "toolsets: owner delete" on storage.objects
  for delete using (
    bucket_id = 'toolsets' and auth.uid()::text = (storage.foldername(name))[1]
  );

grant all on table public.projects to authenticated, service_role;
grant all on table public.toolset_versions to authenticated, service_role;
