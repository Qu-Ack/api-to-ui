export type ComponentName =
  | "DataTable"
  | "DetailCard"
  | "ConfirmationBanner"
  | "StatsList"
  | "StatsChart"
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

export interface ChatResult {
  text: string;
  composed: ComposedRender | null;
  availableCompositions: string[];
  mutatedResources: string[];
  isRerender: boolean;
}

export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  composed?: ComposedRender | null;
}
