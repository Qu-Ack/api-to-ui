/**
 * Component catalog — the single source of truth for every UI component.
 *
 * To add a component:
 *   1. Add a ComponentDef entry below (name, description, checks[]).
 *   2. Add the React component in client/src/components/registry/.
 *   3. Add a renderComponent case in client/src/components/LayoutPanel.tsx.
 *   4. Add prop assembly in src/renderer/propAssembler.ts.
 *   5. Add field mapping in src/renderer/fieldMapper.ts.
 *
 * Everything in this file (descriptions, contracts) is automatically picked up
 * by the semantic pass, layout picker, and structural pass — no other files need
 * to be changed for the LLM-facing metadata.
 */

import type { ComponentName } from "../types.js";
import {
  isPlainObject,
  isObjectArray,
  allValuesPrimitive,
  allValuesNumeric,
  countScalars,
  hasEnumField,
} from "./helpers.js";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ComponentDef {
  /** Must match a value in the ComponentName union in types.ts. */
  name: ComponentName;
  /** One-line neutral description shown to the LLM when picking a component. */
  description: string;
  /**
   * Structural predicates. A data node qualifies for this component when at
   * least one predicate returns true. Multiple entries are unioned (OR).
   */
  checks: ((node: unknown) => boolean)[];
}

// ── Visualization guidance ────────────────────────────────────────────────────
// General, neutral principles given to the semantic-pass LLM.
// Edit this to change how the LLM reasons about chart vs table vs card choices.

export const VIZ_GUIDANCE = `
General visualization principles:
- Tables suit homogeneous lists of records where each item has the same shape.
- Key-value summaries suit flat objects that contain labelled metrics or properties.
- Charts suit numeric distributions, aggregates, or counts across categories.
- Grouped columns (kanban) suit items that share a workflow status or stage.
- Detail cards suit a single rich record viewed in isolation.
- Raw JSON is a last resort for shapes that don't fit any of the above.
`.trim();

// ── Component definitions ─────────────────────────────────────────────────────

export const COMPONENTS: ComponentDef[] = [
  {
    name: "StatsList",
    description:
      "Renders a compact grid of labelled metric tiles. Use for 2+ heterogeneous key-value pairs where no single number deserves prominence (e.g. a stats summary object).",
    checks: [
      // Flat object — all primitive values, 2+ keys (key-value summary / stats)
      (node) =>
        isPlainObject(node) &&
        allValuesPrimitive(node) &&
        Object.keys(node).length >= 2,
    ],
  },

  {
    name: "NumberCard",
    description:
      "Renders a single metric prominently — one large number with a label. Use for a bare numeric value or a single-entry numeric object (e.g. { total: 42 }).",
    checks: [
      // Standalone number at a leaf path
      (node) => typeof node === "number",
      // Single-key flat object whose only value is numeric
      (node) =>
        isPlainObject(node) &&
        Object.keys(node).length === 1 &&
        allValuesNumeric(node),
    ],
  },

  {
    name: "BarChart",
    description:
      "Renders a vertical bar chart for comparing values across independent categories. Use for distributions, counts, or ranked comparisons. Prefer over PieChart when there are many categories or when the total doesn't sum to a meaningful whole.",
    checks: [
      // All-numeric flat object — pre-aggregated distribution
      (node) =>
        isPlainObject(node) &&
        allValuesNumeric(node) &&
        Object.keys(node).length >= 2 &&
        Object.keys(node).length <= 20,
      // Array of objects with an enum-like field — derive distribution by counting
      (node) => isObjectArray(node) && node.length >= 1 && hasEnumField(node),
    ],
  },

  {
    name: "PieChart",
    description:
      "Renders a pie / donut chart for part-of-whole distributions. Use when the slices add up to a meaningful total and there are ≤8 categories (e.g. tasks by status, orders by region). Prefer BarChart for many categories or non-proportional comparisons.",
    checks: [
      // All-numeric flat object — pre-aggregated distribution
      (node) =>
        isPlainObject(node) &&
        allValuesNumeric(node) &&
        Object.keys(node).length >= 2 &&
        Object.keys(node).length <= 8,
      // Array of objects with an enum-like field — derive distribution by counting
      (node) => isObjectArray(node) && node.length >= 1 && hasEnumField(node),
    ],
  },

  {
    name: "DataTable",
    description: "Renders a list of records as a tabular grid with column headers.",
    checks: [
      // Non-empty array of uniform objects — tabular data
      (node) =>
        isObjectArray(node) &&
        node.length >= 1 &&
        Object.keys(node[0]).length >= 2,
    ],
  },

  {
    name: "KanbanBoard",
    description: "Renders items grouped into columns by a status or stage field.",
    checks: [
      // Non-empty array of objects with an enum-like field — workflow / status grouping
      (node) => isObjectArray(node) && node.length >= 1 && hasEnumField(node),
    ],
  },

  {
    name: "DetailCard",
    description:
      "Renders a single object as a key-value card for inspecting one record in detail.",
    checks: [
      // Single rich object — detail view
      (node) =>
        isPlainObject(node) &&
        Object.keys(node).length >= 3 &&
        countScalars(node) >= 2,
    ],
  },

  {
    name: "EmptyState",
    description: "Renders a placeholder message when there is nothing to display.",
    checks: [
      // Empty array — nothing to show
      (node) => Array.isArray(node) && node.length === 0,
    ],
  },

  {
    name: "JsonViewer",
    description:
      "Renders raw JSON as a collapsible tree. Use as a last resort for ambiguous shapes.",
    checks: [
      // Fallback for plain objects that don't cleanly match anything else
      (node) => isPlainObject(node),
    ],
  },

  // ConfirmationBanner is not listed here because it is never selected by the
  // component matcher — it is assembled directly by the agent for mutation results.
];

// ── Derived exports ───────────────────────────────────────────────────────────

/** Flat map of component name → description for LLM prompts. */
export const COMPONENT_DESCRIPTIONS: Record<ComponentName, string> = Object.fromEntries(
  COMPONENTS.map((c) => [c.name, c.description])
) as Record<ComponentName, string>;
