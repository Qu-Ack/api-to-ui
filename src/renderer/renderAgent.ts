import type OpenAI from "openai";
import type { ComposedRender, ComponentName, RenderInstruction, ToolResult } from "../types.js";
import {
  getToolsForComponents,
  parseRenderInstructions,
} from "./componentRegistry.js";
import {
  pickCompositionTool,
  getComposition,
  COMPOSITION_REGISTRY,
} from "./compositionRegistry.js";

// ── Prop coercion ────────────────────────────────────────────────────────────

function toStr(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function coerceProps(component: ComponentName, raw: Record<string, unknown>): Record<string, unknown> {
  switch (component) {
    case "DataTable": {
      const columns = Array.isArray(raw.columns) ? raw.columns.map(String) : [];
      const rows = Array.isArray(raw.rows)
        ? raw.rows.map((row) => {
            const r = typeof row === "object" && row !== null ? row : {};
            return Object.fromEntries(
              Object.entries(r as object).map(([k, v]) => [String(k), toStr(v)])
            );
          })
        : [];
      return {
        title: raw.title ?? undefined,
        columns,
        rows,
        emptyMessage: raw.emptyMessage ?? undefined,
        displayAs: raw.displayAs ?? undefined,
      };
    }
    case "DetailCard": {
      const fields = Array.isArray(raw.fields)
        ? raw.fields.map((f) => {
            const field = typeof f === "object" && f !== null ? (f as Record<string, unknown>) : {};
            return { label: toStr(field.label), value: toStr(field.value) };
          })
        : [];
      return { title: raw.title ?? undefined, fields };
    }
    case "ConfirmationBanner": {
      const validTypes = ["success", "error", "info"] as const;
      const t = validTypes.includes(raw.type as never) ? raw.type : "info";
      return { type: t, message: toStr(raw.message), details: raw.details ? toStr(raw.details) : undefined };
    }
    case "StatsList": {
      const items = Array.isArray(raw.items)
        ? raw.items.map((i) => {
            const item = typeof i === "object" && i !== null ? (i as Record<string, unknown>) : {};
            return { label: toStr(item.label), value: toStr(item.value) };
          })
        : [];
      return { title: raw.title ?? undefined, items };
    }
    case "KanbanBoard": {
      const columns = Array.isArray(raw.columns)
        ? raw.columns.map((col) => {
            const c = typeof col === "object" && col !== null ? (col as Record<string, unknown>) : {};
            const cards = Array.isArray(c.cards)
              ? c.cards.map((card) => {
                  const k = typeof card === "object" && card !== null ? (card as Record<string, unknown>) : {};
                  return {
                    title: toStr(k.title),
                    subtitle: k.subtitle ? toStr(k.subtitle) : undefined,
                    tags: Array.isArray(k.tags) ? k.tags.map(toStr) : undefined,
                  };
                })
              : [];
            return { name: toStr(c.name), cards };
          })
        : [];
      return { title: raw.title ?? undefined, columns };
    }
    case "StatsChart": {
      const validTypes = ["bar", "pie"] as const;
      const chartType = validTypes.includes(raw.type as never) ? raw.type : "bar";
      const items = Array.isArray(raw.items)
        ? raw.items.map((i) => {
            const item = typeof i === "object" && i !== null ? (i as Record<string, unknown>) : {};
            const raw_val = item.value;
            const value =
              typeof raw_val === "number"
                ? raw_val
                : typeof raw_val === "string"
                ? parseFloat(raw_val)
                : 0;
            return { label: toStr(item.label), value: isNaN(value) ? 0 : value };
          })
        : [];
      return { title: raw.title ?? undefined, items, type: chartType };
    }
    case "EmptyState":
      return { message: toStr(raw.message), hint: raw.hint ? toStr(raw.hint) : undefined };
    case "JsonViewer":
      return { title: raw.title ?? undefined, data: raw.data ?? raw };
    default:
      return raw;
  }
}

// ── Step 1: pick composition ──────────────────────────────────────────────────

async function pickComposition(
  openai: OpenAI,
  userIntent: string,
  toolResults: { operationId: string; data: unknown }[]
): Promise<{ name: string; isViewChange: boolean }> {
  const dataContext = toolResults
    .map((r) => `[${r.operationId}]: ${JSON.stringify(r.data).slice(0, 800)}`)
    .join("\n");

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    tool_choice: { type: "function", function: { name: "pickComposition" } },
    tools: [pickCompositionTool()],
    messages: [
      {
        role: "system",
        content: `You are a UI composition selector. Pick the best composition for the API data and user intent.\n\nAvailable compositions:\n${COMPOSITION_REGISTRY.map((c) => `- "${c.name}": ${c.description}`).join("\n")}\n\nKey rules:\n- If the user mentions BOTH a chart/graph/stats AND a table/list → always pick "list-with-stats"\n- If the user mentions ONLY a chart/graph with no table → pick "stats-chart"\n- If the user mentions left/right, sidebar, or two columns → pick "split-view"\n- If the user mentions kanban, board, or grouping by status → pick "kanban-board"\n\nSet isViewChange=true if the user explicitly described a layout or display format preference (e.g. "as a chart", "show as kanban", "on the left/right", "as cards"). Set isViewChange=false if you are choosing based on data shape alone.`,
      },
      {
        role: "user",
        content: `User asked: "${userIntent}"\n\nAPI data:\n${dataContext || "(no API calls were made)"}`,
      },
    ],
  });

  const toolCall = response.choices[0].message.tool_calls?.[0];
  if (!toolCall) return { name: "fallback", isViewChange: false };

  try {
    const args = JSON.parse(toolCall.function.arguments) as { name: string; isViewChange: boolean };
    return { name: args.name ?? "fallback", isViewChange: args.isViewChange ?? false };
  } catch {
    return { name: "fallback", isViewChange: false };
  }
}

// ── Step 2: fill slots ───────────────────────────────────────────────────────

async function fillSlots(
  openai: OpenAI,
  userIntent: string,
  toolResults: { operationId: string; data: unknown }[],
  compositionName: string,
  sourceResources: string[]
): Promise<RenderInstruction[]> {
  const composition = getComposition(compositionName);
  if (!composition) return [];

  const dataContext = toolResults
    .map((r) => `[${r.operationId}]: ${JSON.stringify(r.data).slice(0, 1200)}`)
    .join("\n");

  const slotDescriptions = composition.slots
    .map((s) => `- Slot "${s.name}" (${s.required ? "required" : "optional"}): ${s.description} Accepts: ${s.accepts.join(", ")}.`)
    .join("\n");

  const allInstructions: RenderInstruction[] = [];

  for (const slot of composition.slots) {
    const tools = getToolsForComponents(slot.accepts as ComponentName[]);
    if (tools.length === 0) continue;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      tool_choice: "auto",
      tools,
      messages: [
        {
          role: "system",
          content: `You are a UI slot filler. You are filling the "${slot.name}" slot of the "${compositionName}" composition.\n\nAll slots in this composition:\n${slotDescriptions}\n\nCoercion rules:\n- Convert booleans to "Yes"/"No"\n- Format ISO dates as readable strings (e.g. "Jun 26, 2024")\n- Flatten nested objects to their most meaningful field\n- Convert arrays to comma-separated strings\n- Omit null/undefined values`,
        },
        {
          role: "user",
          content: `User asked: "${userIntent}"\n\nAPI data:\n${dataContext || "(no API calls were made)"}\n\nFill the "${slot.name}" slot now. ${slot.required ? "This slot is required." : "Skip this tool call if the slot is not relevant."}`,
        },
      ],
    });

    const toolCalls = response.choices[0].message.tool_calls;
    if (!toolCalls || toolCalls.length === 0) continue;

    const parsed = parseRenderInstructions(toolCalls, slot.name);
    const coerced = parsed.map((ri) => ({
      ...ri,
      props: coerceProps(ri.component, { ...ri.props, ...(slot.defaultProps ?? {}) }),
      sourceResources,
    }));

    allInstructions.push(...coerced);
  }

  return allInstructions;
}

// ── Public API ───────────────────────────────────────────────────────────────

export interface RenderResult {
  composed: ComposedRender | null;
  isViewChange: boolean;
}

export async function getRenderInstructions(
  openai: OpenAI,
  userIntent: string,
  toolResults: ToolResult[],
  compositionId: string,
  forceCompositionName?: string
): Promise<RenderResult> {
  if (toolResults.length === 0) return { composed: null, isViewChange: false };

  const sourceResources = [...new Set(toolResults.map((r) => r.resource ?? "unknown"))];

  let compositionName: string;
  let isViewChange: boolean;

  if (forceCompositionName) {
    // Exact name fast-path — user typed the name directly, always a view change
    compositionName = forceCompositionName;
    isViewChange = true;
  } else {
    const picked = await pickComposition(openai, userIntent, toolResults);
    compositionName = picked.name;
    isViewChange = picked.isViewChange;
  }

  const composition = getComposition(compositionName);
  if (!composition) return { composed: null, isViewChange };

  const renders = await fillSlots(openai, userIntent, toolResults, compositionName, sourceResources);

  if (renders.length === 0) {
    return {
      composed: {
        compositionId,
        compositionName: "fallback",
        layout: "stack",
        renders: [
          {
            component: "JsonViewer",
            slot: "raw",
            props: coerceProps("JsonViewer", { data: toolResults.map((r) => r.data) }),
            sourceResources,
          },
        ],
        sourceResources,
      },
      isViewChange,
    };
  }

  return {
    composed: {
      compositionId,
      compositionName,
      layout: composition.layout,
      renders,
      sourceResources,
    },
    isViewChange,
  };
}
