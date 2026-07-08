# frontend-template

A reproducible template for a single project's chat UI. Like
`apps/agent-backend-template`, this is **the template itself** — the
(out-of-scope) generation pipeline that customizes and ships a copy of this
to a user's own project is a separate, later task (see the top-level
`README.md`).

> **Experimental branch note:** the grid canvas / Director-rendered
> components described below were ported on the `experiment/director-ui`
> branch, off `refactor`, as an explicit spike to validate the old Director
> design against the new stateless agent-backend architecture. They have not
> been merged to `refactor`.

## Design

A chat UI with a persistent 2x2 grid canvas beside it, driven by the
agent-backend's Director pipeline (see "Catalog & component library
placement" below). It talks **directly** to a deployed
`apps/agent-backend-template` instance over `POST /v1/execution`
(Server-Sent Events). There is no server/proxy layer here: this is a static
site (Vite build), hostable on GitHub Pages, so the browser calls the agent
backend cross-origin.

- **Stack**: Vite + React + TypeScript + Tailwind CSS v4 + a small
  shadcn/ui-style component (`src/components/ui/Button.tsx`) built on
  `class-variance-authority` + `clsx`/`tailwind-merge`, following the same
  conventions the full shadcn CLI generates (so real shadcn components can be
  dropped in later without churn).
- **`src/agent/types.ts`** — local, self-contained copies of the
  `AgentRequest`/`AgentEvent` wire types from
  `apps/agent-backend-template/src/agent/types.ts` (including the `"layout"`
  event carrying the updated `ActiveLayout`). Duplicated on purpose (same
  reasoning as agent-backend-template not depending on `packages/shared`):
  this app is meant to be zipped and shipped as its own standalone static
  site, independent of this monorepo.
- **`src/layout/types.ts`** + **`src/layout/layouts.ts`** — local,
  self-contained mirror of `apps/agent-backend-template/src/catalog/types.ts`
  (`ComponentName`, `LayoutId`, `RenderInstruction`, `LayoutSlotState`,
  `ActiveLayout`) plus `emptyActiveLayout()`, the client-side starting state
  for a fresh canvas.
- **`src/components/registry/`** — the 14 catalog components
  (`DataTable`, `DetailCard`, `StatsList`, `MetricGrid`, `NumberCard`,
  `BarChart`, `PieChart`, `LineChart`, `AreaChart`, `ScatterPlot`,
  `KanbanBoard`, `Timeline`, `EmptyState`, `JsonViewer`), restyled with
  Tailwind; charts use `recharts`. Each renders whatever props the
  backend's `propAssembler` already computed — no data-shaping logic lives
  here.
- **`src/components/LayoutPanel.tsx`** — the persistent 2x2 grid canvas.
  `renderComponent` switches on `RenderInstruction.component` to mount the
  right registry component per slot; empty slots show a placeholder, and a
  slot whose prop assembly failed server-side shows an inline error instead
  of crashing the rest of the canvas.
- **`src/lib/sseClient.ts`** — `parseAgentEventStream` decodes the raw SSE
  byte stream into `AgentEvent`s (handling frames split across chunks);
  `executeAgentRequest` POSTs an `AgentRequest` to
  `{VITE_AGENT_BACKEND_URL}/v1/execution` and returns that stream.
- **`src/agent/chatReducer.ts`** — the core, fully unit-tested piece:
  `applyAgentEvent(turn, event) -> turn` is a pure function turning the
  `AgentEvent` stream into one assistant turn's UI state (streamed text +
  a "thinking" trace of tool calls + suggestions). No React involved, so
  it's exhaustively tested without rendering anything.
- **`src/hooks/useChat.ts`** — thin React wrapper: keeps the message list,
  calls `executeAgentRequest`, and folds each event through
  `applyAgentEvent`, patching the in-progress assistant message as events
  arrive. Also owns `activeLayout` (the canvas state): it starts as
  `emptyActiveLayout()`, is sent back as `AgentRequest.screenContext` on
  every subsequent turn (the backend is stateless and has no other way to
  know what's currently on screen), and is replaced wholesale whenever a
  `"layout"` `AgentEvent` arrives — handled directly rather than through
  `chatReducer`/`applyAgentEvent`, since it's canvas-wide state, not scoped
  to one assistant turn. Also tracks `isLayoutPending`, set on `"layout-pending"`
  and cleared on the following `"layout"` (or when the request otherwise
  ends) — the chat turn itself can already read as "done" while this is
  still `true`, since the Director is a second LLM call that runs after the
  main turn finishes.
- **`App.tsx`** — renders a two-pane layout: the chat (messages + input) on
  the left, `LayoutPanel` (fed `activeLayout` and `isLayoutPending` from
  `useChat`) on the right.
- **UI**:
  - `ChatMessage` renders one message bubble; assistant messages show a
    `ThinkingTrace` (collapsed by default — expand to see each tool call's
    input/output) above the streamed text, and `SuggestionChips` below it
    once the turn finishes. While streaming with no text yet, it shows an
    animated three-dot typing indicator instead of static placeholder text.
  - `LayoutPanel` shows an "Updating dashboard…" banner over the canvas
    whenever `isLayoutPending` is true, so a several-second Director call
    doesn't look like the canvas silently ignored the request.
  - `SuggestionChips` renders the deterministic "you might also want to..."
    chips from the agent backend's `suggestions` event (see
    `apps/agent-backend-template/src/agent/suggestions.ts`); clicking one
    sends its label as the next message immediately.
  - `ChatInput` is a simple textarea + send button (Enter to send,
    Shift+Enter for a newline).

## Catalog & component library placement (implemented on this branch)

The recommendation recorded on `refactor` has been implemented here:

- The **catalog** (`ComponentName` enum, prop-contract descriptions used to
  build/validate the Director's LLM prompt, layout definitions) lives in
  `apps/agent-backend-template/src/catalog/`, colocated with the Director
  module (`agent/director.ts`) — it's backend/prompt-only data, never
  rendered, and the Director (a post-processing stage after the model's tool
  loop) lives there.
- The **actual React component implementations** (Table/Chart/Kanban/etc.)
  live here, in `src/components/registry/` — duplicated per generated zip
  rather than a shared npm package, for the same self-containment reason
  described above: each exported zip must build/deploy independently (e.g.
  to GitHub Pages) without a private workspace package dependency.
- The shared "contract" is hand-duplicated between `src/layout/types.ts`
  (this app) and `apps/agent-backend-template/src/catalog/types.ts`,
  mirroring the existing `ToolSetArtifact` duplication pattern. This app's
  copy only needs the *rendering*-relevant subset (`ComponentName`,
  `LayoutId`, `RenderInstruction`, `LayoutSlotState`, `ActiveLayout`) since
  all `FieldMapping`/prop-assembly logic runs server-side; the frontend just
  mounts whatever `props` the backend already computed.

### Deferred: LLM-free fast-refresh

See `apps/agent-backend-template/README.md`'s "Deferred: LLM-free
fast-refresh" section — the Director currently re-runs on every turn with
new `GET` data rather than deterministically patching a slot in place. From
this app's perspective that just means every `"layout"` event replaces the
whole `ActiveLayout` wholesale; there's no incremental-patch protocol to
consume yet.

## Configuration

See `.env.example`. `VITE_AGENT_BACKEND_URL` is required at build time (this
is a static site — there's no server-side config to inject at runtime).
`VITE_BASE_PATH` is only needed when hosting at a GitHub Pages *project*
path rather than a custom domain.

## Running

```bash
npm run dev        # vite dev server
npm run build      # tsc -b && vite build -> dist/
npm run preview    # preview the production build locally
npm test           # vitest
npm run typecheck  # tsc --noEmit
```

## Out of scope for this task

- The pipeline that generates/customizes and ships this template to users.
- LLM-free fast-refresh / incremental canvas patching (see above) — every
  `"layout"` event is a full `ActiveLayout` replacement.
- Any backend/server code (this is a static site).
