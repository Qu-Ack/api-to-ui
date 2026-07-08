/**
 * The Director -- a single LLM call that decides which canvas slots to
 * update, which component to render in each, and how to map data fields to
 * component roles. Adapted from the pre-refactor src/renderer/director.ts.
 *
 * Mechanism swap from the old code: instead of raw OpenAI function-calling,
 * this uses the Vercel AI SDK's `generateObject` (via `jsonSchema()`, the
 * same helper already used by toToolSet.ts) so the Director can run against
 * whatever `LLMProvider`/model this deployment is already configured with --
 * there is no separate hardcoded "director model".
 *
 * Validation:
 *   Layer 1 -- structural: unknown componentNames, invalid slotIds, unknown
 *     sourcePaths (enforced by the generateObject schema's enums + parseDecisions).
 *   Layer 2 -- semantic: required fieldMapping keys present and pointing to
 *     real fields on the resolved data.
 *
 * On layer-2 failures: retry once with a corrective message listing the
 * exact errors and the available fields.
 */

import { generateObject, jsonSchema, type JSONSchema7, type LanguageModel } from "ai";
import { COMPONENTS, LAYOUT_MAP, DEFAULT_LAYOUT_ID } from "../catalog/index.js";
import type { ActiveLayout, ComponentName, FieldMapping, SlotRenderDecision } from "../catalog/types.js";
import type { StoredToolDef } from "../types.js";

/** One tool call's result from this turn, keyed by the stored tool's name. */
export interface ToolCallResult {
  toolName: string;
  input: unknown;
  output: unknown;
}

// ── Path utilities ────────────────────────────────────────────────────────────

function getOperationFromPath(sourcePath: string): string {
  return sourcePath.split(".")[0] ?? sourcePath;
}

function getNodeAtPath(data: unknown, sourcePath: string, rootOp: string): unknown {
  const rest = sourcePath.slice(rootOp.length).replace(/^\./, "");
  if (!rest) return data;
  return rest.split(".").reduce<unknown>((cur, key) => {
    if (cur !== null && typeof cur === "object" && !Array.isArray(cur)) {
      return (cur as Record<string, unknown>)[key];
    }
    return undefined;
  }, data);
}

function fieldNamesAt(dataByOp: Map<string, unknown>, sourcePath: string): string[] {
  if (sourcePath === "empty") return [];
  const rootOp = getOperationFromPath(sourcePath);
  const data = dataByOp.get(rootOp);
  if (data === undefined) return [];
  const node = getNodeAtPath(data, sourcePath, rootOp);
  if (Array.isArray(node) && node.length > 0 && node[0] !== null && typeof node[0] === "object") {
    return Object.keys(node[0] as object);
  }
  if (node !== null && typeof node === "object" && !Array.isArray(node)) {
    return Object.keys(node as object);
  }
  return [];
}

/** Whether the data node at `sourcePath` is an array (vs. a single object/number). */
function isArrayAt(dataByOp: Map<string, unknown>, sourcePath: string): boolean {
  if (sourcePath === "empty") return false;
  const rootOp = getOperationFromPath(sourcePath);
  const data = dataByOp.get(rootOp);
  if (data === undefined) return false;
  return Array.isArray(getNodeAtPath(data, sourcePath, rootOp));
}

/**
 * Components whose deterministic prop assembler (propAssembler.ts) throws
 * AssemblyError when given an array -- they only render a single object or
 * bare number. Picking one of these for a list-shaped sourcePath (e.g.
 * StatsList on a raw `listTodos` array) always fails at assembly time with
 * no way to recover, so we reject it here as a layer-2 error instead and let
 * the corrective retry steer the Director toward a list-appropriate
 * component (DataTable, KanbanBoard, BarChart/PieChart via groupByField).
 */
const REQUIRES_SINGLE_RECORD: ReadonlySet<ComponentName> = new Set(["DetailCard", "StatsList", "MetricGrid"]);

// ── Prompt builder ────────────────────────────────────────────────────────────

function schemaToFieldList(schema: Record<string, unknown> | undefined): string {
  if (!schema) return "";

  const type = schema.type as string | undefined;
  const props = schema.properties as Record<string, unknown> | undefined;
  const items = schema.items as Record<string, unknown> | undefined;

  if (type === "array" && items) {
    const itemProps = (items as Record<string, unknown>).properties as Record<string, unknown> | undefined;
    if (itemProps) {
      return Object.entries(itemProps)
        .map(([k, v]) => {
          const s = v as Record<string, unknown>;
          const desc = s.description ? ` — ${s.description}` : "";
          return `    ${k}: ${s.type ?? "unknown"}${desc}`;
        })
        .join("\n");
    }
    return `    (array items schema not available)`;
  }

  if (props) {
    return Object.entries(props)
      .map(([k, v]) => {
        const s = v as Record<string, unknown>;
        const desc = s.description ? ` — ${s.description}` : "";
        const subType = s.type === "array" ? `array of objects` : (s.type ?? "unknown");
        return `  ${k}: ${subType}${desc}`;
      })
      .join("\n");
  }

  return "";
}

function describeNode(node: unknown, schema?: Record<string, unknown>): string {
  if (Array.isArray(node)) {
    if (node.length === 0) return "empty array";
    const first = node[0];
    if (first !== null && typeof first === "object") {
      const fieldList = schemaToFieldList(schema);
      if (fieldList) return `array[${node.length}] of objects:\n${fieldList}`;
      const keys = Object.keys(first as object);
      return `array[${node.length}] of objects with fields: ${keys.join(", ")}`;
    }
    return `array[${node.length}]`;
  }
  if (node !== null && typeof node === "object") {
    const fieldList = schemaToFieldList(schema);
    if (fieldList) return `object:\n${fieldList}`;
    const keys = Object.keys(node as object);
    return `object with fields: ${keys.join(", ")}`;
  }
  return typeof node;
}

interface SourcePathInfo {
  sourcePath: string;
  description: string;
}

export function enumerateSourcePaths(results: ToolCallResult[], tools: StoredToolDef[]): SourcePathInfo[] {
  const toolsByName = new Map(tools.map((t) => [t.name, t]));
  const paths: SourcePathInfo[] = [];

  for (const result of results) {
    const operationId = result.toolName;
    const data = result.output;
    const schema = toolsByName.get(operationId)?.endpoint.responseSchema;

    if (Array.isArray(data)) {
      paths.push({ sourcePath: operationId, description: describeNode(data, schema) });
    } else if (data !== null && typeof data === "object") {
      paths.push({ sourcePath: operationId, description: describeNode(data, schema) });

      for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
        if (value === null || typeof value !== "object") continue;
        const subPath = `${operationId}.${key}`;
        const subSchema = (() => {
          if (!schema) return undefined;
          const props = (schema.properties ?? {}) as Record<string, unknown>;
          return props[key] as Record<string, unknown> | undefined;
        })();
        paths.push({ sourcePath: subPath, description: describeNode(value, subSchema) });
      }
    }
  }

  return paths;
}

export function buildPrompt(sourcePaths: SourcePathInfo[], currentLayout: ActiveLayout, userQuery: string): string {
  const layoutDef = LAYOUT_MAP[currentLayout.layoutId ?? DEFAULT_LAYOUT_ID];
  const canvasLines = currentLayout.slots
    .map((s) => {
      const def = layoutDef?.slots.find((d) => d.id === s.slotId);
      const label = def ? `(${def.row},${def.col}) ${def.label}` : s.slotId;
      const content = s.render ? `${s.render.component} — source: "${s.render.props?.title ?? s.slotId}"` : "empty";
      return `  "${s.slotId}" ${label}: ${content}`;
    })
    .join("\n");

  const dataSection = sourcePaths
    .map((p) => `"${p.sourcePath}":\n${p.description.split("\n").map((l) => `  ${l}`).join("\n")}`)
    .join("\n\n");

  const validPathList = sourcePaths.map((p) => `"${p.sourcePath}"`).join(", ");

  const componentSection = COMPONENTS.map(
    (c) => `${c.name}:\n  ${c.description}\n  fieldMapping → ${c.propContract.replace(/\n/g, "\n  ")}`
  ).join("\n\n");

  return `━━━ AVAILABLE DATA ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${dataSection}

Valid source paths: ${validPathList}

━━━ COMPONENT CATALOG ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${componentSection}

━━━ CANVAS (${currentLayout.layoutId}) ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${canvasLines}

━━━ USER REQUEST ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
"${userQuery}"

Rules:
- Only update slots the user explicitly asked to change. Unmentioned slots stay unchanged.
- A single "show X" or "display X" request fills exactly one slot.
- Use sub-paths (e.g. "getAnalytics.revenueByCategory") when the user wants a specific nested view.
- Set fieldMapping keys to exact field names from the data description above.
- Set sourcePath to "empty" to clear a slot.
- StatsList, MetricGrid, and DetailCard only render a single object or a bare number ("object" or a number in the data description above) — never assign them to a source path described as "array[...]". For list/array data, use DataTable, KanbanBoard, or BarChart/PieChart with groupByField.`;
}

// ── Layer-2 field validation ──────────────────────────────────────────────────

interface FieldError {
  slotId: string;
  component: ComponentName;
  sourcePath: string;
  errors: string[];
  availableFields: string[];
}

function validateFieldMapping(decision: SlotRenderDecision, available: string[], isArray: boolean): string[] {
  if (decision.sourcePath === "empty") return [];
  const errors: string[] = [];
  const fieldSet = new Set(available);
  const fm = decision.fieldMapping;
  const c = decision.component;

  if (isArray && REQUIRES_SINGLE_RECORD.has(c)) {
    errors.push(
      `${c} renders a single object or number, but "${decision.sourcePath}" is a list. ` +
        `Use DataTable or KanbanBoard for list data, or BarChart/PieChart with groupByField to count/aggregate it.`
    );
    return errors;
  }

  const check = (role: string, value: string | undefined, required: boolean) => {
    if (!value) {
      if (required) errors.push(`${role} is required for ${c} but was not set`);
      return;
    }
    if (!fieldSet.has(value)) {
      errors.push(
        `${role} "${value}" does not exist in "${decision.sourcePath}" ` +
          `(available: ${available.length ? available.join(", ") : "(none)"})`
      );
    }
  };

  const checkArr = (role: string, values: string[] | undefined) => {
    for (const v of values ?? []) {
      if (!fieldSet.has(v)) {
        errors.push(`${role} item "${v}" does not exist in "${decision.sourcePath}" (available: ${available.join(", ")})`);
      }
    }
  };

  switch (c) {
    case "DataTable":
    case "DetailCard":
      checkArr("visibleFields", fm.visibleFields);
      break;

    case "KanbanBoard":
      if (available.length > 0) {
        check("groupByField", fm.groupByField, true);
        check("cardTitleField", fm.cardTitleField, true);
        check("cardSubtitleField", fm.cardSubtitleField, false);
        checkArr("cardTagFields", fm.cardTagFields);
      }
      break;

    case "BarChart":
    case "PieChart":
      if (available.length > 0) {
        const hasPreAgg = fm.labelField && fm.valueField;
        const hasCounting = fm.groupByField;
        if (!hasPreAgg && !hasCounting) {
          errors.push(
            `${c} requires either (labelField + valueField) for pre-aggregated arrays or groupByField for counting distributions`
          );
        } else {
          if (hasPreAgg) {
            check("labelField", fm.labelField, false);
            check("valueField", fm.valueField, false);
          }
          if (hasCounting) {
            check("groupByField", fm.groupByField, false);
          }
        }
      }
      break;

    case "LineChart":
    case "AreaChart":
      if (available.length > 0) {
        check("xField", fm.xField, true);
        check("yField", fm.yField, true);
      }
      break;

    case "ScatterPlot":
      if (available.length > 0) {
        check("xField", fm.xField, true);
        check("yField", fm.yField, true);
        check("labelField", fm.labelField, false);
      }
      break;

    case "Timeline":
      if (available.length > 0) {
        check("timeField", fm.timeField, true);
        check("titleField", fm.titleField, true);
        check("descriptionField", fm.descriptionField, false);
        check("tagField", fm.tagField, false);
      }
      break;

    case "NumberCard":
    case "StatsList":
    case "MetricGrid":
    case "EmptyState":
    case "JsonViewer":
      break;
  }

  return errors;
}

// ── generateObject schema ─────────────────────────────────────────────────────

// OpenAI's structured-outputs mode (used under the hood by generateObject for
// this provider) requires every object schema node to declare
// `additionalProperties: false` and to mark every property `required`
// (nullable via `type: [..., "null"]` for genuinely optional fields).
const fieldMappingSchema: JSONSchema7 = {
  type: "object",
  additionalProperties: false,
  required: [
    "visibleFields",
    "groupByField",
    "cardTitleField",
    "cardSubtitleField",
    "cardTagFields",
    "labelField",
    "valueField",
    "xField",
    "yField",
    "timeField",
    "titleField",
    "descriptionField",
    "tagField",
    "derivedTitle",
  ],
  properties: {
    visibleFields: { type: ["array", "null"], items: { type: "string" } },
    groupByField: { type: ["string", "null"] },
    cardTitleField: { type: ["string", "null"] },
    cardSubtitleField: { type: ["string", "null"] },
    cardTagFields: { type: ["array", "null"], items: { type: "string" } },
    labelField: { type: ["string", "null"] },
    valueField: { type: ["string", "null"] },
    xField: { type: ["string", "null"] },
    yField: { type: ["string", "null"] },
    timeField: { type: ["string", "null"] },
    titleField: { type: ["string", "null"] },
    descriptionField: { type: ["string", "null"] },
    tagField: { type: ["string", "null"] },
    derivedTitle: { type: ["string", "null"] },
  },
};

function buildDecisionsSchema(validSlotIds: string[], validSourcePaths: string[]) {
  const schema: JSONSchema7 = {
    type: "object",
    additionalProperties: false,
    required: ["decisions"],
    properties: {
      decisions: {
        type: "array",
        description: "One entry per slot that needs to change. Omit slots that should stay unchanged.",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["slotId", "sourcePath", "component", "fieldMapping"],
          properties: {
            slotId: { type: "string", enum: validSlotIds, description: "Which slot to update." },
            sourcePath: {
              type: "string",
              enum: [...validSourcePaths, "empty"],
              description: 'Data source path, or "empty" to clear the slot.',
            },
            component: {
              type: "string",
              enum: COMPONENTS.map((c) => c.name),
              description: "Component to render in this slot.",
            },
            fieldMapping: fieldMappingSchema,
          },
        },
      },
    },
  };
  return jsonSchema(schema);
}

interface RawDecisions {
  decisions?: unknown;
}

function parseDecisions(
  raw: RawDecisions,
  validSlotIds: Set<string>,
  validSourcePaths: Set<string>,
  validComponents: Set<string>
): SlotRenderDecision[] {
  if (!Array.isArray(raw.decisions)) return [];

  return (raw.decisions as unknown[]).flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const d = item as Record<string, unknown>;

    const slotId = typeof d.slotId === "string" ? d.slotId : null;
    const sourcePath = typeof d.sourcePath === "string" ? d.sourcePath : null;
    const component = typeof d.component === "string" ? d.component : null;
    const fieldMapping =
      typeof d.fieldMapping === "object" && d.fieldMapping !== null ? (d.fieldMapping as FieldMapping) : {};

    if (!slotId || !validSlotIds.has(slotId)) return [];
    if (!sourcePath || (!validSourcePaths.has(sourcePath) && sourcePath !== "empty")) return [];
    if (!component || !validComponents.has(component)) return [];

    return [{ slotId, sourcePath, component: component as ComponentName, fieldMapping }];
  });
}

async function callDirector(prompt: string, schema: ReturnType<typeof jsonSchema>, model: LanguageModel): Promise<RawDecisions | null> {
  try {
    const { object } = await generateObject({ model, schema, prompt });
    return object as RawDecisions;
  } catch {
    return null;
  }
}

// ── Public entry point ────────────────────────────────────────────────────────

/**
 * Runs the Director: one LLM call to produce slot render decisions,
 * followed by two-layer validation with a single corrective retry on layer-2
 * failures.
 */
export async function runDirector(
  results: ToolCallResult[],
  currentLayout: ActiveLayout,
  userQuery: string,
  tools: StoredToolDef[],
  model: LanguageModel
): Promise<SlotRenderDecision[]> {
  const layoutDef = LAYOUT_MAP[currentLayout.layoutId ?? DEFAULT_LAYOUT_ID];
  const validSlotIds = new Set(layoutDef.slots.map((s) => s.id));
  const validComponents = new Set(COMPONENTS.map((c) => c.name));

  const sourcePaths = enumerateSourcePaths(results, tools);
  const validSourcePaths = new Set(sourcePaths.map((p) => p.sourcePath));

  const dataByOp = new Map(results.map((r) => [r.toolName, r.output]));

  const prompt = buildPrompt(sourcePaths, currentLayout, userQuery);
  const schema = buildDecisionsSchema([...validSlotIds], [...validSourcePaths]);

  const raw = await callDirector(prompt, schema, model);
  if (!raw) return [];

  const decisions = parseDecisions(raw, validSlotIds, validSourcePaths, validComponents);

  const passing: SlotRenderDecision[] = [];
  const fieldErrors: FieldError[] = [];

  for (const decision of decisions) {
    const available = fieldNamesAt(dataByOp, decision.sourcePath);
    const errors = validateFieldMapping(decision, available, isArrayAt(dataByOp, decision.sourcePath));

    if (errors.length === 0) {
      passing.push(decision);
    } else {
      fieldErrors.push({
        slotId: decision.slotId,
        component: decision.component,
        sourcePath: decision.sourcePath,
        errors,
        availableFields: available,
      });
    }
  }

  if (fieldErrors.length === 0) return decisions;

  const correctionLines = fieldErrors
    .map((fe) => {
      const fieldList = fe.availableFields.length ? fe.availableFields.join(", ") : "(no fields available — check sourcePath)";
      return (
        `Slot "${fe.slotId}" (${fe.component} using "${fe.sourcePath}"):\n` +
        fe.errors.map((e) => `  - ${e}`).join("\n") +
        `\n  All available fields for "${fe.sourcePath}": ${fieldList}`
      );
    })
    .join("\n\n");

  const retryPrompt =
    `${prompt}\n\n` +
    `━━━ CORRECTION NEEDED ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
    `Your previous output had field mapping errors. Return corrected decisions for ONLY ` +
    `the failing slots listed below. Use exact field names from the lists provided.\n\n` +
    `Your previous (incorrect) output: ${JSON.stringify(raw)}\n\n` +
    correctionLines;

  const retryRaw = await callDirector(retryPrompt, schema, model);
  if (!retryRaw) return passing;

  const retryDecisions = parseDecisions(retryRaw, validSlotIds, validSourcePaths, validComponents);
  const failingSlotIds = new Set(fieldErrors.map((fe) => fe.slotId));
  const retryPassing: SlotRenderDecision[] = [];

  for (const decision of retryDecisions) {
    if (!failingSlotIds.has(decision.slotId)) continue;
    const available = fieldNamesAt(dataByOp, decision.sourcePath);
    const errors = validateFieldMapping(decision, available, isArrayAt(dataByOp, decision.sourcePath));
    if (errors.length === 0) retryPassing.push(decision);
  }

  return [...passing, ...retryPassing];
}
