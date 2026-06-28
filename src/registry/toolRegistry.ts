import type OpenAI from "openai";
import type { EndpointDef } from "../types.js";

export interface ToolEntry {
  tool: OpenAI.ChatCompletionTool;
  endpoint: EndpointDef;
}

function buildParametersSchema(endpoint: EndpointDef): OpenAI.FunctionParameters {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];

  for (const param of endpoint.parameters) {
    properties[param.name] = {
      ...(param.schema as Record<string, unknown>),
      description: param.description ?? `${param.in} parameter: ${param.name}`,
    };
    if (param.required) {
      required.push(param.name);
    }
  }

  if (endpoint.requestBodySchema) {
    const bodySchema = endpoint.requestBodySchema as Record<string, unknown>;

    if (bodySchema.type === "object" && bodySchema.properties) {
      const bodyProps = bodySchema.properties as Record<string, unknown>;
      const bodyRequired = (bodySchema.required as string[]) || [];

      for (const [key, val] of Object.entries(bodyProps)) {
        properties[key] = val as Record<string, unknown>;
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
    required: required.length > 0 ? required : undefined,
  };
}

export class ToolRegistry {
  private entries: Map<string, ToolEntry> = new Map();

  constructor(endpoints: EndpointDef[]) {
    for (const endpoint of endpoints) {
      const tool: OpenAI.ChatCompletionTool = {
        type: "function",
        function: {
          name: endpoint.operationId,
          description: [
            endpoint.summary,
            endpoint.description,
            `[${endpoint.method} ${endpoint.path}]`,
          ]
            .filter(Boolean)
            .join(" — "),
          parameters: buildParametersSchema(endpoint),
        },
      };

      this.entries.set(endpoint.operationId, { tool, endpoint });
    }
  }

  getTools(): OpenAI.ChatCompletionTool[] {
    return Array.from(this.entries.values()).map((e) => e.tool);
  }

  lookup(operationId: string): ToolEntry | undefined {
    return this.entries.get(operationId);
  }

  /** Returns the parsed 200-response JSON schema for an operation, if available. */
  getResponseSchema(operationId: string): Record<string, unknown> | undefined {
    return this.entries.get(operationId)?.endpoint.responseSchema;
  }

  summary(): string {
    const lines = Array.from(this.entries.values()).map(
      ({ endpoint }) =>
        `  • ${endpoint.operationId} — ${endpoint.method} ${endpoint.path}`
    );
    return lines.join("\n");
  }
}
