import OpenAI from "openai";
import type { ChatResult, ComposedRender, ToolResult } from "../types.js";
import type { ToolRegistry } from "../registry/toolRegistry.js";
import { executeToolCall } from "../executor/httpExecutor.js";
import { getRenderInstructions } from "../renderer/renderAgent.js";
import {
  extractCompositionHint,
  getCompatibleCompositions,
} from "../renderer/compositionRegistry.js";

const MAX_TOOL_ROUNDS = 10;

function buildSystemPrompt(registry: ToolRegistry): string {
  return `You are a helpful assistant that interacts with an API on behalf of the user.
You have access to tools that correspond to real API endpoints. Use them to fulfill the user's requests.

You are connected to a visual render panel. Whenever you fetch data from the API, it is
automatically rendered as interactive UI components (tables, cards, stats, etc.) in a side panel
that the user can see. You do NOT need to format data as text — just call the right tool and the
UI handles the visual presentation.

Guidelines:
- When the user asks to see, show, display, list, or render data — call the appropriate API tool.
  The render panel will display it visually. Never say you cannot show visual elements.
- When the user describes a layout ("stats on top", "show as cards", "split view") — still call
  the API tool to fetch the data. The layout hint is handled separately; your job is to get the data.
- For write operations (create, update, delete), confirm what you did after the call.
- If you need an ID or other parameter that the user didn't provide, first try to resolve it
  by calling a list or search tool. Only ask the user for the value if no tool can help.
- If an operation is genuinely impossible given the available tools, explain why clearly.
- Keep text responses short — the visual panel handles the heavy lifting.

Available API tools:
${registry.summary()}`;
}

export class Agent {
  private openai: OpenAI;
  private registry: ToolRegistry;
  private history: OpenAI.ChatCompletionMessageParam[] = [];
  private lastToolResults: ToolResult[] = [];
  private lastUserIntent = "";

  constructor(apiKey: string, registry: ToolRegistry) {
    this.openai = new OpenAI({ apiKey });
    this.registry = registry;
    this.history.push({
      role: "system",
      content: buildSystemPrompt(registry),
    });
  }

  async chat(userMessage: string): Promise<ChatResult> {
    this.history.push({ role: "user", content: userMessage });
    this.lastUserIntent = userMessage;

    const collectedResults: ToolResult[] = [];

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await this.openai.chat.completions.create({
        model: "gpt-4o",
        messages: this.history,
        tools: this.registry.getTools(),
        tool_choice: "auto",
      });

      const choice = response.choices[0];
      const message = choice.message;

      this.history.push(message as OpenAI.ChatCompletionMessageParam);

      if (choice.finish_reason === "tool_calls" && message.tool_calls) {
        const toolResults = await Promise.all(
          message.tool_calls.map(async (tc) => {
            const result = await executeToolCall(
              this.registry,
              tc.function.name,
              tc.function.arguments
            );

            if (!result.error && result.data !== null) {
              const entry = this.registry.lookup(tc.function.name);
              collectedResults.push({
                operationId: tc.function.name,
                data: result.data,
                method: entry?.endpoint.method ?? "GET",
              });
            }

            const content = result.error
              ? JSON.stringify({ error: result.error })
              : JSON.stringify({ status: result.status, data: result.data });

            return {
              role: "tool" as const,
              tool_call_id: tc.id,
              content,
            };
          })
        );

        for (const tr of toolResults) {
          this.history.push(tr);
        }

        continue;
      }

      const text = message.content ?? "";

      // Check if user hinted at a specific composition
      const forceComposition = extractCompositionHint(userMessage) ?? undefined;

      // Persist fresh results so composition hints on later turns can reuse them.
      if (collectedResults.length > 0) {
        this.lastToolResults = collectedResults;
      }

      // Only run the render agent when:
      //   (a) this turn made actual API calls, OR
      //   (b) the user typed a composition hint and we have stored data to re-render
      // Never run it for pure conversational turns (no data, no hint) — that
      // would invent renders from stale data and wrong intent.
      const hasNewData = collectedResults.length > 0;
      const hasHintWithData = forceComposition !== undefined && this.lastToolResults.length > 0;
      const resultsForRender = hasNewData ? collectedResults : this.lastToolResults;

      let composed = null;
      if (hasNewData || hasHintWithData) {
        try {
          composed = await getRenderInstructions(
            this.openai,
            userMessage,
            resultsForRender,
            forceComposition
          );
        } catch (err) {
          console.error("[RenderAgent] Failed to get render instructions:", err);
        }
      }

      const availableCompositions =
        hasNewData || hasHintWithData
          ? getCompatibleCompositions(
              resultsForRender,
              composed?.compositionName ?? "fallback"
            )
          : [];

      return { text, composed, availableCompositions };
    }

    return {
      text: "I reached the maximum number of steps without a final answer. Please try a simpler query.",
      composed: null,
      availableCompositions: [],
    };
  }

  async rerender(compositionName: string): Promise<ComposedRender | null> {
    if (this.lastToolResults.length === 0) return null;
    return getRenderInstructions(
      this.openai,
      this.lastUserIntent,
      this.lastToolResults,
      compositionName
    );
  }

  resetHistory(): void {
    this.history = [this.history[0]];
    this.lastToolResults = [];
    this.lastUserIntent = "";
  }
}
