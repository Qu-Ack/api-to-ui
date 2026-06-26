import type OpenAI from "openai";
import type { ComposedRender, ComponentName, RenderInstruction } from "../types.js";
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
): Promise<string> {
  const dataContext = toolResults
    .map((r) => `[${r.operationId}]: ${JSON.stringify(r.data).slice(0, 800)}`)
    .join("\n");

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    tool_choice: { type: "function", function: { name: "pickComposition" } },
    tools: [pickCompositionTool()],
    messages: [
      {
        role: "system",
        content: `You are a UI composition selector. Based on the user's intent and the API data returned, pick the most appropriate composition from the registry.\n\nAvailable compositions:\n${COMPOSITION_REGISTRY.map((c) => `- "${c.name}": ${c.description}`).join("\n")}`,
      },
      {
        role: "user",
        content: `User asked: "${userIntent}"\n\nAPI data:\n${dataContext || "(no API calls were made)"}`,
      },
    ],
  });

  const toolCall = response.choices[0].message.tool_calls?.[0];
  if (!toolCall) return "fallback";

  try {
    const args = JSON.parse(toolCall.function.arguments) as { name: string };
    return args.name ?? "fallback";
  } catch {
    return "fallback";
  }
}

// ── Step 2: fill slots ───────────────────────────────────────────────────────

async function fillSlots(
  openai: OpenAI,
  userIntent: string,
  toolResults: { operationId: string; data: unknown }[],
  compositionName: string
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
      // Merge slot-level defaultProps (e.g. displayAs: "cards" for cards-grid)
      props: coerceProps(ri.component, { ...ri.props, ...(slot.defaultProps ?? {}) }),
    }));

    allInstructions.push(...coerced);
  }

  return allInstructions;
}

// ── Public API ───────────────────────────────────────────────────────────────

export async function getRenderInstructions(
  openai: OpenAI,
  userIntent: string,
  toolResults: { operationId: string; data: unknown }[],
  forceCompositionName?: string
): Promise<ComposedRender | null> {
  if (toolResults.length === 0) return null;

  const compositionName = forceCompositionName
    ?? await pickComposition(openai, userIntent, toolResults);

  const composition = getComposition(compositionName);
  if (!composition) return null;

  const renders = await fillSlots(openai, userIntent, toolResults, compositionName);

  if (renders.length === 0) {
    return {
      compositionName: "fallback",
      layout: "stack",
      renders: [
        {
          component: "JsonViewer",
          slot: "raw",
          props: coerceProps("JsonViewer", { data: toolResults.map((r) => r.data) }),
        },
      ],
    };
  }

  return {
    compositionName,
    layout: composition.layout,
    renders,
  };
}
