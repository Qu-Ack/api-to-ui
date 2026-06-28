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
  | "JsonViewer";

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
  render: RenderInstruction | null;  // null = empty slot; visual half of slot state
  dataState: SlotDataState | null;   // null = empty slot; data half — enables fast-path refresh
}

/** The live canvas — what the render panel currently shows. */
export interface ActiveLayout {
  layoutId: LayoutId;
  slots: LayoutSlotState[];
  sourceResources: string[];
}

/**
 * Output of the Slot Resolver (LLM call 1).
 * Identifies which slot to update and carries a focused render intent for
 * the Component Picker to act on.
 */
export interface SlotResolution {
  slotId: string;    // target slot, e.g. "r1c1"
  sourcePath: string; // which data node to use, or "empty" to clear
  intent: string;    // focused description for component picker, e.g. "pie chart of todos by status"
}

/**
 * A fully resolved slot assignment — slot, data source, and chosen component.
 * Produced by the Component Picker (LLM call 2) from a SlotResolution.
 */
export interface SlotAssignment {
  slotId: string;
  sourcePath: string;       // "empty" to clear the slot
  componentName: ComponentName;
}

/** ChatResult v2 — carries ActiveLayout instead of ComposedRender. */
export interface ActiveChatResult {
  text: string;
  activeLayout: ActiveLayout | null;
  mutatedResources: string[];
}

// ── Component Matcher types ───────────────────────────────────────────────────

/** Declared once per component. The check() predicate is the structural contract. */
export interface ComponentContract {
  component: ComponentName;
  check: (node: unknown) => boolean;
}

/** Output of the structural pass. All components whose contract this node satisfies. */
export interface CandidateMatch {
  sourcePath: string;
  node: unknown;
  candidates: ComponentName[];
}

/**
 * A data node with a resolved component — constructed by the Slot Transformer
 * from a SlotAssignment + the corresponding CandidateMatch node.
 */
export interface ResolvedMatch {
  sourcePath: string;
  component: ComponentName;
  node: unknown;
  /** API resource names this match was derived from (annotated by the agent). */
  sourceResources?: string[];
}

// ── Prop Transformer types ────────────────────────────────────────────────────

/**
 * Declares which source fields play which display roles.
 * Produced by the field mapper (phase 1). Contains field names only — no values.
 * Consumed by the prop assembler (phase 2) together with the raw node.
 */
export interface FieldMapping {
  // DataTable
  visibleFields?: string[];              // which keys to include as columns
  columnLabels?: Record<string, string>; // display-name overrides per key

  // KanbanBoard
  groupByField?: string;                 // field to group items into columns
  cardTitleField?: string;               // field for the card's primary label
  cardSubtitleField?: string;            // optional secondary line on each card
  cardTagFields?: string[];              // fields rendered as badge tags

  // shared
  derivedTitle?: string;                 // title derived from sourcePath (no data read)
}
