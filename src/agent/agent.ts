import crypto from "node:crypto";
import OpenAI from "openai";
import type { ChatResult, ComposedRender, ToolResult } from "../types.js";
import type { ToolRegistry } from "../registry/toolRegistry.js";
import { executeToolCall } from "../executor/httpExecutor.js";
import { getRenderInstructions } from "../renderer/renderAgent.js";
import {
  extractExactCompositionName,
  looksLikeViewChangeRequest,
  getCompatibleCompositions,
} from "../renderer/compositionRegistry.js";

const MAX_TOOL_ROUNDS = 10;
const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const RESPONSE_KEY_SKIP = new Set([
  "id", "message", "error", "status", "success", "ok",
  "createdAt", "updatedAt", "created_at", "updated_at",
]);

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
- When the user describes a layout or asks to change how data is displayed ("show as cards", "give me a table", "I don't like this, use kanban", "just a table please") — the render panel will automatically switch to the requested layout. Acknowledge the change briefly. Do NOT say you cannot change the layout.
- When the user describes a layout ("stats on top", "show as cards", "split view") — still call
  the API tool to fetch the data if needed. The layout hint is handled separately; your job is to get the data.
- For write operations (create, update, delete), confirm what you did after the call.
- If you need an ID or other parameter that the user didn't provide, first try to resolve it
  by calling a list or search tool. Only ask the user for the value if no tool can help.
- When the user uses possessive language ("my todos", "my orders", "my profile", "my account")
  and the request implies a specific scope that requires identifying information (a user, account,
  tenant, team, etc.) that has NOT been established in this conversation, ask for that information
  BEFORE making the API call. The question should be natural — ask only what is needed to proceed.
  Do not assume a default, do not fetch unfiltered data on their behalf, and do not invent an ID.
- If an operation is genuinely impossible given the available tools, explain why clearly.
- Keep text responses short — the visual panel handles the heavy lifting.

Available API tools:
${registry.summary()}`;
}

/** Extract the first non-path-param segment as a resource name. */
function extractResource(path: string): string {
  return path.split("/").find((s) => s && !s.startsWith("{")) ?? "unknown";
}

/** Second-pass: inspect mutation response body for additional affected resources. */
function extractResourcesFromResponse(data: unknown, primary: string): string[] {
  const extras: string[] = [];
  if (data && typeof data === "object" && !Array.isArray(data)) {
    for (const key of Object.keys(data as object)) {
      if (
        !RESPONSE_KEY_SKIP.has(key) &&
        typeof (data as Record<string, unknown>)[key] === "object"
      ) {
        extras.push(key);
      }
    }
  }
  return [primary, ...extras];
}

interface StoredGetRequest {
  operationId: string;
  args: string;
}

interface CompositionMeta {
  requests: StoredGetRequest[];
  compositionName: string;
  userIntent: string;
}

export class Agent {
  private openai: OpenAI;
  private registry: ToolRegistry;
  private history: OpenAI.ChatCompletionMessageParam[] = [];
  private compositionStore = new Map<string, CompositionMeta>();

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

    const collectedResults: ToolResult[] = [];
    const turnGetRequests: StoredGetRequest[] = [];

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
              const method = entry?.endpoint.method ?? "GET";
              const path = entry?.endpoint.path ?? "";
              const resource = extractResource(path);

              collectedResults.push({
                operationId: tc.function.name,
                data: result.data,
                method,
                resource,
              });

              if (method === "GET") {
                turnGetRequests.push({
                  operationId: tc.function.name,
                  args: tc.function.arguments,
                });
              }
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

      // Compute mutated resources from this turn's mutation calls (two-pass)
      const mutationResults = collectedResults.filter((r) =>
        MUTATION_METHODS.has(r.method)
      );
      const mutatedResources = [
        ...new Set(
          mutationResults.flatMap((r) =>
            extractResourcesFromResponse(r.data, r.resource)
          )
        ),
      ];

      // Only GET results are renderable; skip render agent for mutation-only turns
      const getResults = collectedResults.filter((r) => r.method === "GET");

      // Fast-path: user typed an exact composition name
      const exactComposition = extractExactCompositionName(userMessage) ?? undefined;

      // Find the most recent composition with GET data for view-change-only turns
      const lastCompositionId = [...this.compositionStore.keys()].at(-1);
      const lastMeta = lastCompositionId
        ? this.compositionStore.get(lastCompositionId)
        : undefined;

      const hasNewGetData = getResults.length > 0;
      const isViewChangeRequest = looksLikeViewChangeRequest(userMessage);
      const hasPriorData = lastMeta !== undefined;

      // Run the render agent when there is new GET data, OR when the message looks like
      // a view change and we have prior data to re-render.
      const shouldRender = hasNewGetData || (isViewChangeRequest && hasPriorData);

      let composed: ComposedRender | null = null;
      let isViewChange = false;
      let compositionId: string | undefined;

      if (shouldRender) {
        compositionId = crypto.randomUUID();
        const resultsForRender = hasNewGetData ? getResults : await this.replayGetRequests(lastMeta!);

        try {
          const result = await getRenderInstructions(
            this.openai,
            userMessage,
            resultsForRender,
            compositionId,
            exactComposition
          );
          composed = result.composed;
          isViewChange = result.isViewChange;
        } catch (err) {
          console.error("[RenderAgent] Failed to get render instructions:", err);
        }

        if (composed && compositionId) {
          const getRequestsToStore = hasNewGetData ? turnGetRequests : lastMeta!.requests;
          this.compositionStore.set(compositionId, {
            requests: getRequestsToStore,
            compositionName: composed.compositionName,
            userIntent: userMessage,
          });
        }
      }

      const resultsForCompatibility = hasNewGetData
        ? getResults
        : isViewChangeRequest && hasPriorData
        ? await this.replayGetRequests(lastMeta!)
        : [];

      const availableCompositions =
        resultsForCompatibility.length > 0
          ? getCompatibleCompositions(
              resultsForCompatibility,
              composed?.compositionName ?? "fallback"
            )
          : [];

      // isRerender: replace the last panel entry when the user is changing the view
      // (either LLM detected layout intent, or exact name was provided)
      const isRerender = isViewChange || exactComposition !== undefined;
      return { text, composed, availableCompositions, mutatedResources, isRerender };
    }

    return {
      text: "I reached the maximum number of steps without a final answer. Please try a simpler query.",
      composed: null,
      availableCompositions: [],
      mutatedResources: [],
      isRerender: false,
    };
  }

  /** Cycle to a different composition name using the most recent turn's GET data. */
  async rerender(compositionName: string): Promise<ComposedRender | null> {
    const lastId = [...this.compositionStore.keys()].at(-1);
    if (!lastId) return null;
    const meta = this.compositionStore.get(lastId)!;
    const freshResults = await this.replayGetRequests(meta);
    if (freshResults.length === 0) return null;
    const newCompositionId = crypto.randomUUID();
    const { composed } = await getRenderInstructions(
      this.openai,
      meta.userIntent,
      freshResults,
      newCompositionId,
      compositionName
    );
    if (composed) {
      this.compositionStore.set(newCompositionId, {
        requests: meta.requests,
        compositionName,
        userIntent: meta.userIntent,
      });
    }
    return composed;
  }

  async refresh(compositionId: string): Promise<ComposedRender | null> {
    const meta = this.compositionStore.get(compositionId);
    if (!meta || meta.requests.length === 0) return null;

    const freshResults = await this.replayGetRequests(meta);
    if (freshResults.length === 0) return null;

    const newCompositionId = crypto.randomUUID();
    const { composed } = await getRenderInstructions(
      this.openai,
      meta.userIntent,
      freshResults,
      newCompositionId,
      meta.compositionName
    );

    if (composed) {
      // Replace the old entry under the original compositionId so the frontend ID stays stable
      this.compositionStore.set(compositionId, {
        ...meta,
        compositionName: composed.compositionName,
      });
      // Return with the original compositionId so App.tsx can swap it in place
      return { ...composed, compositionId };
    }
    return null;
  }

  /** Re-execute stored GET requests and return fresh ToolResults. */
  private async replayGetRequests(meta: CompositionMeta): Promise<ToolResult[]> {
    const results: ToolResult[] = [];
    for (const req of meta.requests) {
      const result = await executeToolCall(
        this.registry,
        req.operationId,
        req.args
      );
      if (!result.error && result.data !== null) {
        const entry = this.registry.lookup(req.operationId);
        results.push({
          operationId: req.operationId,
          data: result.data,
          method: "GET",
          resource: extractResource(entry?.endpoint.path ?? ""),
        });
      }
    }
    return results;
  }

  resetHistory(): void {
    this.history = [this.history[0]];
    this.compositionStore.clear();
  }
}
