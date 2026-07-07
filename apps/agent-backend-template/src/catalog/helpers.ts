/**
 * Pure predicate helpers shared across the catalog and renderer.
 * Ported verbatim from the pre-refactor src/catalog/helpers.ts.
 */

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function isObjectArray(v: unknown): v is Record<string, unknown>[] {
  return Array.isArray(v) && v.length > 0 && v.every(isPlainObject);
}
