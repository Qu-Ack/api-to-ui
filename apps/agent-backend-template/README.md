# agent-backend-template

A reproducible template for a single project's deployed agent backend. This is
**the template itself** — the (out-of-scope) pipeline that generates and ships
a customized copy of this to a user's own project is a separate, later task.

> **Experimental branch note:** the Director/catalog pipeline described below
> was ported on the `experiment/director-ui` branch, off `refactor`, as an
> explicit spike ("patchy solution" per the requesting product decision) to
> validate the old single-LLM-call Director design against the new stateless
> agent-backend architecture. It has not been merged to `refactor` and is not
> part of the base template's scope.

## Design

The agent backend is a state machine: pass an input state (an `AgentRequest`),
get an output state back (a stream of `AgentEvent`s). Out of scope for this
task: the pipeline that generates/ships this template to users, and frontend
code.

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
  - **Director** (`agent/director.ts`) — a second, forced-structured-output
    LLM call (`generateObject` + `jsonSchema`, reusing the same
    `LLMProvider`/`ToolSetModelConfig` as the main tool-calling turn — no
    separate hardcoded "director model"), run once per turn *only if* this
    turn called at least one `GET` tool successfully (pure mutation turns
    leave the canvas untouched; the existing `suggestions` event already
    nudges toward a natural follow-up `GET`). Given this turn's actual tool
    results, each called tool's `responseSchema`, the component catalog, the
    current `ActiveLayout`, and the user's query, it decides which catalog
    component (if any) should render in which grid slot and how to map
    response fields to that component's props (`SlotRenderDecision[]`).
    Structural + semantic validation with one corrective retry, ported
    directly from the old single-tenant Director.
  - `renderer/propAssembler.ts` + `renderer/applyDecisions.ts` — pure,
    deterministic (no LLM) functions that turn a `SlotRenderDecision` +
    this turn's resolved data into concrete component props, and merge the
    result into the `ActiveLayout`.
  - As soon as `VercelAiSdkAgentBackend` decides the Director will run (a
    `GET` tool succeeded this turn) it yields a `{ type: "layout-pending" }`
    `AgentEvent` *before* invoking it. The Director is a second LLM call and
    can take a few seconds — since the chat turn's own `finish` has typically
    already been yielded by this point, `layout-pending` exists purely so a
    frontend can show a "canvas is updating" indicator during that gap
    instead of leaving the canvas silently stale. After the Director runs,
    `VercelAiSdkAgentBackend` yields the matching
    `{ type: "layout"; layout: ActiveLayout }` `AgentEvent` (before
    `suggestions`) carrying the full updated canvas state.
  - The Director's layer-2 semantic validation (`validateFieldMapping`)
    rejects `StatsList`/`MetricGrid`/`DetailCard` decisions whose
    `sourcePath` resolves to an array — these components'
    `propAssembler.ts` assemblers throw `AssemblyError` on arrays by design
    (they render a single object/number, not a list), so picking one for
    list data would always fail at assembly time with no way to recover.
    Rejecting it here instead routes it through the existing corrective
    retry, steering the Director toward `DataTable`/`KanbanBoard`/
    `BarChart`+`groupByField` for list-shaped data.
  - `promptBuilder.ts`'s system prompt always appends a fixed tool-usage
    guidance block (even when a project supplies a custom `systemPrompt`)
    instructing the model not to guess values for optional
    filter/query parameters on ambiguous requests (e.g. calling `listTodos`
    with `completed: false` when the user just said "show my todos") —
    without it, models tend to narrow the result set unprompted, which then
    renders (correctly) as partial data downstream.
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

## Catalog & component library placement (implemented on this branch)

The recommendation recorded on `refactor` has been implemented here:

- **`src/catalog/`** (`types.ts`, `components.ts`, `layouts.ts`) — the
  `ComponentName` enum, all 14 components' prop-contract descriptions used to
  build/validate the Director's LLM prompt, and the `grid-2x2` `LayoutDef` —
  lives here, colocated with the Director module. It's backend/prompt-only
  data, never rendered directly; the Director (a post-processing stage after
  the model's tool loop, per the earlier `EventAdapter` design discussion)
  lives here too, as `agent/director.ts`.
- The **actual React component implementations** (Table/Chart/Kanban/etc.)
  live in `apps/frontend-template` instead — duplicated per generated zip
  rather than a shared npm package, for the same reason this app avoids
  depending on `packages/shared`: each exported zip must build/deploy
  independently without a private workspace package dependency.
- The shared "contract" is `src/catalog/types.ts` (this app) and
  `src/layout/types.ts` (frontend-template) — hand-duplicated, mirroring the
  existing `ToolSetArtifact` duplication pattern. `ComponentName`, `LayoutId`,
  `RenderInstruction`, `LayoutSlotState`, and `ActiveLayout` must be kept in
  sync by hand across the two copies; `FieldMapping`/`SlotRenderDecision`
  only need to exist on the backend side, since prop assembly is fully
  server-side and the frontend only ever sees the assembled `props`.

### Stateless canvas: `screenContext` round-trip

This backend has no session/workspace DB, so `ActiveLayout` can't live
server-side the way the old Supabase-backed worker did it. Instead it
round-trips through `AgentRequest.screenContext` (deliberately loose
`Record<string, unknown> | undefined` on the wire): the frontend owns
`ActiveLayout` as client state and sends it back as `screenContext` on every
request; `catalog/layouts.ts#parseActiveLayout` validates it and defaults to
an empty `grid-2x2` canvas when it's missing or malformed (e.g. first turn,
or a client that doesn't implement the canvas at all).

### Deferred: LLM-free fast-refresh

The Director re-runs its full LLM call on *every* turn that produced new
`GET` data, even if the new data is a superset/refresh of what's already
rendered in an unrelated slot. The old codebase had an `INVALIDATION_MAP` /
`SlotDataState` mechanism to skip the LLM call and refresh a slot's props
deterministically when the shape of the new data obviously matches what's
already there (see `renderer/applyDecisions.ts`'s doc comment for the
specific pieces omitted: `SlotDataState`, `resourceTags`). This is explicit
future work, not implemented on this branch.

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
- LLM-free fast-refresh / `INVALIDATION_MAP` for the Director (see above).
- Frontend template/code (see `apps/frontend-template/README.md`).
