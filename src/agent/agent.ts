import OpenAI from "openai";
import type { ActiveChatResult, ActiveLayout, LayoutSlotState, ToolResult } from "../types.js";
import type { ToolRegistry } from "../registry/toolRegistry.js";
import { executeToolCall } from "../executor/httpExecutor.js";
import { runDirector } from "../renderer/director.js";
import { applySlotDecisions } from "../renderer/slotTransformer.js";
import { refreshSlot } from "../renderer/slotRefresher.js";
import { LAYOUT_MAP, DEFAULT_LAYOUT_ID, INVALIDATION_MAP } from "../catalog/index.js";

const MAX_TOOL_ROUNDS = 10;
const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// ── Layout helpers ────────────────────────────────────────────────────────────

function buildEmptyLayout(): ActiveLayout {
  const def = LAYOUT_MAP[DEFAULT_LAYOUT_ID];
  return {
    layoutId: DEFAULT_LAYOUT_ID,
    slots: def.slots.map((s) => ({
      slotId: s.id,
      row: s.row,
      col: s.col,
      render: null,
      dataState: null,
    })),
    sourceResources: [],
  };
}

function mergeRefreshedSlots(layout: ActiveLayout, updated: LayoutSlotState[]): ActiveLayout {
  const byId = new Map(updated.map((s) => [s.slotId, s]));
  return {
    ...layout,
    slots: layout.slots.map((s) => byId.get(s.slotId) ?? s),
  };
}

// ── System prompt ─────────────────────────────────────────────────────────────

function buildSystemPrompt(registry: ToolRegistry, canvas: ActiveLayout): string {
  const slotLines = canvas.slots
    .map((s) => `- (${s.row},${s.col}): ${s.render?.component ?? "empty"}`)
    .join("\n");

  return `You are a helpful assistant that interacts with an API on behalf of the user.
You have access to tools that correspond to real API endpoints. Use them to fulfill the user's requests.

You are connected to a visual render panel divided into a ${canvas.layoutId} grid. Whenever you
fetch data from the API, it is automatically rendered as interactive UI components in the appropriate
grid slot. You do NOT need to format data as text — just call the right tool and the UI handles it.

Guidelines:
- When the user asks to see, show, display, list, or render data — call the appropriate API tool.
- When the user asks to change what's displayed ("show as kanban", "put a chart in the top right") —
  call the API tool if needed; the grid will be updated automatically.
- For write operations (create, update, delete), confirm what you did after the call.
- If you need an ID or other parameter the user didn't provide, call a list or search tool first.
- Keep text responses short — the visual panel handles the heavy lifting.

Render panel (${canvas.layoutId}):
${slotLines}

Available API tools:
${registry.summary()}`;
}

// ── Resource helpers ──────────────────────────────────────────────────────────

function extractResource(path: string): string {
  return path.split("/").find((s) => s && !s.startsWith("{")) ?? "unknown";
}

// ── Stored GET request ────────────────────────────────────────────────────────

interface StoredGetRequest {
  operationId: string;
  args: Record<string, unknown>;
}

// ── Fast-path invalidation refresh ───────────────────────────────────────────

async function runInvalidationRefresh(
  mutationOperationIds: string[],
  currentLayout: ActiveLayout,
  registry: ToolRegistry
): Promise<ActiveLayout> {
  const mutatedTags = new Set(
    mutationOperationIds.flatMap((op) => INVALIDATION_MAP[op] ?? [])
  );
  if (mutatedTags.size === 0) return currentLayout;

  const affectedSlots = currentLayout.slots.filter((s) =>
    s.dataState?.resourceTags.some((tag) => mutatedTags.has(tag))
  );
  if (affectedSlots.length === 0) return currentLayout;

  console.log(
    `[Invalidation] tags=${[...mutatedTags].join(",")} → refreshing slots: ` +
    affectedSlots.map((s) => s.slotId).join(", ")
  );

  const results = await Promise.all(affectedSlots.map((s) => refreshSlot(s, registry)));
  results
    .filter((r) => !r.refreshed)
    .forEach((r) =>
      console.warn(`[SlotRefresher] Failed to refresh slot ${r.slot.slotId} — retaining stale data`)
    );

  return mergeRefreshedSlots(currentLayout, results.map((r) => r.slot));
}

// ── Agent ─────────────────────────────────────────────────────────────────────

export class Agent {
  private openai: OpenAI;
  private registry: ToolRegistry;
  private history: OpenAI.ChatCompletionMessageParam[] = [];

  private activeLayout: ActiveLayout = buildEmptyLayout();
  private layoutSourceRequests: StoredGetRequest[] = [];
  private lastUserMessage: string = "";

  constructor(apiKey: string, registry: ToolRegistry) {
    this.openai = new OpenAI({ apiKey });
    this.registry = registry;
    this.history.push({
      role: "system",
      content: buildSystemPrompt(registry, this.activeLayout),
    });
  }

  private refreshSystemPrompt(): void {
    this.history[0] = {
      role: "system",
      content: buildSystemPrompt(this.registry, this.activeLayout),
    };
  }

  async chat(userMessage: string): Promise<ActiveChatResult> {
    this.lastUserMessage = userMessage;
    this.refreshSystemPrompt();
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

              collectedResults.push({
                operationId: tc.function.name,
                data: result.data,
                method,
                resource: extractResource(entry?.endpoint.path ?? ""),
              });

              if (method === "GET") {
                let parsedArgs: Record<string, unknown> = {};
                try { parsedArgs = JSON.parse(tc.function.arguments) as Record<string, unknown>; } catch { /* empty args */ }
                turnGetRequests.push({ operationId: tc.function.name, args: parsedArgs });
              }
            }

            const content = result.error
              ? JSON.stringify({ error: result.error })
              : JSON.stringify({ status: result.status, data: result.data });

            return { role: "tool" as const, tool_call_id: tc.id, content };
          })
        );

        for (const tr of toolResults) this.history.push(tr);
        continue;
      }

      const text = message.content ?? "";

      const mutationResults = collectedResults.filter((r) => MUTATION_METHODS.has(r.method));
      const mutatedResources = [...new Set(mutationResults.map((r) => r.resource))];

      const getResults = collectedResults.filter((r) => r.method === "GET");
      const hasNewGetData = getResults.length > 0;
      const hasMutations = mutationResults.length > 0;

      if (hasNewGetData) {
        // New data — run the Director
        this.layoutSourceRequests = turnGetRequests;
        try {
          this.activeLayout = await this.runDirectorPipeline(getResults, turnGetRequests, userMessage);
          this.refreshSystemPrompt();
        } catch (err) {
          console.error("[Director pipeline] Failed:", err);
        }
      } else if (hasMutations && this.activeLayout.slots.some((s) => s.dataState !== null)) {
        // Mutation only — fast-path invalidation refresh, no LLM calls
        try {
          this.activeLayout = await runInvalidationRefresh(
            mutationResults.map((r) => r.operationId),
            this.activeLayout,
            this.registry
          );
          this.refreshSystemPrompt();
        } catch (err) {
          console.error("[InvalidationRefresh] Failed:", err);
        }
      } else if (this.layoutSourceRequests.length > 0) {
        // View-change turn — replay prior GET requests through the Director
        const replayed = await this.replayGetRequests(this.layoutSourceRequests);
        if (replayed.length > 0) {
          try {
            this.activeLayout = await this.runDirectorPipeline(
              replayed,
              this.layoutSourceRequests,
              userMessage
            );
            this.refreshSystemPrompt();
          } catch (err) {
            console.error("[Director pipeline view-change] Failed:", err);
          }
        }
      }

      return { text, activeLayout: this.activeLayout, mutatedResources };
    }

    return {
      text: "I reached the maximum number of steps without a final answer. Please try a simpler query.",
      activeLayout: this.activeLayout,
      mutatedResources: [],
    };
  }

  /** Background refresh — fast-path only, no LLM calls. */
  async refresh(): Promise<{ activeLayout: ActiveLayout }> {
    const occupiedSlots = this.activeLayout.slots.filter((s) => s.dataState !== null);
    if (occupiedSlots.length === 0) return { activeLayout: this.activeLayout };

    const results = await Promise.all(occupiedSlots.map((s) => refreshSlot(s, this.registry)));
    results
      .filter((r) => !r.refreshed)
      .forEach((r) => console.warn(`[SlotRefresher refresh] Failed for slot ${r.slot.slotId}`));

    this.activeLayout = mergeRefreshedSlots(this.activeLayout, results.map((r) => r.slot));
    this.refreshSystemPrompt();
    return { activeLayout: this.activeLayout };
  }

  private async runDirectorPipeline(
    getResults: ToolResult[],
    storedRequests: StoredGetRequest[],
    userMessage: string
  ): Promise<ActiveLayout> {
    const decisions = await runDirector(
      getResults,
      this.activeLayout,
      userMessage,
      this.openai,
      this.registry
    );

    console.log(
      `[Director] ${decisions.length} decision(s):`,
      decisions.map((d) => `${d.slotId}=${d.sourcePath}→${d.component}`).join(" ") || "(none)"
    );

    if (decisions.length === 0) return this.activeLayout;

    const dataByOp = new Map(getResults.map((r) => [r.operationId, r.data]));
    const sourceArgsByOp = new Map(storedRequests.map((r) => [r.operationId, r.args]));

    const layout = await applySlotDecisions(
      decisions,
      dataByOp,
      this.activeLayout,
      sourceArgsByOp
    );

    console.log(
      `[SlotTransformer] slots:`,
      layout.slots.map((s) => `(${s.row},${s.col})=${s.render?.component ?? "null"}`).join(" ")
    );

    return layout;
  }

  private async replayGetRequests(requests: StoredGetRequest[]): Promise<ToolResult[]> {
    const results: ToolResult[] = [];
    for (const req of requests) {
      const result = await executeToolCall(
        this.registry,
        req.operationId,
        JSON.stringify(req.args)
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
    this.activeLayout = buildEmptyLayout();
    this.layoutSourceRequests = [];
    this.lastUserMessage = "";
    this.history = [
      { role: "system", content: buildSystemPrompt(this.registry, this.activeLayout) },
    ];
  }
}
