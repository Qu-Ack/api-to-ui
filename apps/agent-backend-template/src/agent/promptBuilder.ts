import type { ToolSetArtifact } from "../types.js";
import type { AgentChatMessage, AgentRequest } from "./types.js";

const DEFAULT_SYSTEM_PROMPT =
  "You are a helpful assistant that interacts with an API on behalf of the user. " +
  "You have access to tools that correspond to real API endpoints — use them to fulfill the user's requests.";

function buildSystemPrompt(artifact: ToolSetArtifact, request: AgentRequest): string {
  const base = artifact.model.systemPrompt ?? DEFAULT_SYSTEM_PROMPT;

  if (request.screenContext === undefined) {
    return base;
  }

  return `${base}\n\nCurrent screen context:\n${JSON.stringify(request.screenContext, null, 2)}`;
}

export interface BuiltPrompt {
  system: string;
  messages: AgentChatMessage[];
}

/**
 * Builds the LLM-facing prompt for a single execution turn. We are not
 * running any Director/rendering pipeline in this refactor, so this is only
 * responsible for producing what's needed to get a text/tool-calling
 * response back from the model — nothing UI-decision-related.
 */
export function buildPrompt(artifact: ToolSetArtifact, request: AgentRequest): BuiltPrompt {
  return {
    system: buildSystemPrompt(artifact, request),
    messages: [...request.chatHistory, { role: "user", content: request.userQuery }],
  };
}
