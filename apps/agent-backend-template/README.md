# agent-backend-template

A reproducible template for a single project's deployed agent backend. This is
**the template itself** — the (out-of-scope) pipeline that generates and ships
a customized copy of this to a user's own project is a separate, later task.

## Design

The eventual agent backend is a state machine: pass an input state, get an
output state back. This task builds the scaffolding that state machine will
run inside, without building the state machine's actual logic yet:

- **`AgentServer`** (`src/server/`) — the transport-layer interface. One
  implementation today, `RestAgentServer`, which fetches this deployment's
  `ToolSetArtifact` once at boot and exposes `GET /health` to confirm it
  loaded correctly (reporting the loaded tool names). No chat endpoints or
  agent loop yet — those are out of scope for this task.
- **`AgentStateFetcher`** (`src/stateFetcher/`) — fetches this deployment's
  own stored configuration (tools + model config). One implementation today,
  `SupabaseObjectStoreFetcher`, which holds **no Supabase credential at all**.
  Instead it presents a project-scoped API key (minted by main-service via
  `POST /projects/:id/api-keys`) to main-service's `GET /agent/toolset-url`,
  which verifies the key, resolves the owning project, and mints a
  short-lived signed URL for exactly the one storage object this project's
  artifact lives at. This deployment then downloads that URL directly
  (Supabase Storage/CDN serves the bytes, not main-service).

  This is deliberately more restrictive than embedding a Supabase user
  session (access + refresh token) would be: a signed URL is scoped to
  exactly one object, time-limited by us, and requires no token-refresh
  logic in the deployed artifact. Revoking access to one deployment is just
  revoking its API key in main-service — it never had a live Supabase
  identity to begin with.
- **`toolSetArtifactToToolSet`** (`src/toolset/`) — converts a fetched
  `ToolSetArtifact` into a real, callable Vercel AI SDK `ToolSet`, complete
  with SSRF-guarded HTTP execution against the target API.

This app is **self-contained on purpose** — it does not depend on
`packages/shared`, even though its types/codec/SSRF-guard overlap with that
package's. It's meant to eventually be extracted and run standalone, outside
this monorepo, once the generation pipeline exists.

## Configuration

See `.env.example`. All config is fixed at boot via env vars — one deployed
instance always serves exactly one project/version.

## Running

```bash
npm run dev     # tsx watch
npm run build   # tsc
npm start       # node dist/index.js
npm test        # vitest
```

## Out of scope for this task

- The pipeline that generates/customizes and ships this template to users.
- The actual agent loop (the "pass input state, get output state" logic).
- Chat/conversation endpoints for end users of the deployed agent backend.
- The Director / component catalog / layout system.
