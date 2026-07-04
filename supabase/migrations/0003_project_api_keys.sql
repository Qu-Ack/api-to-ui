-- ── project_api_keys ─────────────────────────────────────────────────────────
--
-- Lets a *deployed agent backend* authenticate to main-service (to request a
-- short-lived signed URL for its own toolset artifact — see the
-- /agent/toolset-url endpoint) without holding a Supabase user session.
-- Only the SHA-256 hash of the key is stored; the raw key is generated and
-- shown to the project owner exactly once, at creation time.

create table if not exists public.project_api_keys (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  key_hash    text not null unique,
  key_prefix  text not null,   -- non-secret, shown in listings so owners can tell keys apart
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz
);

create index if not exists project_api_keys_project_id_idx on public.project_api_keys using btree (project_id);

-- ── RLS — owner-only, via parent project (same pattern as toolset_versions) ──
-- Note: the *verification* path (a deployed agent backend presenting a raw
-- key to /agent/toolset-url) does NOT go through these policies at all — it
-- has no Supabase user session to satisfy `auth.uid()`, so main-service looks
-- up the hash using the service-role client there and manually scopes every
-- subsequent query to the resolved project_id in application code. These
-- policies only govern the user-facing "create/list/revoke my own project's
-- keys" endpoints, which run under the caller's own session.

alter table public.project_api_keys enable row level security;

create policy "project_api_keys: owner select" on public.project_api_keys
  for select using (
    project_id in (select id from public.projects where user_id = auth.uid())
  );
create policy "project_api_keys: owner insert" on public.project_api_keys
  for insert with check (
    project_id in (select id from public.projects where user_id = auth.uid())
  );
create policy "project_api_keys: owner update" on public.project_api_keys
  for update using (
    project_id in (select id from public.projects where user_id = auth.uid())
  );
create policy "project_api_keys: owner delete" on public.project_api_keys
  for delete using (
    project_id in (select id from public.projects where user_id = auth.uid())
  );

grant all on table public.project_api_keys to authenticated, service_role;
