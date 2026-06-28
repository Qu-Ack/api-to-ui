/**
 * The Director — a single LLM call that replaces the old three-call pipeline
 * (slotResolver + componentPicker + fieldMapper).
 *
 * Receives:
 *   - Runtime data from this turn's API calls
 *   - OpenAPI response schemas (field descriptions preserved from the spec)
 *   - The full component catalog with prop contracts
 *   - Current canvas state + user query
 *
 * Returns SlotRenderDecision[] — slot + component + fieldMapping — all at once.
 *
 * Validation:
 *   Layer 1 — structural: unknown componentNames, invalid slotIds, unknown sourcePaths
 *   Layer 2 — semantic: required fieldMapping keys present and pointing to real fields
 *
 * On layer-2 failures: retry once with a corrective message that lists the exact
 * errors and the available fields. The pre-retry decision is logged alongside the
 * validation error so you can distinguish "hallucinated field name" (retry fixes it)
 * from "wrong schema interpretation" (retry may not).
 */

import type OpenAI from "openai";
import type {
  ActiveLayout,
  ComponentName,
  FieldMapping,
  SlotRenderDecision,
  ToolResult,
} from "../types.js";
import { COMPONENTS, COMPONENT_PROP_CONTRACTS, VIZ_GUIDANCE } from "../catalog/index.js";
import { LAYOUT_MAP, DEFAULT_LAYOUT_ID } from "../catalog/index.js";
import type { ToolRegistry } from "../registry/toolRegistry.js";

const DEV = process.env.NODE_ENV !== "production";
const DIRECTOR_MODEL = "gpt-4o";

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

function fieldNamesAt(
  dataByOp: Map<string, unknown>,
  sourcePath: string
): string[] {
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

// ── Prompt builder ────────────────────────────────────────────────────────────

/**
 * Converts an OpenAPI JSON schema object to a readable field list for the prompt.
 * Preserves description strings from the spec.
 */
function schemaToFieldList(schema: Record<string, unknown> | undefined): string {
  if (!schema) return "";

  const type = schema.type as string | undefined;
  const props = schema.properties as Record<string, unknown> | undefined;
  const items = schema.items as Record<string, unknown> | undefined;

  if (type === "array" && items) {
    const itemProps = (items as Record<string, unknown>).properties as
      | Record<string, unknown>
      | undefined;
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

/**
 * Describes a runtime data value's shape — falls back to introspection
 * when the OpenAPI schema is unavailable or unhelpful.
 */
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

function enumerateSourcePaths(
  results: ToolResult[],
  registry: ToolRegistry
): SourcePathInfo[] {
  const paths: SourcePathInfo[] = [];

  for (const result of results) {
    const { operationId, data } = result;
    const schema = registry.getResponseSchema(operationId);

    if (Array.isArray(data)) {
      paths.push({
        sourcePath: operationId,
        description: describeNode(data, schema),
      });
    } else if (data !== null && typeof data === "object") {
      // Top-level object path
      paths.push({
        sourcePath: operationId,
        description: describeNode(data, schema),
      });
      // Sub-paths for each renderable nested value
      for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
        if (value === null || typeof value !== "object") continue;
        const subPath = `${operationId}.${key}`;
        const subSchema = (() => {
          if (!schema) return undefined;
          const props = (schema.properties ?? {}) as Record<string, unknown>;
          return props[key] as Record<string, unknown> | undefined;
        })();
        paths.push({
          sourcePath: subPath,
          description: describeNode(value, subSchema),
        });
      }
    }
  }

  return paths;
}

function buildPrompt(
  sourcePaths: SourcePathInfo[],
  currentLayout: ActiveLayout,
  userQuery: string
): string {
  const layoutDef = LAYOUT_MAP[currentLayout.layoutId ?? DEFAULT_LAYOUT_ID];
  const canvasLines = currentLayout.slots
    .map((s) => {
      const def = layoutDef?.slots.find((d) => d.id === s.slotId);
      const label = def ? `(${def.row},${def.col}) ${def.label}` : s.slotId;
      const content = s.render
        ? `${s.render.component} — source: "${s.render.props?.title ?? s.slotId}"`
        : "empty";
      return `  "${s.slotId}" ${label}: ${content}`;
    })
    .join("\n");

  const dataSection = sourcePaths
    .map((p) => `"${p.sourcePath}":\n${p.description.split("\n").map((l) => `  ${l}`).join("\n")}`)
    .join("\n\n");

  const validPathList = sourcePaths.map((p) => `"${p.sourcePath}"`).join(", ");

  const componentSection = COMPONENTS
    .filter((c) => c.name !== "ConfirmationBanner")  // not selectable by Director
    .map((c) => `${c.name}:\n  ${c.description}\n  fieldMapping → ${c.propContract.replace(/\n/g, "\n  ")}`)
    .join("\n\n");

  return `${VIZ_GUIDANCE}

━━━ AVAILABLE DATA ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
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
- Set sourcePath to "empty" to clear a slot.`;
}

// ── Layer-2 field validation ──────────────────────────────────────────────────

interface FieldError {
  slotId: string;
  component: ComponentName;
  sourcePath: string;
  errors: string[];
  preRetryDecision: SlotRenderDecision;  // logged so you can tell hallucination vs misread
  availableFields: string[];
}

function validateFieldMapping(
  decision: SlotRenderDecision,
  available: string[]
): string[] {
  if (decision.sourcePath === "empty") return [];
  const errors: string[] = [];
  const fieldSet = new Set(available);
  const fm = decision.fieldMapping;
  const c = decision.component;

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
        errors.push(
          `${role} item "${v}" does not exist in "${decision.sourcePath}" ` +
          `(available: ${available.join(", ")})`
        );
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
            `${c} requires either (labelField + valueField) for pre-aggregated arrays ` +
            `or groupByField for counting distributions`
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

    // No fieldMapping requirements
    case "NumberCard":
    case "StatsList":
    case "MetricGrid":
    case "EmptyState":
    case "JsonViewer":
    case "ConfirmationBanner":
      break;
  }

  return errors;
}

// ── LLM call ──────────────────────────────────────────────────────────────────

const DECISION_TOOL_NAME = "renderCanvas";

function buildToolSchema(
  validSlotIds: string[],
  validSourcePaths: string[]
): OpenAI.ChatCompletionTool {
  return {
    type: "function",
    function: {
      name: DECISION_TOOL_NAME,
      description:
        "Decide which canvas slots to update, which component to render in each, and how to map data fields to component roles.",
      parameters: {
        type: "object",
        required: ["decisions"],
        properties: {
          decisions: {
            type: "array",
            description: "One entry per slot that needs to change. Omit slots that should stay unchanged.",
            items: {
              type: "object",
              required: ["slotId", "sourcePath", "component", "fieldMapping"],
              properties: {
                slotId: {
                  type: "string",
                  enum: validSlotIds,
                  description: "Which slot to update.",
                },
                sourcePath: {
                  type: "string",
                  enum: [...validSourcePaths, "empty"],
                  description: 'Data source path, or "empty" to clear the slot.',
                },
                component: {
                  type: "string",
                  enum: COMPONENTS
                    .filter((c) => c.name !== "ConfirmationBanner")
                    .map((c) => c.name),
                  description: "Component to render in this slot.",
                },
                fieldMapping: {
                  type: "object",
                  description:
                    "Field role assignments. Use exact field names from the data description. " +
                    "Include only the keys relevant to the chosen component.",
                  properties: {
                    visibleFields:    { type: "array", items: { type: "string" } },
                    groupByField:     { type: "string" },
                    cardTitleField:   { type: "string" },
                    cardSubtitleField:{ type: "string" },
                    cardTagFields:    { type: "array", items: { type: "string" } },
                    labelField:       { type: "string" },
                    valueField:       { type: "string" },
                    xField:           { type: "string" },
                    yField:           { type: "string" },
                    timeField:        { type: "string" },
                    titleField:       { type: "string" },
                    descriptionField: { type: "string" },
                    tagField:         { type: "string" },
                    derivedTitle:     { type: "string" },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}

async function callDirector(
  messages: OpenAI.ChatCompletionMessageParam[],
  tool: OpenAI.ChatCompletionTool,
  openai: OpenAI
): Promise<{ decisions?: unknown } | null> {
  const response = await openai.chat.completions.create({
    model: DIRECTOR_MODEL,
    tool_choice: { type: "function", function: { name: DECISION_TOOL_NAME } },
    tools: [tool],
    messages,
  });

  const toolCall = response.choices[0].message.tool_calls?.[0];
  if (!toolCall) return null;

  try {
    return JSON.parse(toolCall.function.arguments) as { decisions?: unknown };
  } catch {
    return null;
  }
}

// ── Structural (layer-1) parse ────────────────────────────────────────────────

function parseDecisions(
  raw: { decisions?: unknown },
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
    const fieldMapping = (typeof d.fieldMapping === "object" && d.fieldMapping !== null)
      ? (d.fieldMapping as FieldMapping)
      : {};

    if (!slotId || !validSlotIds.has(slotId)) return [];
    if (!sourcePath || (!validSourcePaths.has(sourcePath) && sourcePath !== "empty")) return [];
    if (!component || !validComponents.has(component)) return [];

    return [{ slotId, sourcePath, component: component as ComponentName, fieldMapping }];
  });
}

// ── Public entry point ────────────────────────────────────────────────────────

/**
 * Runs the Director: one LLM call to produce slot render decisions,
 * followed by two-layer validation with a single corrective retry on layer-2 failures.
 */
export async function runDirector(
  results: ToolResult[],
  currentLayout: ActiveLayout,
  userQuery: string,
  openai: OpenAI,
  registry: ToolRegistry
): Promise<SlotRenderDecision[]> {
  const layoutDef = LAYOUT_MAP[currentLayout.layoutId ?? DEFAULT_LAYOUT_ID];
  const validSlotIds = new Set(layoutDef.slots.map((s) => s.id));
  const validComponents = new Set(
    COMPONENTS.filter((c) => c.name !== "ConfirmationBanner").map((c) => c.name)
  );

  const sourcePaths = enumerateSourcePaths(results, registry);
  const validSourcePaths = new Set(sourcePaths.map((p) => p.sourcePath));

  const dataByOp = new Map(results.map((r) => [r.operationId, r.data]));

  const prompt = buildPrompt(sourcePaths, currentLayout, userQuery);
  const tool = buildToolSchema([...validSlotIds], [...validSourcePaths]);

  if (DEV) {
    console.log("\n[Director] ━━━ INPUT ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(prompt);
    console.log("[Director] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
  }

  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: "user", content: prompt },
  ];

  const raw = await callDirector(messages, tool, openai);

  if (DEV) {
    console.log("[Director] ━━━ RAW OUTPUT ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(JSON.stringify(raw, null, 2));
    console.log("[Director] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
  }

  if (!raw) return [];

  const decisions = parseDecisions(raw, validSlotIds, validSourcePaths, validComponents);

  // ── Layer-2 validation ────────────────────────────────────────────────────

  const passing: SlotRenderDecision[] = [];
  const fieldErrors: FieldError[] = [];

  for (const decision of decisions) {
    const available = fieldNamesAt(dataByOp, decision.sourcePath);
    const errors = validateFieldMapping(decision, available);

    if (errors.length === 0) {
      passing.push(decision);
    } else {
      fieldErrors.push({
        slotId: decision.slotId,
        component: decision.component,
        sourcePath: decision.sourcePath,
        errors,
        preRetryDecision: decision,  // logged to distinguish hallucination vs misread
        availableFields: available,
      });
    }
  }

  if (fieldErrors.length === 0) {
    if (DEV) console.log(`[Director] All ${decisions.length} decision(s) passed validation.`);
    return decisions;
  }

  // ── Log pre-retry state (distinguishes hallucinated field vs wrong schema read) ─

  if (DEV) {
    console.warn(`[Director] ${fieldErrors.length} decision(s) failed layer-2 validation:`);
    for (const fe of fieldErrors) {
      console.warn(`  Slot "${fe.slotId}" (${fe.component} ← "${fe.sourcePath}"):`);
      fe.errors.forEach((e) => console.warn(`    • ${e}`));
      console.warn(`  Pre-retry fieldMapping:`, JSON.stringify(fe.preRetryDecision.fieldMapping));
      console.warn(`  Available fields: ${fe.availableFields.join(", ") || "(none)"}`);
    }
    console.warn(
      `  Hint: if the bad field name looks like a typo/hallucination → retry will fix it.\n` +
      `  If the model chose a semantically wrong field → retry may not; consider the prompt.`
    );
  }

  // ── Single corrective retry ───────────────────────────────────────────────

  const correctionLines = fieldErrors.map((fe) => {
    const fieldList = fe.availableFields.length
      ? fe.availableFields.join(", ")
      : "(no fields available — check sourcePath)";
    return (
      `Slot "${fe.slotId}" (${fe.component} using "${fe.sourcePath}"):\n` +
      fe.errors.map((e) => `  - ${e}`).join("\n") +
      `\n  All available fields for "${fe.sourcePath}": ${fieldList}`
    );
  }).join("\n\n");

  const retryMessage =
    `Your previous output had field mapping errors. Please return corrected decisions ` +
    `for ONLY the failing slots listed below. Use exact field names from the lists provided.\n\n` +
    correctionLines;

  if (DEV) {
    console.log("[Director] ━━━ RETRY MESSAGE ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(retryMessage);
    console.log("[Director] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
  }

  const retryMessages: OpenAI.ChatCompletionMessageParam[] = [
    ...messages,
    // Include the original (failed) assistant response in history for context
    { role: "assistant", content: JSON.stringify(raw) },
    { role: "user", content: retryMessage },
  ];

  const retryRaw = await callDirector(retryMessages, tool, openai);

  if (DEV) {
    console.log("[Director] ━━━ RETRY OUTPUT ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(JSON.stringify(retryRaw, null, 2));
    console.log("[Director] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
  }

  if (!retryRaw) {
    console.warn("[Director] Retry produced no output — dropping failing slots.");
    return passing;
  }

  const retryDecisions = parseDecisions(retryRaw, validSlotIds, validSourcePaths, validComponents);
  const failingSlotIds = new Set(fieldErrors.map((fe) => fe.slotId));
  const retryPassing: SlotRenderDecision[] = [];

  for (const decision of retryDecisions) {
    if (!failingSlotIds.has(decision.slotId)) continue;
    const available = fieldNamesAt(dataByOp, decision.sourcePath);
    const errors = validateFieldMapping(decision, available);
    if (errors.length === 0) {
      retryPassing.push(decision);
    } else {
      console.warn(
        `[Director] Slot "${decision.slotId}" still failed after retry — dropping.\n` +
        errors.map((e) => `  • ${e}`).join("\n")
      );
    }
  }

  const finalDecisions = [...passing, ...retryPassing];

  if (DEV) {
    console.log(
      `[Director] Final: ${finalDecisions.length} decision(s) — ` +
      `${passing.length} passed immediately, ${retryPassing.length} recovered by retry, ` +
      `${fieldErrors.length - retryPassing.length} dropped.`
    );
  }

  return finalDecisions;
}
