/**
 * Catalog + canvas domain types for the Director pipeline. Ported from the
 * pre-refactor `src/types.ts` (renderer section) and `src/catalog/*.ts`.
 *
 * Deliberately kept in this app rather than shared with frontend-template:
 * this is backend/prompt-only data (never rendered), colocated with the
 * Director module, per the placement recommendation already written in both
 * READMEs. The frontend hand-duplicates only the wire-level shapes it
 * actually needs to render (see apps/frontend-template/src/layout/types.ts).
 */

export type ComponentName =
  | "DataTable"
  | "DetailCard"
  | "StatsList"
  | "MetricGrid"
  | "NumberCard"
  | "BarChart"
  | "PieChart"
  | "KanbanBoard"
  | "EmptyState"
  | "JsonViewer"
  | "LineChart"
  | "AreaChart"
  | "ScatterPlot"
  | "Timeline";

export type LayoutId = "grid-2x2";

export interface SlotDef {
  /** Slot identifier, encodes coordinates: "r1c1", "r1c2", etc. */
  id: string;
  row: number;
  col: number;
  colSpan?: number;
  label: string;
}

export interface GridLayoutDef {
  id: LayoutId;
  type: "grid";
  rows: number;
  cols: number;
  description: string;
  slots: SlotDef[];
}

export type LayoutDef = GridLayoutDef;

/**
 * Declares which source fields play which display roles for a given
 * component. Field names only -- no values. Produced by the Director,
 * consumed by the (deterministic) prop assembler.
 */
export interface FieldMapping {
  // DataTable / DetailCard
  visibleFields?: string[];
  columnLabels?: Record<string, string>;

  // KanbanBoard
  groupByField?: string;
  cardTitleField?: string;
  cardSubtitleField?: string;
  cardTagFields?: string[];

  // BarChart / PieChart
  labelField?: string;
  valueField?: string;

  // LineChart / AreaChart / ScatterPlot
  xField?: string;
  yField?: string;

  // Timeline
  timeField?: string;
  titleField?: string;
  descriptionField?: string;
  tagField?: string;

  // shared
  derivedTitle?: string;
}

export interface RenderInstruction {
  component: ComponentName;
  slot: string;
  props: Record<string, unknown>;
}

export interface LayoutSlotState {
  slotId: string;
  row: number;
  col: number;
  colSpan?: number;
  render: RenderInstruction | null;
  /** Set when prop assembly fails -- slot shows an error state instead. */
  renderError?: string;
}

/** The canvas state round-tripped through AgentRequest.screenContext. */
export interface ActiveLayout {
  layoutId: LayoutId;
  slots: LayoutSlotState[];
}

/**
 * The single output type from the Director -- one entry per slot that
 * should change this turn. Slots with no decision carry forward unchanged.
 */
export interface SlotRenderDecision {
  slotId: string;
  /** operationId, "operationId.subfield", or "empty" to clear the slot. */
  sourcePath: string;
  component: ComponentName;
  fieldMapping: FieldMapping;
}

/**
 * A data node paired with its resolved component -- constructed from a
 * SlotRenderDecision + the runtime tool-result data at sourcePath.
 */
export interface ResolvedMatch {
  sourcePath: string;
  component: ComponentName;
  node: unknown;
}
