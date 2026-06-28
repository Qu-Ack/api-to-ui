/**
 * Re-exports the pure predicate helpers from the catalog (used by propAssembler,
 * fieldMapper, structuralPass, and tests) and derives the CONTRACT_REGISTRY from
 * the component catalog so the structural pass always reflects the catalog state.
 */

import type { ComponentContract } from "../types.js";
import { COMPONENTS } from "../catalog/index.js";

// Re-export helpers so existing imports of e.g. `isPlainObject` from this file
// continue to work without changes.
export {
  isPrimitive,
  isPlainObject,
  isObjectArray,
  allValuesPrimitive,
  allValuesNumeric,
  countScalars,
  hasEnumField,
} from "../catalog/helpers.js";

/**
 * Flat list of { component, check } pairs derived from the catalog.
 * Multiple checks per component are preserved as separate entries (OR semantics).
 * The structural pass iterates this to find which contracts a node satisfies.
 */
export const CONTRACT_REGISTRY: ComponentContract[] = COMPONENTS.flatMap((def) =>
  def.checks.map((check) => ({ component: def.name, check }))
);
