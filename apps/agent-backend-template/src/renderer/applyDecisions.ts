/**
 * Applies a list of SlotRenderDecisions (from the Director) to the current
 * ActiveLayout. Adapted from the pre-refactor src/renderer/slotTransformer.ts
 * (there named applySlotDecisions), minus `SlotDataState`/`resourceTags` --
 * those existed to power LLM-free fast-refresh (INVALIDATION_MAP), which is
 * explicit future work in this stateless architecture (see plan doc).
 *
 * Per decision:
 *   - real sourcePath -> resolve the data node, assemble props, write `render`
 *   - "empty"         -> set render: null (clear the slot)
 *
 * Slots with no decision carry forward their current render unchanged.
 */

import type { ActiveLayout, LayoutSlotState, ResolvedMatch, SlotRenderDecision } from "../catalog/types.js";
import { assembleProps, AssemblyError } from "./propAssembler.js";

export function getOperationFromPath(sourcePath: string): string {
  return sourcePath.split(".")[0] ?? sourcePath;
}

function resolveNode(dataByOp: Map<string, unknown>, sourcePath: string): { found: true; node: unknown } | { found: false } {
  const rootOp = getOperationFromPath(sourcePath);
  const rootData = dataByOp.get(rootOp);
  if (rootData === undefined) return { found: false };

  const rest = sourcePath.slice(rootOp.length).replace(/^\./, "");
  if (!rest) return { found: true, node: rootData };

  const node = rest.split(".").reduce<unknown>((cur, key) => {
    if (cur !== null && typeof cur === "object" && !Array.isArray(cur)) {
      return (cur as Record<string, unknown>)[key];
    }
    return undefined;
  }, rootData);

  return { found: true, node };
}

export function applyDecisions(
  decisions: SlotRenderDecision[],
  dataByOp: Map<string, unknown>,
  currentLayout: ActiveLayout
): ActiveLayout {
  if (decisions.length === 0) return currentLayout;

  const decisionMap = new Map<string, SlotRenderDecision>(decisions.map((d) => [d.slotId, d]));

  const slots: LayoutSlotState[] = currentLayout.slots.map((slot): LayoutSlotState => {
    const decision = decisionMap.get(slot.slotId);
    if (!decision) return slot;

    if (decision.sourcePath === "empty") {
      return { ...slot, render: null, renderError: undefined };
    }

    const resolved = resolveNode(dataByOp, decision.sourcePath);
    if (!resolved.found) {
      return {
        ...slot,
        render: null,
        renderError: `No data available for "${decision.sourcePath}" -- clearing slot.`,
      };
    }

    const match: ResolvedMatch = {
      sourcePath: decision.sourcePath,
      component: decision.component,
      node: resolved.node,
    };

    try {
      const props = assembleProps(match, decision.fieldMapping);
      return {
        ...slot,
        render: { component: decision.component, slot: slot.slotId, props },
        renderError: undefined,
      };
    } catch (err) {
      const message = err instanceof AssemblyError ? err.message : `Assembly failed for ${decision.component}: ${(err as Error).message}`;
      return { ...slot, render: null, renderError: message };
    }
  });

  return { layoutId: currentLayout.layoutId, slots };
}
