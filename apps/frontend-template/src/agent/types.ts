/**
 * Local, self-contained copies of the wire types exposed by a deployed
 * apps/agent-backend-template instance's POST /v1/execution SSE endpoint.
 * Deliberately duplicated rather than imported: this template is designed
 * to be zipped and shipped as its own standalone static site, independent
 * of this monorepo, so it must not depend on any other workspace at the
 * source level. Keep this in sync with
 * apps/agent-backend-template/src/agent/types.ts by hand.
 */

import type { ActiveLayout } from "../layout/types.js";

export type AgentMessageRole = "user" | "assistant";

export interface AgentChatMessage {
  role: AgentMessageRole;
  content: string;
}

export type ScreenContext = Record<string, unknown> | undefined;

export interface AgentRequest {
  sessionId: string;
  chatHistory: AgentChatMessage[];
  screenContext: ScreenContext;
  userQuery: string;
}

export interface ActionSuggestion {
  toolName: string;
  label: string;
}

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
  | { type: "suggestions"; suggestions: ActionSuggestion[] }
  | { type: "layout-pending" }
  | { type: "layout"; layout: ActiveLayout };
