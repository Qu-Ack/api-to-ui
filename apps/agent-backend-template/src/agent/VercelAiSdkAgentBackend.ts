import { stepCountIs, streamText, type ToolSet } from "ai";
import { applyDecisions } from "../renderer/applyDecisions.js";
import { parseActiveLayout } from "../catalog/layouts.js";
import type { ToolSetArtifact } from "../types.js";
import { runDirector, type ToolCallResult } from "./director.js";
import type { EventAdapter } from "./EventAdapter.js";
import type { LLMProvider } from "./LLMProvider.js";
import { buildPrompt } from "./promptBuilder.js";
import { suggestNextActions } from "./suggestions.js";
import type { AgentBackend, AgentEvent, AgentRequest } from "./types.js";
import type { VercelAiSdkStreamPart } from "./VercelAiSdkEventStreamAdapter.js";

/** Mirrors the old single-tenant agent's MAX_TOOL_ROUNDS. */
const MAX_STEPS = 10;

function stringifyError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Vercel AI SDK implementation of AgentBackend. The model/provider choice is
 * resolved at execution time from the project's stored ToolSetModelConfig
 * (artifact.model.provider) against whichever LLMProviders were wired in —
 * this class has no hardcoded dependency on OpenAI or any other provider.
 */
export class VercelAiSdkAgentBackend implements AgentBackend {
  constructor(
    private readonly artifact: ToolSetArtifact,
    private readonly toolSet: ToolSet,
    private readonly adapter: EventAdapter<VercelAiSdkStreamPart, AgentEvent>,
    private readonly providers: LLMProvider[]
  ) {}

  async *execute(request: AgentRequest, signal: AbortSignal): AsyncIterable<AgentEvent> {
    yield { type: "start", sessionId: request.sessionId };

    const provider = this.providers.find((p) => p.id === this.artifact.model.provider);
    if (!provider) {
      yield { type: "error", message: `Unsupported model provider: "${this.artifact.model.provider}"` };
      return;
    }

    try {
      const model = provider.resolveModel(this.artifact.model.modelId);
      const { system, messages } = buildPrompt(this.artifact, request);

      const result = streamText({
        model,
        system,
        messages,
        tools: this.toolSet,
        temperature: this.artifact.model.temperature,
        stopWhen: stepCountIs(MAX_STEPS),
        abortSignal: signal,
      });

      const calledToolNames: string[] = [];
      const inputsByCallId = new Map<string, unknown>();
      const toolResults: ToolCallResult[] = [];

      for await (const part of result.fullStream as AsyncIterable<VercelAiSdkStreamPart>) {
        for (const event of this.adapter.adapt(part)) {
          if (event.type === "tool-call") {
            calledToolNames.push(event.toolName);
            inputsByCallId.set(event.toolCallId, event.input);
          } else if (event.type === "tool-result") {
            toolResults.push({
              toolName: event.toolName,
              input: inputsByCallId.get(event.toolCallId),
              output: event.output,
            });
          }
          yield event;
        }
      }

      const toolsByName = new Map(this.artifact.tools.map((t) => [t.name, t]));
      const hadNewGetData = toolResults.some((r) => toolsByName.get(r.toolName)?.endpoint.method === "GET");

      if (hadNewGetData) {
        yield { type: "layout-pending" };
        const currentLayout = parseActiveLayout(request.screenContext);
        const decisions = await runDirector(toolResults, currentLayout, request.userQuery, this.artifact.tools, model);
        const dataByOp = new Map(toolResults.map((r) => [r.toolName, r.output]));
        const layout = applyDecisions(decisions, dataByOp, currentLayout);
        yield { type: "layout", layout };
      }

      const suggestions = suggestNextActions(this.artifact.tools, calledToolNames);
      if (suggestions.length > 0) {
        yield { type: "suggestions", suggestions };
      }
    } catch (err) {
      yield { type: "error", message: stringifyError(err) };
    }
  }
}
