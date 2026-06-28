import type OpenAI from "openai";
import type {
  ActiveLayout,
  CandidateMatch,
  LayoutSlotState,
  RenderInstruction,
  ResolvedMatch,
  SlotAssignment,
  SlotDataState,
} from "../types.js";
import { mapFields } from "./fieldMapper.js";
import { assembleProps } from "./propAssembler.js";
import { getOperationFromPath } from "./slotRefresher.js";
import { INVALIDATION_MAP } from "../catalog/index.js";

/**
 * Applies a list of SlotAssignments to the current ActiveLayout.
 *
 * Per assignment:
 * - real sourcePath → look up CandidateMatch for the node, run field mapper
 *   and prop assembler separately (to capture the FieldMapping), write both
 *   render and dataState into the slot
 * - "empty"         → set render: null, dataState: null (clear the slot)
 *
 * Slots with no assignment carry forward their current render and dataState unchanged.
 *
 * sourceArgsByOperationId: args used in the original GET calls this turn,
 * stored as objects (serialized to JSON only at the executeToolCall boundary).
 */
export async function applySlotAssignments(
  assignments: SlotAssignment[],
  candidates: CandidateMatch[],
  currentLayout: ActiveLayout,
  userQuery: string,
  openai: OpenAI,
  sourceArgsByOperationId: Map<string, Record<string, unknown>>
): Promise<ActiveLayout> {
  const candidateByPath = new Map<string, CandidateMatch>(
    candidates.map((c) => [c.sourcePath, c])
  );

  const assignmentMap = new Map<string, SlotAssignment>(
    assignments.map((a) => [a.slotId, a])
  );

  const slotResults: LayoutSlotState[] = await Promise.all(
    currentLayout.slots.map(async (slot): Promise<LayoutSlotState> => {
      const assignment = assignmentMap.get(slot.slotId);

      // No assignment — carry forward unchanged (render + dataState both preserved)
      if (!assignment) return slot;

      // Explicit clear
      if (assignment.sourcePath === "empty") {
        return { ...slot, render: null, dataState: null };
      }

      const candidate = candidateByPath.get(assignment.sourcePath);
      if (!candidate) {
        console.warn(
          `[slotTransformer] No candidate for sourcePath "${assignment.sourcePath}", clearing slot.`
        );
        return { ...slot, render: null, dataState: null };
      }

      const match: ResolvedMatch = {
        sourcePath: assignment.sourcePath,
        component: assignment.componentName,
        node: candidate.node,
      };

      // Phase 1: field mapper (LLM, schema-only) — capture the FieldMapping
      const fieldMapping = await mapFields(match, userQuery, openai);
      // Phase 2: prop assembler (deterministic)
      const props = assembleProps(match, fieldMapping);

      const rootOp = getOperationFromPath(assignment.sourcePath);

      const dataState: SlotDataState = {
        sourceEndpoint: rootOp,
        sourceArgs: sourceArgsByOperationId.get(rootOp) ?? {},
        sourcePath: assignment.sourcePath,
        resourceTags: INVALIDATION_MAP[rootOp] ?? [],
        component: assignment.componentName,
        fieldMapping,
      };

      const render: RenderInstruction = {
        component: match.component,
        slot: slot.slotId,
        props,
        sourceResources: dataState.resourceTags,
      };

      return { ...slot, render, dataState };
    })
  );

  return {
    layoutId: currentLayout.layoutId,
    slots: slotResults,
    sourceResources: [
      ...new Set(slotResults.flatMap((s) => s.render?.sourceResources ?? [])),
    ],
  };
}
