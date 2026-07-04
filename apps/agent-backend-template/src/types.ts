/**
 * Local, self-contained copies of the artifact types produced by main-service's
 * spec -> ToolSetArtifact pipeline (packages/shared/src/types.ts). Deliberately
 * duplicated rather than imported: this template is designed to eventually be
 * extracted and shipped as a standalone artifact to users, independent of this
 * monorepo, so it must not depend on packages/shared at the source level.
 *
 * Keep this in sync with packages/shared/src/types.ts by hand until the
 * (out-of-scope) generation pipeline exists to keep them in lockstep.
 */

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

export type ParameterLocation = "path" | "query" | "header" | "cookie";

export interface EndpointParam {
  name: string;
  in: ParameterLocation;
  required: boolean;
  description?: string;
  schema: Record<string, unknown>;
}

/**
 * Everything needed to actually execute a stored tool's HTTP call at runtime —
 * kept distinct from the flattened, LLM-facing `inputSchema` on StoredToolDef
 * so no information (parameter locations, request/response schemas) is lost.
 */
export interface StoredToolEndpoint {
  method: HttpMethod;
  path: string;
  baseUrl: string;
  parameters: EndpointParam[];
  requestBodySchema?: Record<string, unknown>;
  responseSchema?: Record<string, unknown>;
}

export interface StoredToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  endpoint: StoredToolEndpoint;
}

export interface ToolSetModelConfig {
  provider: string;
  modelId: string;
  temperature?: number;
  maxOutputTokens?: number;
  systemPrompt?: string;
  /** Passthrough bag for provider-specific or not-yet-modeled options. */
  [key: string]: unknown;
}

export interface ToolSetArtifact {
  formatVersion: 1;
  projectId: string;
  version: number;
  createdAt: string;
  model: ToolSetModelConfig;
  tools: StoredToolDef[];
}
