/**
 * Local, self-contained copies of the canvas/layout wire types produced by a
 * deployed apps/agent-backend-template instance's "layout" AgentEvent.
 * Deliberately duplicated rather than imported -- mirrors
 * apps/agent-backend-template/src/catalog/types.ts by hand, matching the
 * existing duplication convention for this template (see ../agent/types.ts).
 *
 * Only the shapes this frontend actually needs to render are kept here --
 * FieldMapping/SlotRenderDecision (Director-internal, prompt-facing types)
 * are intentionally NOT duplicated, since the frontend only ever receives
 * the already-assembled `RenderInstruction.props`.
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
  renderError?: string;
}

/** The canvas state round-tripped through AgentRequest.screenContext. */
export interface ActiveLayout {
  layoutId: LayoutId;
  slots: LayoutSlotState[];
}
