# frontend-template

A reproducible template for a single project's chat UI. Like
`apps/agent-backend-template`, this is **the template itself** — the
(out-of-scope) generation pipeline that customizes and ships a copy of this
to a user's own project is a separate, later task (see the top-level
`README.md`).

## Design

A plain-text chat UI (no visual component canvas / Director yet — see
"Catalog & component library placement" below) that talks **directly** to a
deployed `apps/agent-backend-template` instance over `POST /v1/execution`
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
  `apps/agent-backend-template/src/agent/types.ts`. Duplicated on purpose
  (same reasoning as agent-backend-template not depending on
  `packages/shared`): this app is meant to be zipped and shipped as its own
  standalone static site, independent of this monorepo.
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
  arrive.
- **UI**:
  - `ChatMessage` renders one message bubble; assistant messages show a
    `ThinkingTrace` (collapsed by default — expand to see each tool call's
    input/output) above the streamed text, and `SuggestionChips` below it
    once the turn finishes.
  - `SuggestionChips` renders the deterministic "you might also want to..."
    chips from the agent backend's `suggestions` event (see
    `apps/agent-backend-template/src/agent/suggestions.ts`); clicking one
    sends its label as the next message immediately.
  - `ChatInput` is a simple textarea + send button (Enter to send,
    Shift+Enter for a newline).

## Catalog & component library placement (not implemented here)

Recorded for the future Director work (out of scope for this refactor):

- The **catalog** (`ComponentName` enum, prop-contract descriptions used to
  build/validate the Director's LLM prompt, layout definitions) belongs in
  `apps/agent-backend-template`, colocated with the future Director module —
  it's backend/prompt-only data, never rendered, and the Director (a
  post-processing stage after the model's tool loop) already lives there.
- The **actual React component implementations** (Table/Chart/Kanban/etc.)
  belong here, in `apps/frontend-template` — duplicated per generated zip
  rather than a shared npm package, for the same self-containment reason
  described above: each exported zip must build/deploy independently (e.g.
  to GitHub Pages) without a private workspace package dependency.
- A minimal shared "contract" (the `ComponentName` type + a
  `FieldMapping`-equivalent) should be hand-duplicated into both templates
  when that work starts, mirroring the existing `ToolSetArtifact`
  duplication pattern.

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
- The Director / component catalog / visual layout system — this UI is
  plain text + a thinking trace + suggestion chips only.
- Any backend/server code (this is a static site).
