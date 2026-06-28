import type { FieldMapping, ResolvedMatch } from "../types.js";
import { isPlainObject, isObjectArray } from "./componentContracts.js";

// ── humanize ─────────────────────────────────────────────────────────────────

/**
 * Converts snake_case, camelCase, and mixed key names to "Title Case Words".
 * Pure function — no LLM.
 *
 * Examples:
 *   "created_at"    → "Created At"
 *   "userId"        → "User Id"
 *   "total_cents"   → "Total Cents"
 *   "new_this_week" → "New This Week"
 */
export function humanize(key: string): string {
  // Insert a space before each uppercase letter sequence that follows a lowercase
  const spaced = key
    .replace(/([a-z])([A-Z])/g, "$1 $2")   // camelCase boundary
    .replace(/_+/g, " ")                    // underscores → spaces
    .replace(/\s+/g, " ")                   // collapse multiple spaces
    .trim();

  return spaced
    .split(" ")
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
}

// ── Value coercions ───────────────────────────────────────────────────────────

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(T[\d:.Z+-]+)?$/;

/**
 * Coerces any value to a display string.
 * This is the only place raw API values are read and transformed.
 */
export function coerceToString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") {
    if (ISO_DATE_RE.test(v)) {
      try {
        return new Intl.DateTimeFormat("en-US", {
          year: "numeric",
          month: "short",
          day: "numeric",
        }).format(new Date(v));
      } catch {
        return v;
      }
    }
    return v;
  }
  if (Array.isArray(v)) return v.map(coerceToString).join(", ");
  if (isPlainObject(v)) return JSON.stringify(v);
  return String(v);
}

/** Coerces a value to a number. Used for chart items. */
function coerceToNumber(v: unknown): number {
  if (typeof v === "number") return isNaN(v) ? 0 : v;
  if (typeof v === "string") {
    const n = parseFloat(v);
    return isNaN(n) ? 0 : n;
  }
  return 0;
}

// ── Path helpers ──────────────────────────────────────────────────────────────

function lastPathSegment(p: string): string {
  const parts = p.split(".");
  return parts[parts.length - 1] || "value";
}

// ── Per-component assemblers ──────────────────────────────────────────────────

function assembleDataTable(
  node: unknown,
  mapping: FieldMapping
): Record<string, unknown> {
  if (!isObjectArray(node)) {
    return { columns: [], rows: [], emptyMessage: "No data" };
  }

  const allFields = Object.keys(node[0]);
  const fields = mapping.visibleFields?.length ? mapping.visibleFields : allFields;
  const labels = mapping.columnLabels ?? {};

  const columns = fields.map((f) => labels[f] ?? humanize(f));

  const rows = node.map((item) =>
    Object.fromEntries(
      fields.map((f) => [labels[f] ?? humanize(f), coerceToString(item[f])])
    )
  );

  return {
    title: mapping.derivedTitle,
    columns,
    rows,
  };
}

function assembleDetailCard(
  node: unknown,
  mapping: FieldMapping
): Record<string, unknown> {
  if (!isPlainObject(node)) return { fields: [] };

  const allFields = Object.keys(node);
  const fields = mapping.visibleFields?.length ? mapping.visibleFields : allFields;
  const labels = mapping.columnLabels ?? {};

  return {
    title: mapping.derivedTitle,
    fields: fields.map((f) => ({
      label: labels[f] ?? humanize(f),
      value: coerceToString((node as Record<string, unknown>)[f]),
    })),
  };
}

function assembleStatsList(
  node: unknown,
  sourcePath: string,
  _mapping: FieldMapping
): Record<string, unknown> {
  // Standalone number
  if (typeof node === "number") {
    return {
      items: [{ label: humanize(lastPathSegment(sourcePath)), value: String(node) }],
    };
  }

  // Flat object
  if (isPlainObject(node)) {
    return {
      items: Object.entries(node).map(([k, v]) => ({
        label: humanize(k),
        value: coerceToString(v),
      })),
    };
  }

  return { items: [] };
}

/**
 * Shared assembly for BarChart and PieChart. Both take the same props shape
 * ({ title?, items: { label, value }[] }); the React component encodes the
 * visual type, so no `type` prop is needed here.
 */
function assembleDistributionChart(
  node: unknown,
  mapping: FieldMapping
): Record<string, unknown> {
  // Pre-aggregated flat numeric object — each key becomes a bar/slice
  if (isPlainObject(node)) {
    const items = Object.entries(node).map(([k, v]) => ({
      label: humanize(k),
      value: coerceToNumber(v),
    }));
    return { title: mapping.derivedTitle, items };
  }

  // Array of objects — count occurrences per groupByField value
  if (isObjectArray(node) && mapping.groupByField) {
    const counts = new Map<string, number>();
    for (const item of node) {
      const key = coerceToString(item[mapping.groupByField]);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const items = [...counts.entries()].map(([label, value]) => ({
      label: humanize(label),
      value,
    }));
    return { title: mapping.derivedTitle, items };
  }

  return { items: [] };
}

function assembleNumberCard(
  node: unknown,
  sourcePath: string,
  _mapping: FieldMapping
): Record<string, unknown> {
  if (typeof node === "number") {
    return { label: humanize(lastPathSegment(sourcePath)), value: node };
  }

  if (isPlainObject(node)) {
    const [[key, val]] = Object.entries(node);
    return { label: humanize(key), value: coerceToNumber(val) };
  }

  return { label: humanize(lastPathSegment(sourcePath)), value: 0 };
}

function assembleKanbanBoard(
  node: unknown,
  mapping: FieldMapping
): Record<string, unknown> {
  if (!isObjectArray(node)) return { columns: [] };

  const groupByField = mapping.groupByField ?? Object.keys(node[0])[0];
  const titleField = mapping.cardTitleField ?? Object.keys(node[0])[1] ?? Object.keys(node[0])[0];
  const subtitleField = mapping.cardSubtitleField;
  const tagFields = mapping.cardTagFields ?? [];

  // Group items by the status field value
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const item of node) {
    const groupKey = coerceToString(item[groupByField]);
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey)!.push(item);
  }

  const columns = [...groups.entries()].map(([groupValue, items]) => ({
    name: humanize(groupValue),
    cards: items.map((item) => ({
      title: coerceToString(item[titleField]),
      subtitle: subtitleField ? coerceToString(item[subtitleField]) : undefined,
      tags: tagFields.length > 0
        ? tagFields.map((f) => coerceToString(item[f])).filter(Boolean)
        : undefined,
    })),
  }));

  return { title: mapping.derivedTitle, columns };
}

function assembleEmptyState(
  _node: unknown,
  mapping: FieldMapping
): Record<string, unknown> {
  const segment = mapping.derivedTitle ?? "items";
  return { message: `No ${humanize(segment).toLowerCase()} found` };
}

function assembleJsonViewer(
  node: unknown,
  mapping: FieldMapping
): Record<string, unknown> {
  return {
    title: mapping.derivedTitle ? humanize(mapping.derivedTitle) : undefined,
    data: node,
  };
}

// ── Public entry point ────────────────────────────────────────────────────────

export function assembleProps(
  match: ResolvedMatch,
  mapping: FieldMapping
): Record<string, unknown> {
  switch (match.component) {
    case "DataTable":
      return assembleDataTable(match.node, mapping);
    case "DetailCard":
      return assembleDetailCard(match.node, mapping);
    case "StatsList":
      return assembleStatsList(match.node, match.sourcePath, mapping);
    case "NumberCard":
      return assembleNumberCard(match.node, match.sourcePath, mapping);
    case "BarChart":
      return assembleDistributionChart(match.node, mapping);
    case "PieChart":
      return assembleDistributionChart(match.node, mapping);
    case "KanbanBoard":
      return assembleKanbanBoard(match.node, mapping);
    case "EmptyState":
      return assembleEmptyState(match.node, mapping);
    case "JsonViewer":
      return assembleJsonViewer(match.node, mapping);
    default:
      return {};
  }
}
