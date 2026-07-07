# api-to-ui — refactor

This branch is a clean slate for the architectural refactor: splitting the
project into a dedicated agent execution engine and a thin, replaceable
frontend, with a separate control-plane service handling auth, database
operations, OpenAPI spec parsing, and `ToolSetArtifact` construction/
persistence.

The history on `main` remains available for reference during the migration.

## Layout

- `apps/main-service` — control-plane backend: Google OAuth verification,
  project management, project-scoped API keys, and the
  OpenAPI-spec-to-versioned-`ToolSetArtifact` pipeline. See
  [apps/main-service/README.md](apps/main-service/README.md).
- `apps/agent-backend-template` — the reproducible template for a single
  project's deployed agent backend: fetches its own `ToolSetArtifact`,
  exposes `POST /v1/execution` (SSE-streamed `AgentEvent`s) backed by the
  Vercel AI SDK. Deliberately self-contained (no dependency on
  `packages/shared`) so it can eventually be extracted and shipped
  standalone. See
  [apps/agent-backend-template/README.md](apps/agent-backend-template/README.md).
- `apps/frontend-template` — the reproducible template for a single
  project's exportable chat UI: a static Vite + React + Tailwind app that
  talks directly (no server proxy) to a deployed `apps/agent-backend-template`
  instance over `POST /v1/execution` SSE, rendering a "thinking" trace of
  tool calls and deterministic suggestion chips. Hostable on GitHub Pages.
  Self-contained, same reasoning as `agent-backend-template`. See
  [apps/frontend-template/README.md](apps/frontend-template/README.md).
- `apps/frontend` — main-service's own control-plane UI: Google OAuth sign-in,
  project creation, and downloading the two generated zips. See
  [apps/frontend/README.md](apps/frontend/README.md).
- `packages/shared` — spec types, parser, and the `ToolSetArtifact`
  build/codec/runtime pipeline used by `main-service` (and duplicated,
  intentionally, into `agent-backend-template`).
- `supabase/migrations` — schema. `0001_initial.sql` is the pre-refactor
  (Clerk-based) schema, kept for reference/legacy data. `0002_*` adds the new
  `auth.uid()`-scoped `projects`/`toolset_versions` tables and the private
  `toolsets` storage bucket. `0003_*` adds `project_api_keys`, used to
  credential deployed agent backends without ever handing them a Supabase
  credential.

## Status

### 1. Main service — control plane (done)

Basic Google OAuth user flow (resource-server pattern against Supabase
Auth), reusing the existing `profiles` user table, and the
spec → `ToolSetArtifact` → versioned, per-user, private Supabase Storage
pipeline (MessagePack-encoded, RLS-enforced). See
[apps/main-service/README.md](apps/main-service/README.md).

### 2. Agent backend template — credentialing (done)

`apps/agent-backend-template` scaffold: `AgentServer` interface (`RestAgentServer`
impl, `GET /health`), `AgentStateFetcher` interface
(`SupabaseObjectStoreFetcher` impl), and `toolSetArtifactToToolSet` to turn a
fetched artifact into a real, callable Vercel AI SDK `ToolSet` (SSRF-guarded
HTTP execution). Credentialing was reworked so a deployed instance never
holds a Supabase credential: it presents a project-scoped API key (minted by
main-service) to `GET /agent/toolset-url` and downloads a short-lived signed
URL directly from Storage. See "Agent credentialing" in
[apps/main-service/README.md](apps/main-service/README.md).

### 3. Agent execution engine (done)

`POST /v1/execution` on `RestAgentServer`: accepts an `AgentRequest`
(`sessionId`, `userQuery`, optional `chatHistory`/`screenContext`) and
streams back our own SSE-ready `AgentEvent` protocol
(`start`/`text-start`/`text-delta`/`text-end`/`tool-call`/`tool-result`/
`tool-error`/`error`/`finish`) — decoupled from any model SDK's own wire
format, so any frontend framework can consume it with a plain `fetch` +
stream reader. Client disconnects abort the in-flight execution via
`AbortController`.

- `promptBuilder` builds the system prompt + messages from the artifact's
  stored model config, `chatHistory`, `screenContext`, and `userQuery`.
- `EventAdapter<TSource, TTarget>` translates a model SDK's native stream
  into `AgentEvent`s; `VercelAiSdkEventStreamAdapter` is the implementation
  for Vercel AI SDK's `streamText().fullStream`.
- `LLMProvider` abstracts model/provider selection
  (`ToolSetModelConfig.provider` → a concrete SDK client); `OpenAIProvider`
  is the only implementation today, adding another is purely additive.
- `VercelAiSdkAgentBackend` is the `AgentBackend` implementation wiring all
  of the above together, capped at 10 tool-call steps per turn.
- Tested against mocked `streamText` for unit coverage, plus a real-OpenAI
  integration suite (`VercelAiSdkAgentBackend.integration.test.ts`, skipped
  automatically when no `OPENAI_API_KEY` is available, e.g. in CI) that
  proves `text-delta` events reconstruct into the model's actual streamed
  reply and that a full tool-calling turn emits every expected event in
  order.

Explicitly out of scope so far: the Director/component-catalog/layout
system (`screenContext` stays a loose/untyped JSON shape until that exists),
the pipeline that generates and ships a customized copy of the template to a
user's own project, and any frontend code.

### 4. Frontend template + generation pipeline + control-plane UI (done)

Deterministic, LLM-free suggestion chips and the first exportable frontend:

- `apps/agent-backend-template` gained a `suggestions` `AgentEvent`
  (`suggestions.ts`): after a turn's tool call(s), it suggests sibling
  operations on the same resource (grouped by the OpenAPI path's first
  segment) — e.g. `GET /todos` → suggest `POST /todos`. Computed directly by
  `VercelAiSdkAgentBackend` after `finish`, not via `EventAdapter` (no
  model-SDK equivalent exists for this). `RestAgentServer` also gained
  configurable CORS (`CORS_ALLOWED_ORIGIN`), since the frontend template
  below calls it cross-origin with no server-side proxy.
- `apps/frontend-template`: a static Vite + React + Tailwind chat UI. The
  `AgentEvent` SSE stream is folded through a pure `applyAgentEvent` reducer
  into one assistant turn's UI state (streamed text, a collapsible
  "thinking" trace of tool calls, and suggestion chips) — fully unit-tested
  without rendering anything. `useChat` wires that reducer up to
  `fetch`-based SSE consumption; components render it. See
  [apps/frontend-template/README.md](apps/frontend-template/README.md),
  including where the future Director/component-catalog work should live.
- `apps/main-service` gained a generation pipeline
  (`src/generation/`, `POST /projects/:id/generate/agent-backend` and
  `POST /projects/:id/generate/frontend`): each streams back a downloadable
  zip of the corresponding template's **full source** (not a build
  artifact), with a project-specific `.env` injected — a fresh project API
  key for the agent-backend zip (`packageTemplate`/`generateZip` read the
  sibling app folders directly via relative filesystem paths, assuming a
  full monorepo checkout alongside `main-service`). See "Generation
  pipeline" in
  [apps/main-service/README.md](apps/main-service/README.md). It also
  gained a `GET /projects` list endpoint (RLS-scoped), needed by the new UI
  below.
- `apps/frontend`: main-service's own control-plane UI (Vite + React +
  Tailwind, no router — a single authenticated view). Performs the Google
  OAuth flow directly against Supabase Auth (anon key only, same pattern as
  every other client in this repo) via `useSession`; a thin `apiClient`
  attaches the resulting access token as a bearer header on every
  `main-service` call. `ProjectsPage` lists/creates projects and triggers
  the two generation endpoints, saving the resulting zip via a plain
  anchor-click download — no server round-trip beyond the initial request.
  See [apps/frontend/README.md](apps/frontend/README.md).

Red/green TDD throughout — see each package's `*.test.ts`/`*.test.tsx` files
alongside their implementation.
