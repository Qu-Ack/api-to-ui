/**
 * Component catalog — the single source of truth for every UI component.
 *
 * Each ComponentDef has:
 *   name        — matches ComponentName in types.ts
 *   description — one-line neutral description for LLM prompts
 *   propContract — what fieldMapping keys the Director must supply (shown in Director prompt)
 *
 * To add a component:
 *   1. Add a ComponentDef entry below.
 *   2. Add the React component in client/src/components/registry/.
 *   3. Add a renderComponent case in client/src/components/LayoutPanel.tsx.
 *   4. Add prop assembly in src/renderer/propAssembler.ts.
 */

import type { ComponentName } from "../types.js";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ComponentDef {
  name: ComponentName;
  description: string;
  /**
   * Plain-text description of what fieldMapping keys the Director must provide.
   * Shown verbatim in the Director's system prompt so the LLM knows exactly
   * what to fill in for each component.
   */
  propContract: string;
}

// ── Visualization guidance ────────────────────────────────────────────────────

export const VIZ_GUIDANCE = `
General visualization principles:
- Tables suit homogeneous lists of records where each item has the same shape.
- Key-value summaries suit flat objects that contain labelled metrics or properties.
- Charts suit numeric distributions, aggregates, or counts across categories.
- Line/area charts suit data with a time or sequential axis.
- Scatter plots suit correlation between two numeric measurements.
- Grouped columns (kanban) suit items that share a workflow status or stage.
- Timelines suit arrays of events with a timestamp and a text headline.
- Detail cards suit a single rich record viewed in isolation.
- Raw JSON is a last resort for shapes that don't fit any of the above.
`.trim();

// ── Component definitions ─────────────────────────────────────────────────────

export const COMPONENTS: ComponentDef[] = [
  {
    name: "DataTable",
    description: "Renders a list of records as a tabular grid with column headers.",
    propContract:
      "visibleFields: (optional) list of field names to show as columns — omit internal IDs and foreign keys. If omitted, all fields are shown.",
  },

  {
    name: "DetailCard",
    description: "Renders a single object as a key-value card for inspecting one record in detail.",
    propContract:
      "visibleFields: (optional) list of field names to show. If omitted, all fields are shown.",
  },

  {
    name: "StatsList",
    description:
      "Renders a compact grid of labelled metric tiles. Use for 2+ heterogeneous key-value pairs where no single number deserves prominence (e.g. a stats summary object).",
    propContract: "No fieldMapping required — keys become labels automatically.",
  },

  {
    name: "MetricGrid",
    description:
      "Enhanced metric display with bold values and optional trend indicators. Use over StatsList when you want visual emphasis on KPI values.",
    propContract:
      "No fieldMapping required — keys become metric labels automatically.",
  },

  {
    name: "NumberCard",
    description:
      "Renders a single metric prominently — one large number with a label. Use for a bare numeric value or a single-entry numeric object.",
    propContract: "No fieldMapping required.",
  },

  {
    name: "BarChart",
    description:
      "Renders a vertical bar chart for comparing values across independent categories. Use for distributions, counts, or ranked comparisons.",
    propContract:
      "One of two patterns:\n" +
      "  Pattern A — pre-aggregated array (e.g. [{category, revenue}]):\n" +
      "    labelField: (required) field whose value becomes the bar label\n" +
      "    valueField: (required) field whose value is the bar height\n" +
      "  Pattern B — raw item array (e.g. [{id, status, ...}]) counting occurrences:\n" +
      "    groupByField: (required) enum-like field to count values of\n" +
      "Prefer Pattern A when data is already aggregated. Use Pattern B to count raw items.",
  },

  {
    name: "PieChart",
    description:
      "Renders a pie/donut chart for part-of-whole distributions. Use when slices add up to a meaningful total and there are ≤8 categories.",
    propContract:
      "Same two patterns as BarChart (labelField+valueField or groupByField).",
  },

  {
    name: "LineChart",
    description:
      "Renders data as a line over time or a sequential axis. Use when one axis is a date, timestamp, or ordered index and the other is numeric.",
    propContract:
      "xField: (required) field containing the x-axis value (date, time, or label)\n" +
      "yField: (required) field containing the numeric y-axis value",
  },

  {
    name: "AreaChart",
    description:
      "Filled line chart for cumulative or stacked numeric trends over a sequential axis. Same data shape as LineChart.",
    propContract:
      "xField: (required) x-axis field (date, time, or label)\n" +
      "yField: (required) numeric y-axis field",
  },

  {
    name: "ScatterPlot",
    description:
      "Shows the correlation or clustering between two numeric fields. Use when you want to see how two measurements relate across items.",
    propContract:
      "xField: (required) numeric field for the x-axis\n" +
      "yField: (required) numeric field for the y-axis\n" +
      "labelField: (optional) field to annotate each point",
  },

  {
    name: "KanbanBoard",
    description: "Renders items grouped into columns by a status or stage field.",
    propContract:
      "groupByField: (required) enum-like field whose values become column headers\n" +
      "cardTitleField: (required) field shown as the primary card text\n" +
      "cardSubtitleField: (optional) secondary line on each card\n" +
      "cardTagFields: (optional) array of field names rendered as badge tags",
  },

  {
    name: "Timeline",
    description:
      "Chronological event feed. Use when data represents a sequence of events, activities, or history entries with timestamps.",
    propContract:
      "timeField: (required) field containing the timestamp or date string\n" +
      "titleField: (required) field for the event headline\n" +
      "descriptionField: (optional) field for body text below the headline\n" +
      "tagField: (optional) field for a status/category badge",
  },

  {
    name: "EmptyState",
    description: "Renders a placeholder message when there is nothing to display.",
    propContract: "No fieldMapping required.",
  },

  {
    name: "JsonViewer",
    description: "Renders raw JSON as a collapsible tree. Use as a last resort for ambiguous shapes.",
    propContract: "No fieldMapping required.",
  },
];

// ── Derived exports ───────────────────────────────────────────────────────────

/** Flat map of component name → description for LLM prompts. */
export const COMPONENT_DESCRIPTIONS: Record<ComponentName, string> = Object.fromEntries(
  COMPONENTS.map((c) => [c.name, c.description])
) as Record<ComponentName, string>;

/** Flat map of component name → propContract string for the Director prompt. */
export const COMPONENT_PROP_CONTRACTS: Record<ComponentName, string> = Object.fromEntries(
  COMPONENTS.map((c) => [c.name, c.propContract])
) as Record<ComponentName, string>;
