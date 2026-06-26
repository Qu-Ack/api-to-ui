export type ComponentName =
  | "DataTable"
  | "DetailCard"
  | "ConfirmationBanner"
  | "StatsList"
  | "EmptyState"
  | "JsonViewer";

export type LayoutHint = "stack" | "grid-2col" | "sidebar-main";

export interface RenderInstruction {
  component: ComponentName;
  slot: string;
  props: Record<string, unknown>;
}

export interface ComposedRender {
  compositionName: string;
  layout: LayoutHint;
  renders: RenderInstruction[];
}

export interface ChatResult {
  text: string;
  composed: ComposedRender | null;
  availableCompositions: string[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  composed?: ComposedRender | null;
}
