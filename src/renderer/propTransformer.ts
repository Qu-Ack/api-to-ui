/**
 * Legacy compatibility shim — kept so imports in tests and other legacy files
 * don't break. Field mapping is now produced by the Director; this file just
 * wraps assembleProps with an empty mapping.
 *
 * For active use, call assembleProps(match, fieldMapping) directly.
 */
import type { ResolvedMatch } from "../types.js";
import { assembleProps } from "./propAssembler.js";

export function transformToProps(match: ResolvedMatch): Record<string, unknown> {
  return assembleProps(match, {});
}
