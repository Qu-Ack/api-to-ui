import type { EndpointDef, StoredToolDef, ToolSetArtifact, ToolSetModelConfig } from "../types.js";

/**
 * Builds the LLM-facing flattened JSON Schema for a tool's arguments — the
 * same merge `buildParametersSchema` performed in the pre-refactor
 * `ToolRegistry`, kept here only as the "what the model sees" projection.
 * The full, unflattened endpoint metadata is preserved separately on
 * `StoredToolDef.endpoint` so no information needed to actually execute the
 * call is lost by this flattening.
 */
function buildInputSchema(endpoint: EndpointDef): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];

  for (const param of endpoint.parameters) {
    properties[param.name] = {
      ...param.schema,
      description: param.description ?? `${param.in} parameter: ${param.name}`,
    };
    if (param.required) {
      required.push(param.name);
    }
  }

  if (endpoint.requestBodySchema) {
    const bodySchema = endpoint.requestBodySchema;

    if (bodySchema.type === "object" && bodySchema.properties) {
      const bodyProps = bodySchema.properties as Record<string, unknown>;
      const bodyRequired = (bodySchema.required as string[]) || [];

      for (const [key, val] of Object.entries(bodyProps)) {
        properties[key] = val;
        if (bodyRequired.includes(key)) {
          required.push(key);
        }
      }
    } else {
      properties["body"] = {
        ...bodySchema,
        description: "Request body",
      };
    }
  }

  return {
    type: "object",
    properties,
    ...(required.length > 0 ? { required } : {}),
  };
}

function buildDescription(endpoint: EndpointDef): string {
  return [endpoint.summary, endpoint.description, `[${endpoint.method} ${endpoint.path}]`]
    .filter(Boolean)
    .join(" — ");
}

function endpointToStoredToolDef(endpoint: EndpointDef): StoredToolDef {
  return {
    name: endpoint.operationId,
    description: buildDescription(endpoint),
    inputSchema: buildInputSchema(endpoint),
    endpoint: {
      method: endpoint.method,
      path: endpoint.path,
      baseUrl: endpoint.baseUrl,
      parameters: endpoint.parameters,
      ...(endpoint.requestBodySchema ? { requestBodySchema: endpoint.requestBodySchema } : {}),
      ...(endpoint.responseSchema ? { responseSchema: endpoint.responseSchema } : {}),
    },
  };
}

export interface BuildToolSetArtifactOptions {
  projectId: string;
  version: number;
  endpoints: EndpointDef[];
  model: ToolSetModelConfig;
  /** Override for testing; defaults to `new Date()`. */
  now?: Date;
}

export function endpointsToToolSetArtifact(options: BuildToolSetArtifactOptions): ToolSetArtifact {
  const { projectId, version, endpoints, model, now = new Date() } = options;

  return {
    formatVersion: 1,
    projectId,
    version,
    createdAt: now.toISOString(),
    model,
    tools: endpoints.map(endpointToStoredToolDef),
  };
}
