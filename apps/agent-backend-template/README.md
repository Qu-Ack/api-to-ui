# agent-backend-template

A reproducible template for a single project's deployed agent backend. This is
**the template itself** — the (out-of-scope) pipeline that generates and ships
a customized copy of this to a user's own project is a separate, later task.

## Design

The agent backend is a state machine: pass an input state (an `AgentRequest`),
get an output state back (a stream of `AgentEvent`s). Out of scope for this
task: the Director pipeline, the component catalog/layout system, the
pipeline that generates/ships this template to users, and frontend code.

- **`AgentServer`** (`src/server/`) — the transport-layer interface.
  `RestAgentServer` fetches this deployment's `ToolSetArtifact` once at boot,
  builds the `ToolSet` + `AgentBackend`, and exposes:
  - `GET /health` — reports readiness + the loaded tool names.
  - `POST /v1/execution` — accepts an `AgentRequest` JSON body
    (`sessionId`, `userQuery`, optional `chatHistory`/`screenContext`) and
    streams the resulting `AgentEvent`s back as Server-Sent Events
    (`data: <json>\n\n` frames). Disconnecting the client aborts the
    in-flight execution via `AbortController`/`AbortSignal`.
- **`AgentBackend`** (`src/agent/types.ts`) — the execution-engine contract:
  `execute(request: AgentRequest, signal: AbortSignal): AsyncIterable<AgentEvent>`.
  `AgentEvent` is our own SSE-ready event protocol, decoupled from any model
  SDK.
  - `promptBuilder.ts` turns an `AgentRequest` + the project's stored
    `ToolSetModelConfig` into what the model actually sees (system prompt +
    messages) — no Director/rendering decisions, just enough to get a
    text/tool-calling response.
  - `EventAdapter<TSource, TTarget>` (`EventAdapter.ts`) translates a model
    SDK's native stream parts into `AgentEvent`s. `VercelAiSdkEventStreamAdapter` is
    the implementation for Vercel AI SDK's `streamText().fullStream`.
  - `LLMProvider` (`LLMProvider.ts`) abstracts model/provider selection
    (`ToolSetModelConfig.provider` -> a concrete SDK client). `OpenAIProvider`
    is the only implementation today; adding another provider later is
    additive (implement `LLMProvider`, wire it into the `LLMProvider[]` passed
    to `VercelAiSdkAgentBackend`).
  - `VercelAiSdkAgentBackend` is the `AgentBackend` implementation: resolves
    the model via the matching `LLMProvider`, calls `streamText()` with the
    boot-time `ToolSet` and a `stepCountIs(10)` step cap, and adapts
    `fullStream` into `AgentEvent`s via the injected `EventAdapter`.
  - `suggestions.ts` computes a deterministic, LLM-free `suggestions`
    `AgentEvent` after `finish`: given which tool(s) were actually called
    this turn, it suggests sibling operations on the same resource (e.g.
    after `GET /todos` -> suggest `POST /todos`; after `GET /todos/{id}` ->
    suggest `PATCH`/`DELETE /todos/{id}`), derived straight from the
    project's `ToolSetArtifact.tools` — no extra LLM call. Unlike every other
    `AgentEvent`, this one is **not** produced via `EventAdapter` (there's no
    equivalent concept in a model SDK's own stream); `VercelAiSdkAgentBackend`
    computes and yields it directly.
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

## Catalog & component library placement (not implemented here)

Recorded for the future Director work (out of scope for this refactor — see
`apps/frontend-template/README.md` for the other half of this
recommendation):

- The **catalog** (`ComponentName` enum, prop-contract descriptions used to
  build/validate the Director's LLM prompt, layout definitions) belongs
  **here**, colocated with the future Director module — it's
  backend/prompt-only data, never rendered, and the Director (a
  post-processing stage after the model's tool loop, per the earlier
  `EventAdapter` design discussion) would live here too.
- The **actual React component implementations** (Table/Chart/Kanban/etc.)
  belong in `apps/frontend-template` instead — duplicated per generated zip
  rather than a shared npm package, for the same reason this app avoids
  depending on `packages/shared`: each exported zip must build/deploy
  independently without a private workspace package dependency.
- A minimal shared "contract" (the `ComponentName` type + a
  `FieldMapping`-equivalent) should be hand-duplicated into both templates
  when that work starts, mirroring the existing `ToolSetArtifact`
  duplication pattern.

## Configuration

See `.env.example`. All config is fixed at boot via env vars — one deployed
instance always serves exactly one project/version. `CORS_ALLOWED_ORIGIN`
(default `*`) sets `Access-Control-Allow-Origin` on every response, since the
deployed frontend-template (typically hosted on GitHub Pages, a different
origin) calls `POST /v1/execution` directly from the browser.

## Running

```bash
npm run dev     # tsx watch
npm run build   # tsc
npm start       # node dist/index.js
npm test        # vitest
```

## Out of scope for this task

- The pipeline that generates/customizes and ships this template to users.
- The Director / component catalog / layout system (`screenContext` on
  `AgentRequest` is deliberately a loose/untyped JSON shape until that exists).
- Frontend template/code.
