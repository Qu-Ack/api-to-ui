import type OpenAI from "openai";
import type { FieldMapping, ResolvedMatch } from "../types.js";
import { isPlainObject, isObjectArray } from "./componentContracts.js";

// ── Schema extractor (no values, ever) ───────────────────────────────────────

/**
 * Returns a human-readable schema string containing ONLY field names and their
 * JS types. Values are structurally excluded — we never read them here.
 */
function extractSchema(node: unknown): string {
  if (typeof node === "number") return "number";
  if (typeof node === "string") return "string";
  if (typeof node === "boolean") return "boolean";

  if (isObjectArray(node)) {
    const fieldTypes = Object.entries(node[0]).map(
      ([k, v]) => `${k}: ${Array.isArray(v) ? "array" : typeof v}`
    );
    const overlap = measureKeyOverlap(node);
    return (
      `array[${node.length}] of objects — ${fieldTypes.join(", ")}` +
      (node.length > 1 ? ` (${Math.round(overlap * 100)}% key overlap)` : "")
    );
  }

  if (isPlainObject(node)) {
    const fieldTypes = Object.entries(node).map(
      ([k, v]) => `${k}: ${Array.isArray(v) ? "array" : typeof v}`
    );
    return `object — ${fieldTypes.join(", ")}`;
  }

  return typeof node;
}

function measureKeyOverlap(arr: Record<string, unknown>[]): number {
  if (arr.length < 2) return 1;
  const keySets = arr.map((item) => new Set(Object.keys(item)));
  const allKeys = new Set(keySets.flatMap((s) => [...s]));
  const commonKeys = [...allKeys].filter((k) => keySets.every((s) => s.has(k)));
  return commonKeys.length / allKeys.size;
}

/** Returns the field names present in this node — never values. */
function fieldNames(node: unknown): string[] {
  if (isObjectArray(node)) return Object.keys(node[0]);
  if (isPlainObject(node)) return Object.keys(node);
  return [];
}

// ── LLM field mapping ─────────────────────────────────────────────────────────

async function llmMapDataTable(
  node: unknown,
  userQuery: string,
  openai: OpenAI
): Promise<FieldMapping> {
  const schema = extractSchema(node);
  const names = fieldNames(node);

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    tool_choice: { type: "function", function: { name: "mapDataTableFields" } },
    tools: [
      {
        type: "function",
        function: {
          name: "mapDataTableFields",
          description: "Select which fields to show as columns in a data table.",
          parameters: {
            type: "object",
            required: ["visibleFields"],
            properties: {
              visibleFields: {
                type: "array",
                items: { type: "string", enum: names },
                description:
                  "The fields to show as columns. Omit internal IDs and foreign keys unless meaningful to the user.",
              },
            },
          },
        },
      },
    ],
    messages: [
      {
        role: "user",
        content: `Component: DataTable — renders a list of records as a tabular grid.\nSchema: ${schema}\nUser query: "${userQuery}"\n\nSelect which fields to show as columns. Field names only, no values.`,
      },
    ],
  });

  const toolCall = response.choices[0].message.tool_calls?.[0];
  if (!toolCall) return { visibleFields: names };

  let args: { visibleFields?: string[] };
  try {
    args = JSON.parse(toolCall.function.arguments) as { visibleFields?: string[] };
  } catch {
    return { visibleFields: names };
  }

  // Guard: only accept names that actually exist in the node
  const validNames = new Set(names);
  const safe = (args.visibleFields ?? names).filter((f) => validNames.has(f));
  return { visibleFields: safe.length > 0 ? safe : names };
}

async function llmMapKanbanBoard(
  node: unknown,
  userQuery: string,
  openai: OpenAI
): Promise<FieldMapping> {
  const schema = extractSchema(node);
  const names = fieldNames(node);

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    tool_choice: { type: "function", function: { name: "mapKanbanFields" } },
    tools: [
      {
        type: "function",
        function: {
          name: "mapKanbanFields",
          description: "Select field roles for a Kanban board.",
          parameters: {
            type: "object",
            required: ["groupByField", "cardTitleField"],
            properties: {
              groupByField: {
                type: "string",
                enum: names,
                description:
                  "The field whose values become column headers (should be enum-like: status, stage, category).",
              },
              cardTitleField: {
                type: "string",
                enum: names,
                description: "The field shown as the primary text on each card.",
              },
              cardSubtitleField: {
                type: "string",
                enum: names,
                description: "Optional secondary info shown below the card title.",
              },
              cardTagFields: {
                type: "array",
                items: { type: "string", enum: names },
                description: "Optional fields rendered as small badge tags on each card.",
              },
            },
          },
        },
      },
    ],
    messages: [
      {
        role: "user",
        content: `Component: KanbanBoard — groups items into columns by a status or stage field.\nSchema: ${schema}\nUser query: "${userQuery}"\n\nSelect field roles. Field names only, no values.`,
      },
    ],
  });

  const toolCall = response.choices[0].message.tool_calls?.[0];
  const validNames = new Set(names);
  const firstStringField = names.find((n) => {
    // Pick first non-ID text field as a safe title fallback
    return !/(^id$|_id$|_key$|_hash$)/i.test(n);
  }) ?? names[0];
  const firstBoolOrLowCard = names[0]; // fallback group-by

  if (!toolCall) {
    return { groupByField: firstBoolOrLowCard, cardTitleField: firstStringField };
  }

  let args: {
    groupByField?: string;
    cardTitleField?: string;
    cardSubtitleField?: string;
    cardTagFields?: string[];
  };
  try {
    args = JSON.parse(toolCall.function.arguments) as typeof args;
  } catch {
    return { groupByField: firstBoolOrLowCard, cardTitleField: firstStringField };
  }

  const guardName = (v: string | undefined, fallback: string): string =>
    v && validNames.has(v) ? v : fallback;

  const guardNames = (arr: string[] | undefined): string[] =>
    (arr ?? []).filter((f) => validNames.has(f));

  return {
    groupByField: guardName(args.groupByField, firstBoolOrLowCard),
    cardTitleField: guardName(args.cardTitleField, firstStringField),
    cardSubtitleField: args.cardSubtitleField && validNames.has(args.cardSubtitleField)
      ? args.cardSubtitleField
      : undefined,
    cardTagFields: guardNames(args.cardTagFields),
  };
}

/**
 * For BarChart and PieChart built from arrays: the only LLM decision is which
 * field to count occurrences of. Chart type is already encoded in the component
 * name, so no chartType property is emitted.
 */
async function llmMapDistributionChart(
  componentName: "BarChart" | "PieChart",
  node: unknown,
  userQuery: string,
  openai: OpenAI
): Promise<FieldMapping> {
  // Flat numeric objects need no LLM step — all keys become chart categories.
  if (!isObjectArray(node)) return {};

  const schema = extractSchema(node);
  const names = fieldNames(node);
  if (names.length === 0) return {};

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    tool_choice: { type: "function", function: { name: "mapChartFields" } },
    tools: [
      {
        type: "function",
        function: {
          name: "mapChartFields",
          description: `Choose the field to group by for a ${componentName}.`,
          parameters: {
            type: "object",
            required: ["groupByField"],
            properties: {
              groupByField: {
                type: "string",
                enum: names,
                description:
                  "The field whose values become the chart categories (should be boolean, status, or other low-cardinality field). Field name only — no values.",
              },
            },
          },
        },
      },
    ],
    messages: [
      {
        role: "user",
        content: `Component: ${componentName} — renders counts per category as a chart.\nSchema: ${schema}\nUser query: "${userQuery}"\n\nChoose the field to group by (count occurrences per category). Field name only — no data values.`,
      },
    ],
  });

  const toolCall = response.choices[0].message.tool_calls?.[0];
  if (!toolCall) return { groupByField: names[0] };

  let args: { groupByField?: string };
  try {
    args = JSON.parse(toolCall.function.arguments) as typeof args;
  } catch {
    return { groupByField: names[0] };
  }

  const validNames = new Set(names);
  return {
    groupByField:
      args.groupByField && validNames.has(args.groupByField)
        ? args.groupByField
        : names[0],
  };
}

// ── Deterministic mappings ────────────────────────────────────────────────────

function lastPathSegment(sourcePath: string): string {
  const parts = sourcePath.split(".");
  return parts[parts.length - 1] || "value";
}

function mapDetailCard(node: unknown): FieldMapping {
  const names = isPlainObject(node) ? Object.keys(node) : [];
  return { visibleFields: names };
}

function mapStatsList(sourcePath: string): FieldMapping {
  return { derivedTitle: lastPathSegment(sourcePath) };
}

function mapEmptyState(sourcePath: string): FieldMapping {
  const segment = lastPathSegment(sourcePath);
  return { derivedTitle: segment };
}

// ── Public entry point ────────────────────────────────────────────────────────

export async function mapFields(
  match: ResolvedMatch,
  userQuery: string,
  openai: OpenAI
): Promise<FieldMapping> {
  switch (match.component) {
    case "DataTable":
      return llmMapDataTable(match.node, userQuery, openai);

    case "KanbanBoard":
      return llmMapKanbanBoard(match.node, userQuery, openai);

    case "BarChart":
      return llmMapDistributionChart("BarChart", match.node, userQuery, openai);

    case "PieChart":
      return llmMapDistributionChart("PieChart", match.node, userQuery, openai);

    case "NumberCard":
      return mapStatsList(match.sourcePath); // reuse derivedTitle logic

    case "DetailCard":
      return mapDetailCard(match.node);

    case "StatsList":
      return mapStatsList(match.sourcePath);

    case "EmptyState":
      return mapEmptyState(match.sourcePath);

    case "JsonViewer":
      return { derivedTitle: lastPathSegment(match.sourcePath) };

    default:
      return {};
  }
}
