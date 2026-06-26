import OpenAI from "openai";
import type { ChatResult } from "../types.js";
import type { ToolRegistry } from "../registry/toolRegistry.js";
import { executeToolCall } from "../executor/httpExecutor.js";
import { getRenderInstructions } from "../renderer/renderAgent.js";

const MAX_TOOL_ROUNDS = 10;

function buildSystemPrompt(registry: ToolRegistry): string {
  return `You are a helpful assistant that interacts with an API on behalf of the user.
You have access to tools that correspond to real API endpoints. Use them to fulfill the user's requests.

Guidelines:
- When the user asks for data, call the appropriate tool and present the results clearly.
- For write operations (create, update, delete), confirm what you did after the call.
- If you need an ID or other parameter that the user didn't provide, first try to resolve it
  by calling a list or search tool. Only ask the user for the value if no tool can help.
- If an operation is genuinely impossible given the available tools, explain why clearly.
- Always summarize API responses in a human-readable way — don't dump raw JSON at the user
  unless they specifically ask for it.

Available API tools:
${registry.summary()}`;
}

export class Agent {
  private openai: OpenAI;
  private registry: ToolRegistry;
  private history: OpenAI.ChatCompletionMessageParam[] = [];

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

    const collectedResults: { operationId: string; data: unknown }[] = [];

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
              collectedResults.push({
                operationId: tc.function.name,
                data: result.data,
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

      const composed = await getRenderInstructions(
        this.openai,
        userMessage,
        collectedResults
      );

      return { text, composed };
    }

    return {
      text: "I reached the maximum number of steps without a final answer. Please try a simpler query.",
      composed: null,
    };
  }

  resetHistory(): void {
    this.history = [this.history[0]];
  }
}
