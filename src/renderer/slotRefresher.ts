import type { LayoutSlotState, ResolvedMatch } from "../types.js";
import type { ToolRegistry } from "../registry/toolRegistry.js";
import { executeToolCall } from "../executor/httpExecutor.js";
import { assembleProps } from "./propAssembler.js";

// ── Path helpers ──────────────────────────────────────────────────────────────

/**
 * Returns the root operationId from a dotted sourcePath.
 * e.g. "listTodos"           → "listTodos"
 *      "getStats.summary"    → "getStats"
 *
 * Use this instead of an inline split so there is one place to update
 * if the sourcePath convention ever changes.
 */
export function getOperationFromPath(sourcePath: string): string {
  return sourcePath.split(".")[0] ?? sourcePath;
}

/**
 * Extracts the data node at a dotted sourcePath from a raw API response.
 *
 * The response is the data returned by calling `sourceEndpoint` directly.
 * The sourcePath includes the operationId prefix which is stripped before
 * traversal:
 *   sourcePath "listTodos"          → data itself (no traversal)
 *   sourcePath "getStats.summary"   → data.summary
 */
export function getNodeAtPath(
  data: unknown,
  sourcePath: string,
  sourceEndpoint: string
): unknown {
  const rest = sourcePath.slice(sourceEndpoint.length).replace(/^\./, "");
  if (!rest) return data;
  return rest.split(".").reduce<unknown>((cur, key) => {
    if (cur !== null && typeof cur === "object" && !Array.isArray(cur)) {
      return (cur as Record<string, unknown>)[key];
    }
    return undefined;
  }, data);
}

// ── Fast-path refresh ─────────────────────────────────────────────────────────

export interface SlotRefreshResult {
  slot: LayoutSlotState;
  refreshed: boolean;
}

/**
 * Re-renders a single slot using fresh API data without any LLM calls.
 *
 * Re-calls the slot's sourceEndpoint with its stored sourceArgs, extracts
 * the node at sourcePath, and runs only the deterministic prop assembler
 * with the stored fieldMapping. Component and field roles are unchanged.
 *
 * Returns { slot, refreshed: false } on any failure so the caller can
 * decide whether to surface an error rather than silently serving stale data.
 */
export async function refreshSlot(
  slot: LayoutSlotState,
  registry: ToolRegistry
): Promise<SlotRefreshResult> {
  const { dataState } = slot;
  if (!dataState || !slot.render) return { slot, refreshed: false };

  const result = await executeToolCall(
    registry,
    dataState.sourceEndpoint,
    JSON.stringify(dataState.sourceArgs)  // serialize only at the call boundary
  );

  if (result.error || result.data === null) {
    return { slot, refreshed: false };
  }

  const node = getNodeAtPath(result.data, dataState.sourcePath, dataState.sourceEndpoint);

  const match: ResolvedMatch = {
    sourcePath: dataState.sourcePath,
    component: dataState.component,
    node,
  };

  const props = assembleProps(match, dataState.fieldMapping);

  return {
    slot: {
      ...slot,
      render: { ...slot.render, props },
      dataState: { ...dataState },
    },
    refreshed: true,
  };
}
