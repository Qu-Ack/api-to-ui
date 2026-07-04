import type { TextStreamPart, ToolSet } from "ai";
import type { EventStreamAdapter } from "./eventStreamAdapter.js";
import type { AgentEvent } from "./types.js";

/**
 * Alias for readability at call sites; this is exactly `streamText(...)`'s
 * `fullStream` element type. Kept generic over `ToolSet` since this adapter
 * doesn't care about the concrete tool types, only the part's `type` tag.
 */
export type VercelAiSdkStreamPart = TextStreamPart<ToolSet>;

function stringifyError(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/**
 * Translates Vercel AI SDK's `fullStream` parts into our own AgentEvents.
 * Parts we have no use for (step boundaries, reasoning, sources, files,
 * raw provider payloads, tool-input streaming deltas, approvals, abort) are
 * intentionally dropped rather than surfaced — callers only ever see the
 * AgentEvent union, never an SDK-specific type.
 */
export class VercelAiSdkEventStreamAdapter implements EventStreamAdapter<VercelAiSdkStreamPart> {
  adapt(part: VercelAiSdkStreamPart): AgentEvent[] {
    switch (part.type) {
      case "text-start":
        return [{ type: "text-start", id: part.id }];
      case "text-delta":
        return [{ type: "text-delta", id: part.id, delta: part.text }];
      case "text-end":
        return [{ type: "text-end", id: part.id }];
      case "tool-call":
        return [{ type: "tool-call", toolCallId: part.toolCallId, toolName: part.toolName, input: part.input }];
      case "tool-result":
        return [{ type: "tool-result", toolCallId: part.toolCallId, toolName: part.toolName, output: part.output }];
      case "tool-error":
        return [
          {
            type: "tool-error",
            toolCallId: part.toolCallId,
            toolName: part.toolName,
            error: stringifyError(part.error),
          },
        ];
      case "error":
        return [{ type: "error", message: stringifyError(part.error) }];
      case "finish":
        return [{ type: "finish", reason: part.finishReason }];
      default:
        return [];
    }
  }
}
