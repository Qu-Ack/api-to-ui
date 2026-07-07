export type AgentMessageRole = "user" | "assistant";

export interface AgentChatMessage {
  role: AgentMessageRole;
  content: string;
}

/**
 * Whatever the frontend currently has rendered, for the model to reason about.
 * Deliberately loose/untyped for now — there is no component catalog or
 * Director pipeline in this refactor to give it real structure. Once those
 * exist, this can be tightened without changing the AgentBackend contract.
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
 * `suggestions` is the one exception: it's never produced by an EventAdapter
 * (there's no equivalent concept in a model SDK's own stream). It's computed
 * deterministically by AgentBackend itself, from the tool(s) actually called
 * this turn — see suggestions.ts.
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
  | { type: "suggestions"; suggestions: { toolName: string; label: string }[] };

/**
 * Public-facing execution engine contract. Deliberately allows multiple
 * implementations (Vercel AI SDK today, potentially others later) behind the
 * same shape, so the server/transport layer never depends on a specific SDK.
 */
export interface AgentBackend {
  execute(request: AgentRequest, signal: AbortSignal): AsyncIterable<AgentEvent>;
}
