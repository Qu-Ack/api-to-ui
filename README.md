# api-to-ui — refactor

This branch is a clean slate for the architectural refactor: splitting the
project into a dedicated execution engine and a thin, replaceable frontend,
with a separate control-plane service handling auth, database operations,
OpenAPI spec parsing, and `AgentState` construction/persistence.

The history on `main` remains available for reference during the migration.

## Layout

- `apps/main-service` — control-plane backend: Google OAuth verification,
  project management, and the OpenAPI-spec-to-versioned-`ToolSetArtifact`
  pipeline. See [apps/main-service/README.md](apps/main-service/README.md).
- `apps/frontend` — placeholder; not built yet.
- `packages/shared` — spec types, parser, and the `ToolSetArtifact`
  build/codec/runtime pipeline shared between main-service and (eventually)
  the generated agent-backend.
- `supabase/migrations` — schema. `0001_initial.sql` is the pre-refactor
  (Clerk-based) schema, kept for reference/legacy data. `0002_*` adds the new
  `auth.uid()`-scoped `projects`/`toolset_versions` tables and the private
  `toolsets` storage bucket used by the refactored architecture.

## Status

First refactor task complete: basic Google OAuth user flow (resource-server
pattern against Supabase Auth), user tables (reusing the existing `profiles`
mirror), and the spec → `ToolSetArtifact` → versioned, per-user, private
Supabase Storage pipeline. Red/green TDD throughout — see each package's
`*.test.ts` files alongside their implementation.
