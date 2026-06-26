import type OpenAI from "openai";
import type { ComponentName, RenderInstruction } from "../types.js";

export const COMPONENT_TOOLS: OpenAI.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "renderDataTable",
      description:
        "Render a list of items as a table. Use for any API response that is an array of objects.",
      parameters: {
        type: "object",
        required: ["columns", "rows"],
        properties: {
          title: { type: "string", description: "Optional heading above the table." },
          columns: {
            type: "array",
            items: { type: "string" },
            description:
              "Column header names. Choose only flat, human-readable fields — skip internal IDs unless they are meaningful to the user.",
          },
          rows: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: { type: "string" },
            },
            description:
              "Each row maps column names to string values. Convert booleans to 'Yes'/'No', ISO dates to a readable format (e.g. 'Jan 1 2024'), nested objects to their most relevant single field, and arrays to comma-separated strings.",
          },
          emptyMessage: {
            type: "string",
            description: "Message to show when rows is empty. Defaults to 'No items found'.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "renderDetailCard",
      description:
        "Render a single object as a key-value card. Use when the API returned exactly one item.",
      parameters: {
        type: "object",
        required: ["fields"],
        properties: {
          title: { type: "string", description: "Optional heading for the card." },
          fields: {
            type: "array",
            items: {
              type: "object",
              required: ["label", "value"],
              properties: {
                label: { type: "string", description: "Human-readable field name." },
                value: {
                  type: "string",
                  description:
                    "The field value as a plain string. Convert booleans to 'Yes'/'No', nested objects to a summary string.",
                },
              },
            },
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "renderConfirmationBanner",
      description:
        "Render a feedback banner after a mutation (create, update, delete). Also use for API errors.",
      parameters: {
        type: "object",
        required: ["type", "message"],
        properties: {
          type: {
            type: "string",
            enum: ["success", "error", "info"],
            description:
              "'success' for completed mutations, 'error' for failed calls, 'info' for neutral status.",
          },
          message: { type: "string", description: "Short primary message, e.g. 'Todo deleted'." },
          details: {
            type: "string",
            description: "Optional secondary detail, e.g. the deleted item's title.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "renderStatsList",
      description:
        "Render a compact list of labelled statistics or counts. Use for summaries derived from list data.",
      parameters: {
        type: "object",
        required: ["items"],
        properties: {
          title: { type: "string", description: "Optional section heading." },
          items: {
            type: "array",
            items: {
              type: "object",
              required: ["label", "value"],
              properties: {
                label: { type: "string" },
                value: { type: "string", description: "The stat value as a string, e.g. '5'." },
              },
            },
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "renderEmptyState",
      description: "Render an empty-state message. Use when the API returned an empty array.",
      parameters: {
        type: "object",
        required: ["message"],
        properties: {
          message: { type: "string", description: "Primary empty-state message." },
          hint: {
            type: "string",
            description: "Optional suggestion for what the user can do next.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "renderJsonViewer",
      description:
        "Render raw JSON data as a collapsible tree. Use as a fallback when no other component fits the data shape.",
      parameters: {
        type: "object",
        required: ["data"],
        properties: {
          title: { type: "string", description: "Optional label above the JSON tree." },
          data: {
            description: "The raw data to display. Pass the API response as-is.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "renderKanbanBoard",
      description:
        "Render items as a Kanban board with named columns. Use when items have a status or stage that maps to distinct columns (e.g. Pending / In Progress / Done). Group items into columns based on their status field.",
      parameters: {
        type: "object",
        required: ["columns"],
        properties: {
          title: { type: "string", description: "Optional heading above the board." },
          columns: {
            type: "array",
            description: "Each column is a swimlane. Create one column per distinct status/stage value found in the data.",
            items: {
              type: "object",
              required: ["name", "cards"],
              properties: {
                name: { type: "string", description: "Column heading. Use meaningful human-readable names — NEVER use 'Yes'/'No' or 'True'/'False'. Map boolean fields to semantic names: completed=true → 'Completed', completed=false → 'Pending'. For status strings use the value directly (e.g. 'In Progress', 'Done')." },
                cards: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["title"],
                    properties: {
                      title: { type: "string", description: "Primary text shown on the card (the item name or title)." },
                      subtitle: { type: "string", description: "Optional secondary text (e.g. due date, assignee)." },
                      tags: {
                        type: "array",
                        items: { type: "string" },
                        description: "Optional short labels shown as badges (e.g. priority, category).",
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "renderStatsChart",
      description:
        "Render aggregate statistics as a bar chart. Use when you want to visualise counts or numeric summaries (e.g. todos by status, users by role). Do NOT use for raw item lists — use renderDataTable for those.",
      parameters: {
        type: "object",
        required: ["items"],
        properties: {
          title: { type: "string", description: "Optional heading above the chart." },
          items: {
            type: "array",
            description:
              "Each item is one bar. The label is the category name and value must be a number.",
            items: {
              type: "object",
              required: ["label", "value"],
              properties: {
                label: { type: "string", description: "Bar label (e.g. 'Pending', 'Completed')." },
                value: { type: "number", description: "Numeric value for the bar height." },
              },
            },
          },
          type: {
            type: "string",
            enum: ["bar", "pie"],
            description: "Chart type. Default is 'bar'.",
          },
        },
      },
    },
  },
];

const TOOL_NAME_TO_COMPONENT: Record<string, ComponentName> = {
  renderDataTable: "DataTable",
  renderDetailCard: "DetailCard",
  renderConfirmationBanner: "ConfirmationBanner",
  renderStatsList: "StatsList",
  renderStatsChart: "StatsChart",
  renderKanbanBoard: "KanbanBoard",
  renderEmptyState: "EmptyState",
  renderJsonViewer: "JsonViewer",
};

export function parseRenderInstructions(
  toolCalls: OpenAI.ChatCompletionMessageToolCall[],
  slot: string
): RenderInstruction[] {
  const instructions: RenderInstruction[] = [];

  for (const tc of toolCalls) {
    const component = TOOL_NAME_TO_COMPONENT[tc.function.name];
    if (!component) continue;

    let props: Record<string, unknown>;
    try {
      props = JSON.parse(tc.function.arguments) as Record<string, unknown>;
    } catch {
      continue;
    }

    instructions.push({ component, slot, props, sourceResources: [] });
  }

  return instructions;
}

export function getToolsForComponents(names: ComponentName[]): OpenAI.ChatCompletionTool[] {
  const nameSet = new Set(names);
  return COMPONENT_TOOLS.filter((t) => {
    const component = TOOL_NAME_TO_COMPONENT[t.function.name];
    return component && nameSet.has(component);
  });
}
