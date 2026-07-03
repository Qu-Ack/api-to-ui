// ── Core spec/tool types (ported from the pre-refactor `src/types.ts` and
//    `src/parser/openapi.ts` — this is the "EndpointRef" the task referred to;
//    no such type existed under that name, this is the closest match and is
//    kept unchanged in shape). ──────────────────────────────────────────────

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
  responseSchema?: Record<string, unknown>; // captured from the OpenAPI 200 response
  baseUrl: string;
}

// ── ToolSet artifact — the serializable envelope persisted to Supabase
//    Storage. A live AI SDK `ToolSet` (Record<string, Tool>) cannot itself be
//    serialized (its `execute` fields are closures), so this artifact retains
//    full EndpointDef-level fidelity (parameter locations, request body
//    schema, response schema) and is used to reconstruct a real `ToolSet` at
//    runtime via `buildToolSet()`. Nothing the old ToolRegistry/httpExecutor
//    pair relied on for making a correct HTTP call is dropped here. ─────────

export interface StoredToolDef {
  /** Tool name shown to the LLM — the operationId. */
  name: string;
  /** Combined summary + description shown to the LLM. */
  description: string;
  /** Flattened JSON Schema of call arguments — what the LLM actually sees/fills in. */
  inputSchema: Record<string, unknown>;
  /**
   * Full endpoint metadata needed to actually execute the call — kept
   * separate from `inputSchema` because the flattened schema alone cannot
   * tell you which argument goes in the path, the query string, a header,
   * or the JSON body.
   */
  endpoint: {
    method: HttpMethod;
    path: string;
    baseUrl: string;
    parameters: EndpointParam[];
    requestBodySchema?: Record<string, unknown>;
    /** 200-response JSON schema, preserved for downstream rendering/description use. */
    responseSchema?: Record<string, unknown>;
  };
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
