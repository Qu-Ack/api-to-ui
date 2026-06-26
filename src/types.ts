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
