# @api-to-ui/main-service

The control-plane backend: Google OAuth (via Supabase Auth), project/spec
management, and converting an OpenAPI spec into a versioned, per-user
`ToolSetArtifact` stored privately in Supabase Storage.

## Architecture

- **Auth**: resource-server pattern. A client (future `apps/frontend`, or
  Postman for now) performs the Google OAuth flow directly against Supabase
  Auth (`supabase.auth.signInWithOAuth({ provider: 'google' })`) and sends the
  resulting Supabase JWT as `Authorization: Bearer <jwt>`. This service only
  verifies that JWT (see [`src/middleware/requireAuth.ts`](src/middleware/requireAuth.ts))
  — it never owns the OAuth flow itself. Google must be enabled as a provider
  on the Supabase project's Auth settings (dashboard), with a Google Cloud
  OAuth Client ID/Secret configured there; this repo cannot automate that step.
- **User tables**: the pre-existing `profiles` table (mirrors `auth.users` via
  a `handle_new_user()` trigger) is reused unchanged — no new user table was
  needed.
- **Spec → ToolSet pipeline** (see [`packages/shared/src/toolset`](../../packages/shared/src/toolset)):
  1. `parseOpenAPISpec` (ported unchanged) → `EndpointDef[]`.
  2. `endpointsToToolSetArtifact` → `ToolSetArtifact`, a serializable
     intermediate that retains full endpoint fidelity (parameter locations,
     request body schema, response schema) alongside the flattened
     LLM-facing `inputSchema` — nothing needed to actually execute a tool
     call, or to describe response shapes downstream, is lost by flattening.
  3. `encodeToolSetArtifact`/`decodeToolSetArtifact` — MessagePack codec.
  4. `buildToolSet` — reconstructs a real Vercel AI SDK `ToolSet` (with live,
     SSRF-guarded `execute` closures) from a decoded artifact. Not used by
     main-service in production (it never calls the target API); it exists so
     tests can prove an artifact round-trips into something genuinely
     executable, and so the future generated agent-backend can reuse it.
- **Storage & versioning**: `projects` (new, `auth.uid()`-scoped — NOT the
  legacy Clerk-keyed `workspaces` table, which is left untouched) and
  `toolset_versions` tables track ownership and version metadata. Artifacts
  live in the private `toolsets` Storage bucket at
  `{user_id}/{project_id}/v{version}.msgpack`. All user-facing DB and Storage
  operations use a **user-scoped Supabase client** (the caller's own JWT,
  never the service-role key), so Postgres/Storage RLS — not application
  code — is what actually enforces "only accessible by the user who created
  it."
- **Project API keys**: `project_api_keys` (new) stores a salted hash + short
  prefix per key, scoped to one project. The service-role client (used
  nowhere else in this codebase) verifies incoming agent API keys against
  this table and mints signed Storage URLs on the agent's behalf — see
  "Agent credentialing" below.

## API

User-facing (Supabase JWT via `Authorization: Bearer`, RLS-scoped):

- `GET /auth/me` — the caller's own `profiles` row.
- `POST /projects` — `{ name, specSource: { type: 'url'|'inline', ... }, model }` → creates a project + version 1.
- `POST /projects/:id/versions` — regenerate a new version.
- `GET /projects/:id/versions` — list versions (RLS-scoped).
- `GET /projects/:id/versions/:version/download` — raw artifact bytes.
- `POST /projects/:id/api-keys` — mints a new project-scoped API key (raw key
  returned once; only its hash is stored). See "Agent credentialing" below.

Agent-facing (project-scoped API key via `Authorization: Bearer`, **not** a
user session — mounted before `requireAuth()` so no Supabase JWT is needed):

- `GET /agent/toolset-url` — verifies the API key, resolves its owning
  project, and returns a short-lived signed URL for that project's current
  (or `?version=`-pinned) `ToolSetArtifact`.

### Agent credentialing

A deployed `apps/agent-backend-template` instance never holds a Supabase
credential of any kind. Instead it presents a project-scoped API key (minted
via `POST /projects/:id/api-keys`) to `GET /agent/toolset-url`; this service
verifies the key against `project_api_keys` (hashed, via a service-role
client — the only place this codebase uses the service-role key) and mints a
signed URL scoped to exactly one Storage object. The agent backend downloads
the artifact directly from Storage/CDN, not through this service. Revoking a
deployment is just revoking its API key row; it never had a live Supabase
identity to revoke.

## Development

```bash
npm install
cp apps/main-service/.env.example apps/main-service/.env  # fill in SUPABASE_URL / SUPABASE_ANON_KEY
npm run test --workspace @api-to-ui/main-service
npm run dev --workspace @api-to-ui/main-service
```
