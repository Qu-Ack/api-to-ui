import type {
  ActiveLayout,
  LayoutSlotState,
  RenderInstruction,
  ResolvedMatch,
  SlotDataState,
  SlotRenderDecision,
} from "../types.js";
import { assembleProps, AssemblyError } from "./propAssembler.js";
import { getOperationFromPath } from "./slotRefresher.js";
import { INVALIDATION_MAP } from "../catalog/index.js";

/**
 * Applies a list of SlotRenderDecisions (from the Director) to the current
 * ActiveLayout.
 *
 * Per decision:
 *   - real sourcePath → resolve the data node, assemble props, write render + dataState
 *   - "empty"         → set render: null, dataState: null (clear the slot)
 *
 * Slots with no decision carry forward their current render and dataState unchanged.
 *
 * sourceArgsByOperationId: the original call args stored as objects — serialized
 * to JSON only at the executeToolCall boundary.
 */
export async function applySlotDecisions(
  decisions: SlotRenderDecision[],
  dataByOp: Map<string, unknown>,
  currentLayout: ActiveLayout,
  sourceArgsByOperationId: Map<string, Record<string, unknown>>
): Promise<ActiveLayout> {
  const decisionMap = new Map<string, SlotRenderDecision>(
    decisions.map((d) => [d.slotId, d])
  );

  const slotResults: LayoutSlotState[] = decisions.length === 0
    ? currentLayout.slots
    : await Promise.all(
        currentLayout.slots.map(async (slot): Promise<LayoutSlotState> => {
          const decision = decisionMap.get(slot.slotId);
          if (!decision) return slot;

          if (decision.sourcePath === "empty") {
            return { ...slot, render: null, dataState: null };
          }

          // Resolve the data node at the sourcePath
          const rootOp = getOperationFromPath(decision.sourcePath);
          const rootData = dataByOp.get(rootOp);
          if (rootData === undefined) {
            console.warn(
              `[slotTransformer] No data for "${rootOp}" (sourcePath: "${decision.sourcePath}") — clearing slot.`
            );
            return { ...slot, render: null, dataState: null };
          }

          const rest = decision.sourcePath.slice(rootOp.length).replace(/^\./, "");
          const node = rest
            ? rest.split(".").reduce<unknown>((cur, key) => {
                if (cur !== null && typeof cur === "object" && !Array.isArray(cur)) {
                  return (cur as Record<string, unknown>)[key];
                }
                return undefined;
              }, rootData)
            : rootData;

          const match: ResolvedMatch = {
            sourcePath: decision.sourcePath,
            component: decision.component,
            node,
          };

          let props: Record<string, unknown>;
          try {
            props = assembleProps(match, decision.fieldMapping);
          } catch (err) {
            const message = err instanceof AssemblyError
              ? err.message
              : `Assembly failed for ${decision.component}: ${(err as Error).message}`;
            console.error(`[slotTransformer] AssemblyError on ${slot.slotId}:`, message);
            // Keep dataState so the retry endpoint can re-run the Director for this slot
            const dataState: SlotDataState = {
              sourceEndpoint: rootOp,
              sourceArgs: sourceArgsByOperationId.get(rootOp) ?? {},
              sourcePath: decision.sourcePath,
              resourceTags: INVALIDATION_MAP[rootOp] ?? [],
              component: decision.component,
              fieldMapping: decision.fieldMapping,
            };
            return { ...slot, render: null, renderError: message, dataState };
          }

          const dataState: SlotDataState = {
            sourceEndpoint: rootOp,
            sourceArgs: sourceArgsByOperationId.get(rootOp) ?? {},
            sourcePath: decision.sourcePath,
            resourceTags: INVALIDATION_MAP[rootOp] ?? [],
            component: decision.component,
            fieldMapping: decision.fieldMapping,
          };

          const render: RenderInstruction = {
            component: match.component,
            slot: slot.slotId,
            props,
            sourceResources: dataState.resourceTags,
          };

          return { ...slot, render, renderError: undefined, dataState };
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
