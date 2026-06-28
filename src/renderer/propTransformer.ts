import type OpenAI from "openai";
import type { ResolvedMatch } from "../types.js";
import { mapFields } from "./fieldMapper.js";
import { assembleProps } from "./propAssembler.js";

/**
 * Converts a ResolvedMatch (raw API node + component name) into the props
 * object that RenderPanel expects for that component.
 *
 * Two phases, strict separation:
 *
 * 1. Field mapper (phase 1) — LLM sees field names + types only (never values).
 *    Outputs a FieldMapping: a declaration of which source field plays which role.
 *    For unambiguous components (StatsList, DetailCard, EmptyState, JsonViewer)
 *    the mapping is computed deterministically without any LLM call.
 *
 * 2. Prop assembler (phase 2) — fully deterministic. Reads the raw node values
 *    and applies type coercions (bool → "Yes"/"No", ISO date → readable string,
 *    etc.) to construct the final props shape. No LLM involvement.
 *
 * @param match      A ResolvedMatch from the component matcher.
 * @param userQuery  The user's original intent string (passed to LLM when needed).
 * @param openai     OpenAI client (used only in phase 1 for ambiguous components).
 */
export async function transformToProps(
  match: ResolvedMatch,
  userQuery: string,
  openai: OpenAI
): Promise<Record<string, unknown>> {
  const mapping = await mapFields(match, userQuery, openai);
  return assembleProps(match, mapping);
}
