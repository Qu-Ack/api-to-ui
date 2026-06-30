export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

export type ParameterLocation = "path" | "query" | "header" | "cookie";

export interface EndpointParam {
  name: string;
  in: ParameterLocation;
  required: boolean;
  description?: string;
  schema: Record<string, unknown>;
}

export interface EndpointDef {
  operationId: string;
  method: HttpMethod;
  path: string;
  summary: string;
  description?: string;
  parameters: EndpointParam[];
  requestBodySchema?: Record<string, unknown>;
  responseSchema?: Record<string, unknown>;  // captured from the OpenAPI 200 response
  baseUrl: string;
}

// ── Renderer types ────────────────────────────────────────────────────────────

export type ComponentName =
  | "DataTable"
  | "DetailCard"
  | "ConfirmationBanner"
  | "StatsList"
  | "NumberCard"
  | "BarChart"
  | "PieChart"
  | "KanbanBoard"
  | "EmptyState"
  | "JsonViewer"
  | "LineChart"
  | "AreaChart"
  | "ScatterPlot"
  | "MetricGrid"
  | "Timeline";

export type LayoutHint = "stack" | "grid-2col" | "sidebar-main";

export interface RenderInstruction {
  component: ComponentName;
  slot: string;
  props: Record<string, unknown>;
  sourceResources: string[];
}

export interface ComposedRender {
  compositionId: string;
  compositionName: string;
  layout: LayoutHint;
  renders: RenderInstruction[];
  sourceResources: string[];
}

export interface ToolResult {
  operationId: string;
  data: unknown;
  method: HttpMethod;
  resource: string;
}

export interface ChatResult {
  text: string;
  composed: ComposedRender | null;
  availableCompositions: string[];
  mutatedResources: string[];
  isRerender: boolean;
}

// ── Dynamic Layout System types ───────────────────────────────────────────────

/** Must match the ids defined in src/catalog/layouts.ts. */
export type LayoutId = "grid-2x2";

/**
 * Everything needed to re-render a slot without any LLM calls.
 * Written once by the slot transformer when a slot is first populated.
 * Used by the fast-path refresher on mutation invalidation.
 */
export interface SlotDataState {
  sourceEndpoint: string;               // operationId to re-call, e.g. "listTodos"
  sourceArgs: Record<string, unknown>;  // args as object — serialized to JSON only at the call boundary
  sourcePath: string;                   // dotted path within response, e.g. "listTodos" or "getStats.summary"
  resourceTags: string[];               // e.g. ["todos"] — matched against INVALIDATION_MAP
  component: ComponentName;
  fieldMapping: FieldMapping;
}

export interface LayoutSlotState {
  slotId: string;  // e.g. "r1c1", "r2c2"
  row: number;     // 1-indexed grid row
  col: number;     // 1-indexed grid column
  colSpan?: number;
  render: RenderInstruction | null;  // null = empty slot; visual half of slot state
  dataState: SlotDataState | null;   // null = empty slot; data half — enables fast-path refresh
  /** Set when prop assembly fails — slot shows an error UI with a retry button. */
  renderError?: string;
}

/** The live canvas — what the render panel currently shows. */
export interface ActiveLayout {
  layoutId: LayoutId;
  slots: LayoutSlotState[];
  sourceResources: string[];
}

/**
 * The single output type from the Director (replaces SlotResolution +
 * SlotAssignment + the per-slot FieldMapping from the old fieldMapper).
 * Produced in one LLM call that sees the full picture.
 */
export interface SlotRenderDecision {
  slotId: string;
  sourcePath: string;       // operationId, "operationId.subfield", or "empty"
  component: ComponentName;
  fieldMapping: FieldMapping;
}

/** ChatResult v2 — carries ActiveLayout instead of ComposedRender. */
export interface ActiveChatResult {
  text: string;
  activeLayout: ActiveLayout | null;
  mutatedResources: string[];
}

/**
 * A data node paired with a resolved component — constructed by the Slot
 * Transformer from a SlotRenderDecision + the runtime data node at sourcePath.
 */
export interface ResolvedMatch {
  sourcePath: string;
  component: ComponentName;
  node: unknown;
  sourceResources?: string[];
}

// ── Prop Transformer types ────────────────────────────────────────────────────

/**
 * Declares which source fields play which display roles.
 * Produced by the field mapper (phase 1). Contains field names only — no values.
 * Consumed by the prop assembler (phase 2) together with the raw node.
 */
export interface FieldMapping {
  // DataTable / DetailCard
  visibleFields?: string[];              // which keys to include as columns / fields
  columnLabels?: Record<string, string>; // display-name overrides per key

  // KanbanBoard
  groupByField?: string;                 // field to group items into columns (also: counting BarChart/PieChart)
  cardTitleField?: string;               // field for the card's primary label
  cardSubtitleField?: string;            // optional secondary line on each card
  cardTagFields?: string[];              // fields rendered as badge tags

  // BarChart / PieChart — pre-aggregated arrays with explicit label + value columns
  labelField?: string;                   // field whose value becomes the category label
  valueField?: string;                   // field whose value becomes the bar/slice magnitude

  // LineChart / AreaChart / ScatterPlot
  xField?: string;                       // field mapped to the x-axis
  yField?: string;                       // field mapped to the y-axis
  // ScatterPlot reuses labelField (above) for optional point annotations

  // Timeline
  timeField?: string;                    // field containing the timestamp / date string
  titleField?: string;                   // field for the event headline
  descriptionField?: string;             // optional body text field
  tagField?: string;                     // optional status/category badge field

  // shared
  derivedTitle?: string;                 // title derived from sourcePath (no data read)
}
