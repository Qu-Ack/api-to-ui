/**
 * Pure predicate helpers shared across the catalog and renderer.
 * No imports from the rest of the codebase — this is the base layer.
 */

export function isPrimitive(v: unknown): boolean {
  return v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean";
}

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function isObjectArray(v: unknown): v is Record<string, unknown>[] {
  return Array.isArray(v) && v.length > 0 && v.every(isPlainObject);
}

export function allValuesPrimitive(obj: Record<string, unknown>): boolean {
  return Object.values(obj).every(isPrimitive);
}

export function allValuesNumeric(obj: Record<string, unknown>): boolean {
  const values = Object.values(obj);
  return values.length > 0 && values.every((v) => typeof v === "number");
}

export function countScalars(obj: Record<string, unknown>): number {
  return Object.values(obj).filter(isPrimitive).length;
}

/**
 * Returns true when at least one key in the array's items has
 * 2–10 distinct values across all items (enum-like field).
 */
export function hasEnumField(arr: Record<string, unknown>[]): boolean {
  const keys = Object.keys(arr[0]);
  return keys.some((key) => {
    const unique = new Set(arr.map((item) => item[key]));
    return unique.size >= 2 && unique.size <= 10;
  });
}
