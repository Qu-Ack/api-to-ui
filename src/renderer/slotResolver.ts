import type OpenAI from "openai";
import type { ActiveLayout, CandidateMatch, SlotResolution } from "../types.js";
import { LAYOUT_MAP, DEFAULT_LAYOUT_ID } from "../catalog/index.js";
import { isObjectArray, isPlainObject } from "./componentContracts.js";

// ── Schema summarizer ─────────────────────────────────────────────────────────

function summarizeNode(node: unknown): string {
  if (typeof node === "number") return "number";
  if (typeof node === "string") return "string";
  if (typeof node === "boolean") return "boolean";

  if (isObjectArray(node)) {
    const firstKeys = Object.entries(node[0]).map(
      ([k, v]) => `${k}: ${Array.isArray(v) ? "array" : typeof v}`
    );
    return `array[${node.length}] of objects — ${firstKeys.join(", ")}`;
  }

  if (isPlainObject(node)) {
    const entries = Object.entries(node).map(
      ([k, v]) => `${k}: ${Array.isArray(v) ? "array" : typeof v}`
    );
    return `object — ${entries.join(", ")}`;
  }

  return typeof node;
}

// ── Canvas serializer ─────────────────────────────────────────────────────────

function serializeCanvas(layout: ActiveLayout): string {
  const def = LAYOUT_MAP[layout.layoutId ?? DEFAULT_LAYOUT_ID];
  return layout.slots
    .map((s) => {
      const label = def?.slots.find((d) => d.id === s.slotId)?.label ?? s.slotId;
      const content = s.render
        ? `${s.render.component} from "${s.render.props?.title ?? s.slotId}"`
        : "empty";
      return `  "${s.slotId}" (${s.row},${s.col}) ${label}: ${content}`;
    })
    .join("\n");
}

// ── Post-parse validation ─────────────────────────────────────────────────────

function validateResolutions(
  raw: unknown,
  validSlotIds: Set<string>,
  validSourcePaths: Set<string>
): SlotResolution[] {
  if (!Array.isArray(raw)) return [];

  return (raw as unknown[]).flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const r = item as Record<string, unknown>;
    const slotId = typeof r.slotId === "string" ? r.slotId : null;
    const sourcePath = typeof r.sourcePath === "string" ? r.sourcePath : null;
    const intent = typeof r.intent === "string" ? r.intent.trim() : "";

    if (!slotId || !validSlotIds.has(slotId)) return [];
    if (!sourcePath || (!validSourcePaths.has(sourcePath) && sourcePath !== "empty")) return [];
    return [{ slotId, sourcePath, intent: intent || `render ${sourcePath}` }];
  });
}

// ── Public entry point ────────────────────────────────────────────────────────

export interface ResolveSlotOptions {
  isRefresh?: boolean;
}

/**
 * LLM call 1 of the slot-first pipeline.
 *
 * Receives the current canvas state and the available data nodes. Decides
 * which slots to add or change, associating each one with a data source and
 * a focused render intent. Unmentioned slots are left unchanged.
 *
 * Returns an empty array when no updates are needed (the caller preserves
 * the current layout unchanged).
 */
export async function resolveSlots(
  candidates: CandidateMatch[],
  currentLayout: ActiveLayout,
  userQuery: string,
  openai: OpenAI,
  options: ResolveSlotOptions = {}
): Promise<SlotResolution[]> {
  if (candidates.length === 0) return [];

  const layoutDef = LAYOUT_MAP[currentLayout.layoutId ?? DEFAULT_LAYOUT_ID];
  const validSlotIds = new Set(layoutDef.slots.map((s) => s.id));
  const validSourcePaths = new Set(candidates.map((c) => c.sourcePath));

  const canvasLines = serializeCanvas(currentLayout);

  const dataLines = candidates
    .map((c) => `  "${c.sourcePath}": ${summarizeNode(c.node)}`)
    .join("\n");

  const refreshContext = options.isRefresh
    ? "Context: This is a background data refresh — preserve existing slot positions unless data shape has fundamentally changed.\n\n"
    : "";

  const prompt = `${refreshContext}Canvas (${currentLayout.layoutId}):
${canvasLines}

Available data:
${dataLines}

User request: "${userQuery}"

Rules:
- Only fill as many slots as the user explicitly requested. A single "show X" or "display X" request fills exactly one slot.
- Only fill multiple slots when the user explicitly asks for multiple things (e.g. "show a table and a pie chart").
- Leave slots you want to keep out of your response entirely.
- For each slot to add or change, return: slotId, sourcePath (which data to use), and intent (a one-line description — be specific about chart type, grouping, view mode, etc.).`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    tool_choice: { type: "function", function: { name: "resolveSlots" } },
    tools: [
      {
        type: "function",
        function: {
          name: "resolveSlots",
          description:
            "Decide which canvas slots to add or change. Return only the slots that need updating.",
          parameters: {
            type: "object",
            required: ["resolutions"],
            properties: {
              resolutions: {
                type: "array",
                items: {
                  type: "object",
                  required: ["slotId", "sourcePath", "intent"],
                  properties: {
                    slotId: {
                      type: "string",
                      enum: [...validSlotIds],
                      description: "The target slot to update.",
                    },
                    sourcePath: {
                      type: "string",
                      enum: [...validSourcePaths, "empty"],
                      description:
                        'Which data node to render in this slot, or "empty" to clear it.',
                    },
                    intent: {
                      type: "string",
                      description:
                        "One-line description of what to render — include chart type, grouping field, or view mode when relevant.",
                    },
                  },
                },
              },
            },
          },
        },
      },
    ],
    messages: [{ role: "user", content: prompt }],
  });

  const toolCall = response.choices[0].message.tool_calls?.[0];
  if (!toolCall) return [];

  let raw: { resolutions?: unknown };
  try {
    raw = JSON.parse(toolCall.function.arguments) as { resolutions?: unknown };
  } catch {
    return [];
  }

  return validateResolutions(raw.resolutions, validSlotIds, validSourcePaths);
}
