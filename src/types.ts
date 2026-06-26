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

export interface ToolResult {
  operationId: string;
  data: unknown;
  method: HttpMethod;
}

export interface ChatResult {
  text: string;
  composed: ComposedRender | null;
  availableCompositions: string[];
}
