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

// Legacy ChatResult — kept for ChatPanel compatibility
export interface ChatResult {
  text: string;
  composed: ComposedRender | null;
  availableCompositions?: string[];
  mutatedResources: string[];
  isRerender?: boolean;
  // Dynamic layout fields
  activeLayout?: ActiveLayout | null;
}

export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  composed?: ComposedRender | null;
}

// ── Dynamic Layout System ─────────────────────────────────────────────────────

export type LayoutId = "grid-2x2";

export interface LayoutSlotState {
  slotId: string;
  row: number;
  col: number;
  colSpan?: number;
  render: RenderInstruction | null;
  dataState?: unknown;
  /** Set when prop assembly fails — slot shows an error UI with a retry button. */
  renderError?: string;
}

export interface ActiveLayout {
  layoutId: LayoutId;
  slots: LayoutSlotState[];
  sourceResources: string[];
}
