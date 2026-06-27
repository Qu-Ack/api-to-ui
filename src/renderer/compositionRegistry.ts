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
      "Use when the user wants BOTH a chart/graph/stats AND a table/list together. Shows a bar chart of aggregate counts above a full data table. Pick this whenever the request mentions charts/stats AND a list/table in the same breath.",
    layout: "stack",
    slots: [
      {
        name: "summary",
        accepts: ["StatsChart"],
        required: false,
        description: "A StatsChart bar chart showing aggregate counts (total, completed, pending, etc.) as bars.",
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
      "Use for a list with a stats chart on the left sidebar and a data table on the right, side by side.",
    layout: "sidebar-main",
    slots: [
      {
        name: "sidebar",
        accepts: ["StatsChart"],
        required: true,
        description: "A StatsChart bar chart with aggregate counts shown in the left sidebar.",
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
    name: "kanban-board",
    description:
      "Use when items have a status or stage (e.g. pending/completed, to-do/in-progress/done). Groups items into swimlane columns by status.",
    layout: "stack",
    slots: [
      {
        name: "board",
        accepts: ["KanbanBoard"],
        required: true,
        description:
          "A KanbanBoard grouping items into columns by their status field. Create one column per distinct status value.",
      },
    ],
  },
  {
    name: "stats-chart",
    description:
      "Use ONLY when the user wants a chart or graph with NO table alongside it. If the user mentions both a chart and a table/list, use list-with-stats instead. Shows a single large bar or pie chart.",
    layout: "stack",
    slots: [
      {
        name: "chart",
        accepts: ["StatsChart"],
        required: true,
        description:
          "A StatsChart showing aggregate counts as a bar chart (e.g. todos by status, items by category).",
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
        "Declare which UI composition to use for rendering the API data, and whether the user explicitly requested a specific view or layout.",
      parameters: {
        type: "object",
        required: ["name", "isViewChange"],
        properties: {
          name: {
            type: "string",
            enum: COMPOSITION_REGISTRY.map((c) => c.name),
            description: COMPOSITION_REGISTRY.map(
              (c) => `"${c.name}": ${c.description}`
            ).join(" | "),
          },
          isViewChange: {
            type: "boolean",
            description:
              "true if the user explicitly asked for a specific layout or display format (e.g. 'show as chart', 'as a kanban board', 'display as cards', 'on the left'). false if you are choosing the best composition based on data shape alone with no user layout preference expressed.",
          },
        },
      },
    },
  };
}

// ── Composition hint helpers ──────────────────────────────────────────────────

/**
 * Fast-path: if the user typed an exact composition name, skip the LLM picker.
 * Returns the name if found, null otherwise.
 */
export function extractExactCompositionName(message: string): string | null {
  const lower = message.toLowerCase();
  for (const comp of COMPOSITION_REGISTRY) {
    if (lower.includes(comp.name)) return comp.name;
  }
  return null;
}

/**
 * Binary gate: does this message look like a view/layout change request?
 * Used to decide whether to run LLM composition selection on turns with no new API data.
 * Intentionally broad — false positives just cause an extra LLM call, false negatives lose the change.
 */
export function looksLikeViewChangeRequest(message: string): boolean {
  const hasLayoutWord = /\b(chart|graph|table|kanban|board|cards?|list|split|sidebar|stats?|visual|pie|bar)\b/i.test(message);
  if (!hasLayoutWord) return false;
  // Broad action signal — any of these combined with a layout word means view change intent
  const hasActionSignal = /\b(show|display|render|view|format|as|switch|change|give|want|prefer|use|make|put|just|only|instead|different|another|new)\b/i.test(message);
  return hasActionSignal;
}

// ── Compatible compositions heuristic ─────────────────────────────────────────

export function getCompatibleCompositions(
  toolResults: ToolResult[],
  defaultCompositionName: string
): string[] {
  if (toolResults.length === 0) return [];

  const { data, method } = toolResults[0];

  // Mutations don't have a render composition — a toast is shown instead
  if (["POST", "PUT", "DELETE", "PATCH"].includes(method)) {
    return [];
  }

  // Empty array
  if (Array.isArray(data) && data.length === 0) {
    return reorderWithDefault(["list-with-stats", "data-only", "fallback"], defaultCompositionName);
  }

  // Non-empty array
  if (Array.isArray(data) && data.length > 0) {
    const firstItem = (data[0] as object) ?? {};
    const fieldCount = Object.keys(firstItem).length;
    const keys = Object.keys(firstItem).map((k) => k.toLowerCase());
    const hasStatusField = keys.some((k) => ["status", "completed", "state", "stage", "phase"].includes(k));

    const compatible: string[] = ["list-with-stats", "data-only"];
    if (data.length <= 30 && fieldCount >= 2) compatible.push("cards-grid");
    if (fieldCount >= 2) compatible.push("split-view");
    if (hasStatusField) compatible.push("kanban-board");
    compatible.push("stats-chart", "fallback");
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
