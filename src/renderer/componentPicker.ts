import type OpenAI from "openai";
import type { CandidateMatch, ComponentName, SlotAssignment, SlotResolution } from "../types.js";
import { COMPONENT_DESCRIPTIONS, VIZ_GUIDANCE } from "../catalog/index.js";
import { isObjectArray, isPlainObject } from "./componentContracts.js";
import { LAYOUT_MAP, DEFAULT_LAYOUT_ID } from "../catalog/index.js";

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

// ── Single-slot picker ────────────────────────────────────────────────────────

async function pickForSlot(
  resolution: SlotResolution,
  candidate: CandidateMatch,
  layoutId: string,
  openai: OpenAI
): Promise<SlotAssignment> {
  const { slotId, sourcePath, intent } = resolution;

  // Single-candidate: skip LLM entirely
  if (candidate.candidates.length === 1) {
    return { slotId, sourcePath, componentName: candidate.candidates[0] };
  }

  const layoutDef = LAYOUT_MAP[layoutId as keyof typeof LAYOUT_MAP] ?? LAYOUT_MAP[DEFAULT_LAYOUT_ID];
  const slotDef = layoutDef.slots.find((s) => s.id === slotId);
  const slotLabel = slotDef ? `(${slotDef.row},${slotDef.col}) ${slotDef.label}` : slotId;

  const schema = summarizeNode(candidate.node);
  const candidateDescriptions = candidate.candidates
    .map((c) => `- "${c}": ${COMPONENT_DESCRIPTIONS[c] ?? c}`)
    .join("\n");

  const prompt = `${VIZ_GUIDANCE}

Slot: ${slotLabel}
Data: "${sourcePath}" — ${schema}

Available components for this data:
${candidateDescriptions}

Render intent: "${intent}"

Pick the single best component for this slot from the list above.`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    tool_choice: { type: "function", function: { name: "pickComponent" } },
    tools: [
      {
        type: "function",
        function: {
          name: "pickComponent",
          description: "Select the best component for this slot.",
          parameters: {
            type: "object",
            required: ["componentName"],
            properties: {
              componentName: {
                type: "string",
                enum: candidate.candidates,
                description: "The component that best matches the render intent.",
              },
            },
          },
        },
      },
    ],
    messages: [{ role: "user", content: prompt }],
  });

  const toolCall = response.choices[0].message.tool_calls?.[0];
  if (!toolCall) {
    return { slotId, sourcePath, componentName: candidate.candidates[0] };
  }

  let args: { componentName?: string };
  try {
    args = JSON.parse(toolCall.function.arguments) as { componentName?: string };
  } catch {
    return { slotId, sourcePath, componentName: candidate.candidates[0] };
  }

  const picked = candidate.candidates.includes(args.componentName as ComponentName)
    ? (args.componentName as ComponentName)
    : candidate.candidates[0];

  return { slotId, sourcePath, componentName: picked };
}

// ── Public entry point ────────────────────────────────────────────────────────

/**
 * LLM call 2 of the slot-first pipeline.
 *
 * Runs in parallel for each SlotResolution. For each slot, picks the best
 * component from the structural candidates for that slot's sourcePath, guided
 * by the per-slot render intent string from the slot resolver.
 *
 * "empty" resolutions (to clear a slot) pass through without an LLM call.
 * Single-candidate nodes also skip the LLM call.
 */
export async function pickComponents(
  resolutions: SlotResolution[],
  candidates: CandidateMatch[],
  layoutId: string,
  openai: OpenAI
): Promise<SlotAssignment[]> {
  const candidateByPath = new Map<string, CandidateMatch>(
    candidates.map((c) => [c.sourcePath, c])
  );

  return Promise.all(
    resolutions.map((r): Promise<SlotAssignment> => {
      // Clear-slot resolution — no component needed
      if (r.sourcePath === "empty") {
        return Promise.resolve({
          slotId: r.slotId,
          sourcePath: "empty",
          componentName: "EmptyState" as ComponentName,
        });
      }

      const candidate = candidateByPath.get(r.sourcePath);
      if (!candidate) {
        // Chicken-and-egg fallback: data source not found in structural results
        console.warn(
          `[ComponentPicker] No candidates for sourcePath "${r.sourcePath}" in slot "${r.slotId}" — slot will be cleared.`
        );
        return Promise.resolve({
          slotId: r.slotId,
          sourcePath: "empty",
          componentName: "EmptyState" as ComponentName,
        });
      }

      return pickForSlot(r, candidate, layoutId, openai);
    })
  );
}
