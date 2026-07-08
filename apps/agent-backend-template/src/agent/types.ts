import type { ActiveLayout } from "../catalog/types.js";

export type AgentMessageRole = "user" | "assistant";

export interface AgentChatMessage {
  role: AgentMessageRole;
  content: string;
}

/**
 * Whatever the frontend currently has rendered, for the model to reason about.
 * Kept as a loose `Record<string, unknown> | undefined` rather than
 * `ActiveLayout | undefined` -- the agent-backend is stateless per request,
 * so this is the only place the current canvas state round-trips through.
 * `director.ts`'s `parseActiveLayout` guard defaults to an empty canvas
 * whenever this is missing or malformed (e.g. a fresh session, or a
 * frontend that hasn't been upgraded to send a canvas yet).
 */
export type ScreenContext = Record<string, unknown> | undefined;

export interface AgentRequest {
  sessionId: string;
  chatHistory: AgentChatMessage[];
  screenContext: ScreenContext;
  userQuery: string;
}

/**
 * Our own SSE-ready event protocol. Deliberately not coupled to any
 * particular model SDK's stream part types — an EventAdapter is
 * responsible for translating an SDK's native stream into these.
 *
 * `suggestions`, `layout-pending`, and `layout` are never produced by an
 * EventAdapter (there's no equivalent concept in a model SDK's own stream)
 * -- all three are computed by AgentBackend itself after its `fullStream`
 * loop finishes:
 *   - `suggestions` deterministically, from the tool(s) called this turn
 *     (see suggestions.ts).
 *   - `layout-pending` is yielded the moment we know we're about to run the
 *     Director (i.e. this turn produced new GET-tool data), right after the
 *     `fullStream` loop (and its `finish` event) has already completed --
 *     since the Director is a second, separate LLM call that can take a few
 *     seconds, this lets a frontend show an "updating dashboard…" indicator
 *     on the canvas instead of leaving it silently stale between the chat
 *     turn finishing and the canvas actually updating.
 *   - `layout` by running the separate Director LLM call (see director.ts)
 *     when this turn produced new GET-tool data, then applying its decisions
 *     to the current canvas (see renderer/applyDecisions.ts). Always
 *     preceded by a matching `layout-pending` in the same execution.
 */
export type AgentEvent =
  | { type: "start"; sessionId: string }
  | { type: "text-start"; id: string }
  | { type: "text-delta"; id: string; delta: string }
  | { type: "text-end"; id: string }
  | { type: "tool-call"; toolCallId: string; toolName: string; input: unknown }
  | { type: "tool-result"; toolCallId: string; toolName: string; output: unknown }
  | { type: "tool-error"; toolCallId: string; toolName: string; error: string }
  | { type: "error"; message: string }
  | { type: "finish"; reason: string }
  | { type: "suggestions"; suggestions: { toolName: string; label: string }[] }
  | { type: "layout-pending" }
  | { type: "layout"; layout: ActiveLayout };

/**
 * Public-facing execution engine contract. Deliberately allows multiple
 * implementations (Vercel AI SDK today, potentially others later) behind the
 * same shape, so the server/transport layer never depends on a specific SDK.
 */
export interface AgentBackend {
  execute(request: AgentRequest, signal: AbortSignal): AsyncIterable<AgentEvent>;
}
