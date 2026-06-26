import type OpenAI from "openai";
import type { ComponentName, LayoutHint, ToolResult } from "../types.js";

export interface SlotDef {
  name: string;
  accepts: ComponentName[];
  required: boolean;
  description: string;
  defaultProps?: Record<string, unknown>;
}

export interface CompositionDef {
  name: string;
  description: string;
  layout: LayoutHint;
  slots: SlotDef[];
}

export const COMPOSITION_REGISTRY: CompositionDef[] = [
  {
    name: "list-with-stats",
    description:
      "Use when the API returned a collection of items. Shows a summary stats row above a full data table.",
    layout: "stack",
    slots: [
      {
        name: "summary",
        accepts: ["StatsList"],
        required: false,
        description: "A StatsList showing aggregate counts (total, completed, pending, etc.).",
      },
      {
        name: "list",
        accepts: ["DataTable", "EmptyState"],
        required: true,
        description: "A DataTable with the full collection, or EmptyState if nothing was returned.",
      },
    ],
  },
  {
    name: "single-item",
    description:
      "Use when the API returned a single object (e.g. fetched by ID). Shows all fields in a card.",
    layout: "stack",
    slots: [
      {
        name: "item",
        accepts: ["DetailCard"],
        required: true,
        description: "A DetailCard with the item's fields.",
      },
    ],
  },
  {
    name: "mutation-feedback",
    description:
      "Use after a write operation (POST, PUT, DELETE). Shows a success or error confirmation.",
    layout: "stack",
    slots: [
      {
        name: "feedback",
        accepts: ["ConfirmationBanner"],
        required: true,
        description: "A ConfirmationBanner indicating what was done or what went wrong.",
      },
    ],
  },
  {
    name: "cards-grid",
    description:
      "Use to browse a collection visually as cards in a two-column grid. Best for 2–30 items.",
    layout: "grid-2col",
    slots: [
      {
        name: "cards",
        accepts: ["DataTable"],
        required: true,
        description:
          "A DataTable whose rows will be rendered as individual cards. Include all meaningful fields as columns.",
        defaultProps: { displayAs: "cards" },
      },
    ],
  },
  {
    name: "data-only",
    description:
      "Use for a clean, minimal table view of a collection with no stats header. Good for large datasets.",
    layout: "stack",
    slots: [
      {
        name: "list",
        accepts: ["DataTable", "EmptyState"],
        required: true,
        description: "A plain DataTable with no stats above it.",
      },
    ],
  },
  {
    name: "split-view",
    description:
      "Use for a list with a stats sidebar on the left and a data table on the right, side by side.",
    layout: "sidebar-main",
    slots: [
      {
        name: "sidebar",
        accepts: ["StatsList"],
        required: true,
        description: "A StatsList with aggregate counts shown in the left sidebar.",
      },
      {
        name: "main",
        accepts: ["DataTable", "EmptyState"],
        required: true,
        description: "A DataTable filling the main area on the right.",
      },
    ],
  },
  {
    name: "fallback",
    description:
      "Use when the data shape is too complex or ambiguous to map to a structured component. Shows raw JSON.",
    layout: "stack",
    slots: [
      {
        name: "raw",
        accepts: ["JsonViewer", "EmptyState"],
        required: true,
        description: "A JsonViewer with the raw API data, or EmptyState if there is nothing to show.",
      },
    ],
  },
];

export function getComposition(name: string): CompositionDef | undefined {
  return COMPOSITION_REGISTRY.find((c) => c.name === name);
}

export function pickCompositionTool(): OpenAI.ChatCompletionTool {
  return {
    type: "function",
    function: {
      name: "pickComposition",
      description:
        "Declare which UI composition to use for rendering the API data. Call this first, then fill the slots.",
      parameters: {
        type: "object",
        required: ["name"],
        properties: {
          name: {
            type: "string",
            enum: COMPOSITION_REGISTRY.map((c) => c.name),
            description: COMPOSITION_REGISTRY.map(
              (c) => `"${c.name}": ${c.description}`
            ).join(" | "),
          },
        },
      },
    },
  };
}

// ── Keyword → composition hint ────────────────────────────────────────────────

const HINT_PATTERNS: Array<{ patterns: RegExp[]; composition: string }> = [
  {
    patterns: [/\bcards?\b/i, /\bcard.?grid\b/i, /\bgrid.?view\b/i, /\bas cards\b/i],
    composition: "cards-grid",
  },
  {
    patterns: [/\btable.?only\b/i, /\bdata.?only\b/i, /\bplain table\b/i, /\bjust (?:the )?table\b/i],
    composition: "data-only",
  },
  {
    patterns: [/\bsplit.?view\b/i, /\bsidebar\b/i, /\bside.?by.?side\b/i],
    composition: "split-view",
  },
  {
    patterns: [
      /\bwith stats\b/i, /\bstats.?first\b/i, /\bshow stats\b/i,
      /\bstats (?:on )?top\b/i, /\bstats (?:at the )?top\b/i,
      /\bstats above\b/i, /\b(?:list|todos?|items?) (?:at the |on the )?bottom\b/i,
      /\b(?:list|todos?|items?) below\b/i,
    ],
    composition: "list-with-stats",
  },
  {
    patterns: [/\braw\b/i, /\bjson\b/i, /\braw data\b/i],
    composition: "fallback",
  },
];

export function extractCompositionHint(message: string): string | null {
  // Exact name match first
  for (const comp of COMPOSITION_REGISTRY) {
    if (message.toLowerCase().includes(comp.name)) return comp.name;
  }
  // Keyword match
  for (const { patterns, composition } of HINT_PATTERNS) {
    if (patterns.some((p) => p.test(message))) return composition;
  }
  return null;
}

// ── Compatible compositions heuristic ─────────────────────────────────────────

export function getCompatibleCompositions(
  toolResults: ToolResult[],
  defaultCompositionName: string
): string[] {
  if (toolResults.length === 0) return [];

  const { data, method } = toolResults[0];

  // Mutations
  if (["POST", "PUT", "DELETE", "PATCH"].includes(method)) {
    return reorderWithDefault(["mutation-feedback", "fallback"], defaultCompositionName);
  }

  // Empty array
  if (Array.isArray(data) && data.length === 0) {
    return reorderWithDefault(["list-with-stats", "data-only", "fallback"], defaultCompositionName);
  }

  // Non-empty array
  if (Array.isArray(data) && data.length > 0) {
    const fieldCount = Object.keys((data[0] as object) ?? {}).length;
    const compatible: string[] = ["list-with-stats", "data-only"];
    if (data.length <= 30 && fieldCount >= 2) compatible.push("cards-grid");
    if (fieldCount >= 2) compatible.push("split-view");
    compatible.push("fallback");
    return reorderWithDefault(compatible, defaultCompositionName);
  }

  // Single object
  if (typeof data === "object" && data !== null) {
    return reorderWithDefault(["single-item", "fallback"], defaultCompositionName);
  }

  return ["fallback"];
}

function reorderWithDefault(list: string[], defaultName: string): string[] {
  if (!list.includes(defaultName)) return list;
  return [defaultName, ...list.filter((n) => n !== defaultName)];
}
