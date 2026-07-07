import type { ActionSuggestion, AgentEvent } from "./types.js";

export type ThinkingStepStatus = "calling" | "done" | "error";

export interface ThinkingStep {
  toolCallId: string;
  toolName: string;
  input?: unknown;
  output?: unknown;
  error?: string;
  status: ThinkingStepStatus;
}

export type TurnStatus = "streaming" | "done" | "error";

export interface AssistantTurn {
  text: string;
  thinking: ThinkingStep[];
  suggestions: ActionSuggestion[];
  status: TurnStatus;
  errorMessage?: string;
}

export function createEmptyTurn(): AssistantTurn {
  return { text: "", thinking: [], suggestions: [], status: "streaming" };
}

function updateThinkingStep(
  thinking: ThinkingStep[],
  toolCallId: string,
  patch: Partial<ThinkingStep>
): ThinkingStep[] {
  return thinking.map((step) => (step.toolCallId === toolCallId ? { ...step, ...patch } : step));
}

/**
 * Pure reducer turning the AgentEvent SSE stream into the UI state for one
 * assistant turn -- this is exactly what a frontend consuming
 * POST /v1/execution needs to do: accumulate text-delta into visible text,
 * track tool-call/-result/-error as a "thinking" trace, and surface
 * suggestions once they arrive.
 */
export function applyAgentEvent(turn: AssistantTurn, event: AgentEvent): AssistantTurn {
  switch (event.type) {
    case "text-delta":
      return { ...turn, text: turn.text + event.delta };

    case "tool-call":
      return {
        ...turn,
        thinking: [
          ...turn.thinking,
          { toolCallId: event.toolCallId, toolName: event.toolName, input: event.input, status: "calling" },
        ],
      };

    case "tool-result":
      return {
        ...turn,
        thinking: updateThinkingStep(turn.thinking, event.toolCallId, { output: event.output, status: "done" }),
      };

    case "tool-error":
      return {
        ...turn,
        thinking: updateThinkingStep(turn.thinking, event.toolCallId, { error: event.error, status: "error" }),
      };

    case "suggestions":
      return { ...turn, suggestions: event.suggestions };

    case "finish":
      return turn.status === "error" ? turn : { ...turn, status: "done" };

    case "error":
      return { ...turn, status: "error", errorMessage: event.message };

    case "start":
    case "text-start":
    case "text-end":
      return turn;

    default:
      return turn;
  }
}
