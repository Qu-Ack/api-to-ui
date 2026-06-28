import type { CandidateMatch } from "../types.js";
import { runStructuralPass } from "./structuralPass.js";

/**
 * Given an arbitrary API response, runs the structural pass and returns
 * every candidate match. Containment resolution is applied so deepest-path
 * matches win over their ancestors.
 *
 * Component selection (which candidate to use for each slot) is now the
 * responsibility of componentPicker.ts, which runs per-slot after the
 * slot resolver has decided which slots to update.
 *
 * @param apiResponse  Raw merged API response body (any shape).
 */
export function matchComponents(apiResponse: unknown): CandidateMatch[] {
  return runStructuralPass(apiResponse);
}
