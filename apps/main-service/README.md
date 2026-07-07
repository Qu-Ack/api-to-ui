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
- `GET /projects` — lists the caller's own projects (RLS-scoped), most
  recently created first.
- `POST /projects` — `{ name, specSource: { type: 'url'|'inline', ... }, model }` → creates a project + version 1.
- `POST /projects/:id/versions` — regenerate a new version.
- `GET /projects/:id/versions` — list versions (RLS-scoped).
- `GET /projects/:id/versions/:version/download` — raw artifact bytes.
- `POST /projects/:id/api-keys` — mints a new project-scoped API key (raw key
  returned once; only its hash is stored). See "Agent credentialing" below.
- `POST /projects/:id/generate/agent-backend` — streams back a downloadable
  `application/zip` of `apps/agent-backend-template`'s full source, with a
  freshly-minted project API key and this deployment's own `MAIN_SERVICE_URL`
  injected into a generated `.env` (`OPENAI_API_KEY` left blank for the user
  to fill in). Every call mints a distinct key. See "Generation pipeline"
  below.
- `POST /projects/:id/generate/frontend` — streams back a downloadable
  `application/zip` of `apps/frontend-template`'s full source, with a blank
  `VITE_AGENT_BACKEND_URL` placeholder in its `.env` (unknown until the user
  deploys the agent-backend zip above).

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

### Generation pipeline

`src/generation/` turns a project into two downloadable, independently
deployable codebases (not just build artifacts) — the whole point being that
a user can `npm install && npm run build` either one themselves:

- `packageTemplate(sourceDir, envFileContents)` zips a source directory
  in-memory (`adm-zip`), excluding `node_modules`/`dist`/`.git`/any existing
  `.env`, then injects the given `.env` contents as the zip's `.env`. Reads
  the real sibling app folders directly via relative filesystem paths at
  request time (`apps/agent-backend-template`, `apps/frontend-template`) —
  this assumes `apps/main-service` is deployed alongside a full monorepo
  checkout, not a pre-built template snapshot.
- `generateAgentBackendZip`/`generateFrontendZip` build each app's
  project-specific `.env` and call `packageTemplate`. The agent-backend zip
  requires minting a fresh project API key (reusing
  [`apiKeysService.ts`](src/apiKeys/apiKeysService.ts) — a raw key can only
  ever be returned once, so there is no way to "re-download" a previous
  key); the frontend zip has no such per-download secret, so it's
  synchronous and stateless.
- The two `POST /projects/:id/generate/*` routes check that the caller's
  own user-scoped Supabase client can actually see the `projects` row
  (`projects`'s "owner select" RLS policy is the real ownership check —
  the route just asks whether the row is visible, rather than
  reimplementing ownership logic) before generating anything, returning
  `404` otherwise.

## Development

```bash
npm install
cp apps/main-service/.env.example apps/main-service/.env  # fill in SUPABASE_URL / SUPABASE_ANON_KEY
npm run test --workspace @api-to-ui/main-service
npm run dev --workspace @api-to-ui/main-service
```
