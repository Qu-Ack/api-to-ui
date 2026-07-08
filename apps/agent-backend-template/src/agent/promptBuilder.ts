import type { ToolSetArtifact } from "../types.js";
import type { AgentChatMessage, AgentRequest } from "./types.js";

const DEFAULT_SYSTEM_PROMPT =
  "You are a helpful assistant that interacts with an API on behalf of the user. " +
  "You have access to tools that correspond to real API endpoints — use them to fulfill the user's requests.";

/**
 * Appended to every system prompt (default or project-supplied) so a custom
 * `artifact.model.systemPrompt` can't accidentally drop this. Without it,
 * models tend to guess values for optional filter/query parameters even on
 * unqualified requests (e.g. calling `listTodos` with `completed: false` when
 * the user just said "show my todos"), silently truncating the result set
 * the rest of the pipeline (including the Director) then renders as if it
 * were the whole thing.
 */
const TOOL_USAGE_GUIDANCE =
  "When calling a tool, only set an optional parameter if the user's request explicitly implies that " +
  "filter or value. For general or ambiguous requests (e.g. \"show my todos\", \"list the items\"), omit " +
  "optional filter parameters entirely so the tool returns the full, unfiltered result set.";

function buildSystemPrompt(artifact: ToolSetArtifact, request: AgentRequest): string {
  const base = `${artifact.model.systemPrompt ?? DEFAULT_SYSTEM_PROMPT}\n\n${TOOL_USAGE_GUIDANCE}`;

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
