import type OpenAI from "openai";
import type { ComponentName, LayoutHint } from "../types.js";

export interface SlotDef {
  name: string;
  accepts: ComponentName[];
  required: boolean;
  description: string;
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
