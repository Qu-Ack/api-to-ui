import axios, { type AxiosRequestConfig } from "axios";
import type { ToolRegistry } from "../registry/toolRegistry.js";

export interface ExecutionResult {
  success: boolean;
  status?: number;
  data: unknown;
  error?: string;
}

function interpolatePath(
  pathTemplate: string,
  args: Record<string, unknown>
): { url: string; consumed: Set<string> } {
  const consumed = new Set<string>();
  const url = pathTemplate.replace(/\{([^}]+)\}/g, (_, key: string) => {
    consumed.add(key);
    const val = args[key];
    if (val === undefined || val === null) {
      throw new Error(`Missing required path parameter: "${key}"`);
    }
    return encodeURIComponent(String(val));
  });
  return { url, consumed };
}

export async function executeToolCall(
  registry: ToolRegistry,
  operationId: string,
  rawArgs: string
): Promise<ExecutionResult> {
  const entry = registry.lookup(operationId);
  if (!entry) {
    return {
      success: false,
      data: null,
      error: `Unknown tool: "${operationId}"`,
    };
  }

  let args: Record<string, unknown>;
  try {
    args = JSON.parse(rawArgs) as Record<string, unknown>;
  } catch {
    return {
      success: false,
      data: null,
      error: `Invalid JSON arguments for "${operationId}": ${rawArgs}`,
    };
  }

  const { endpoint } = entry;

  let urlPath: string;
  let pathConsumed: Set<string>;
  try {
    ({ url: urlPath, consumed: pathConsumed } = interpolatePath(endpoint.path, args));
  } catch (err) {
    return {
      success: false,
      data: null,
      error: (err as Error).message,
    };
  }

  const fullUrl = `${endpoint.baseUrl}${urlPath}`;

  const queryParams: Record<string, unknown> = {};
  const bodyFields: Record<string, unknown> = {};

  for (const param of endpoint.parameters) {
    if (pathConsumed.has(param.name)) continue;
    const val = args[param.name];
    if (val === undefined) continue;

    if (param.in === "query") {
      queryParams[param.name] = val;
    }
  }

  const hasRequestBody = endpoint.requestBodySchema !== undefined;
  const bodyParamNames = new Set(
    hasRequestBody
      ? endpoint.parameters
          .filter((p) => p.in !== "path" && p.in !== "query" && p.in !== "header")
          .map((p) => p.name)
      : []
  );

  if (hasRequestBody) {
    const bodySchema = endpoint.requestBodySchema as Record<string, unknown>;
    if (bodySchema.type === "object" && bodySchema.properties) {
      const knownBodyKeys = Object.keys(bodySchema.properties as object);
      for (const key of knownBodyKeys) {
        if (args[key] !== undefined) bodyFields[key] = args[key];
      }
    } else if (args["body"] !== undefined) {
      Object.assign(bodyFields, args["body"]);
    }
  }

  for (const [key, val] of Object.entries(args)) {
    if (
      !pathConsumed.has(key) &&
      !(key in queryParams) &&
      !bodyParamNames.has(key) &&
      !(key in bodyFields)
    ) {
      queryParams[key] = val;
    }
  }

  const config: AxiosRequestConfig = {
    method: endpoint.method,
    url: fullUrl,
    params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
    data:
      ["POST", "PUT", "PATCH"].includes(endpoint.method) &&
      Object.keys(bodyFields).length > 0
        ? bodyFields
        : undefined,
    validateStatus: () => true,
  };

  try {
    const response = await axios(config);
    return {
      success: response.status >= 200 && response.status < 300,
      status: response.status,
      data: response.data,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      data: null,
      error: `HTTP request failed: ${message}`,
    };
  }
}
