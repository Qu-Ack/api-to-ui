-- ─────────────────────────────────────────────────────────────────────────────
-- SaaS Platform — initial schema
-- Run this in the Supabase SQL editor or via `supabase db push`.
-- ─────────────────────────────────────────────────────────────────────────────

-- Enable the Vault extension (pgsodium) for encrypted API keys
create extension if not exists "supabase_vault" schema vault;

-- ── workspaces ────────────────────────────────────────────────────────────────
create table public.workspaces (
  id            uuid primary key default gen_random_uuid(),
  user_id       text not null,           -- Clerk user ID (e.g. "user_2abc...")
  name          text not null,
  spec_url      text not null,           -- Supabase Storage public URL for the spec file
  model         text not null default 'gpt-4o',
  status        text not null default 'pending'
                  check (status in ('pending', 'ready', 'error')),
  error_message text,                    -- populated when status = 'error'
  created_at    timestamptz not null default now()
);

-- ── workspace_secrets — Supabase Vault API key references ─────────────────────
-- Stores only the vault secret ID; the plaintext key lives in Vault and is never
-- readable from a regular column. Decrypted via vault.decrypted_secrets or
-- the get_secret() RPC defined below.
create table public.workspace_secrets (
  workspace_id  uuid primary key references public.workspaces(id) on delete cascade,
  secret_id     uuid not null             -- vault.secrets.id
);

-- ── sessions ──────────────────────────────────────────────────────────────────
-- One session per workspace (one conversation thread per workspace for MVP).
create table public.sessions (
  id                      uuid primary key default gen_random_uuid(),
  workspace_id            uuid not null references public.workspaces(id) on delete cascade,
  active_layout           jsonb,          -- serialised ActiveLayout; null = no canvas yet
  layout_source_requests  jsonb,          -- serialised StoredGetRequest[]; null = none
  updated_at              timestamptz not null default now()
);

-- ── messages ──────────────────────────────────────────────────────────────────
create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.sessions(id) on delete cascade,
  role        text not null check (role in ('system', 'user', 'assistant', 'tool')),
  content     text not null,
  created_at  timestamptz not null default now()
);

-- ── Indexes ───────────────────────────────────────────────────────────────────
create index on public.workspaces (user_id);
create index on public.sessions   (workspace_id);
create index on public.messages   (session_id, created_at);

-- ── RLS — workspaces ─────────────────────────────────────────────────────────
alter table public.workspaces   enable row level security;
alter table public.sessions     enable row level security;
alter table public.messages     enable row level security;
alter table public.workspace_secrets enable row level security;

-- Workspaces: owner-only access (Clerk JWT exposes user ID as sub)
create policy "owner select" on public.workspaces
  for select using (user_id = (select auth.jwt() ->> 'sub'));
create policy "owner insert" on public.workspaces
  for insert with check (user_id = (select auth.jwt() ->> 'sub'));
create policy "owner update" on public.workspaces
  for update using (user_id = (select auth.jwt() ->> 'sub'));
create policy "owner delete" on public.workspaces
  for delete using (user_id = (select auth.jwt() ->> 'sub'));

-- Sessions/messages: readable by workspace owner
create policy "session owner" on public.sessions
  for all using (
    workspace_id in (
      select id from public.workspaces where user_id = (select auth.jwt() ->> 'sub')
    )
  );
create policy "message owner" on public.messages
  for all using (
    session_id in (
      select s.id from public.sessions s
      join public.workspaces w on w.id = s.workspace_id
      where w.user_id = (select auth.jwt() ->> 'sub')
    )
  );

-- workspace_secrets: not directly readable by users (service role only)
create policy "no direct access" on public.workspace_secrets
  for all using (false);

-- ── Vault helper RPC (service-role only) ─────────────────────────────────────
-- Called by the Railway worker to decrypt a user's API key at request time.
-- Security definer + search_path lock prevents privilege escalation.
create or replace function public.get_secret(secret_id uuid)
returns table (decrypted_secret text)
language sql
security definer
set search_path = vault, public
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where id = secret_id;
$$;

-- Revoke from public; only service role (Railway worker) should call this.
revoke execute on function public.get_secret(uuid) from public;
grant  execute on function public.get_secret(uuid) to service_role;

-- ── Supabase Storage bucket for spec files ────────────────────────────────────
-- Run this separately in the Storage section, or via the Supabase dashboard:
--
--   insert into storage.buckets (id, name, public)
--   values ('specs', 'specs', true);
--
--   create policy "owner upload" on storage.objects
--     for insert with check (bucket_id = 'specs' and auth.uid()::text = (storage.foldername(name))[1]);
--
--   create policy "owner read" on storage.objects
--     for select using (bucket_id = 'specs');
