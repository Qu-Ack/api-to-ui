import axios, { type AxiosRequestConfig } from "axios";
import { tool, jsonSchema, type ToolSet } from "ai";
import type { StoredToolDef, ToolSetArtifact } from "../types.js";
import { validateOutboundUrl } from "./ssrfGuard.js";

/**
 * Converts a fetched (decoded) ToolSetArtifact into a real, callable Vercel
 * AI SDK ToolSet (Record<string, Tool>). This is the only place `execute`
 * closures are created for the artifact's tools — unlike the equivalent
 * `buildToolSet` in packages/shared (which exists purely so main-service's
 * tests can prove an artifact round-trips correctly), this copy is meant to
 * actually execute real HTTP calls in a deployed agent backend, so the SSRF
 * guard is enforced unconditionally rather than gated behind NODE_ENV.
 */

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

async function executeStoredTool(storedTool: StoredToolDef, args: Record<string, unknown>): Promise<unknown> {
  const { endpoint } = storedTool;

  const { url: urlPath, consumed: pathConsumed } = interpolatePath(endpoint.path, args);
  const fullUrl = `${endpoint.baseUrl}${urlPath}`;

  validateOutboundUrl(fullUrl);

  const queryParams: Record<string, unknown> = {};
  const headers: Record<string, unknown> = {};

  for (const param of endpoint.parameters) {
    if (pathConsumed.has(param.name)) continue;
    const val = args[param.name];
    if (val === undefined) continue;

    if (param.in === "query") {
      queryParams[param.name] = val;
    } else if (param.in === "header") {
      headers[param.name] = val;
    }
  }

  const bodyFields: Record<string, unknown> = {};
  const hasRequestBody = endpoint.requestBodySchema !== undefined;

  if (hasRequestBody) {
    const bodySchema = endpoint.requestBodySchema as Record<string, unknown>;
    if (bodySchema.type === "object" && bodySchema.properties) {
      const knownBodyKeys = Object.keys(bodySchema.properties as object);
      for (const key of knownBodyKeys) {
        if (args[key] !== undefined) bodyFields[key] = args[key];
      }
    } else if (args["body"] !== undefined) {
      Object.assign(bodyFields, args["body"] as Record<string, unknown>);
    }
  }

  const config: AxiosRequestConfig = {
    method: endpoint.method,
    url: fullUrl,
    params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
    headers: Object.keys(headers).length > 0 ? (headers as Record<string, string>) : undefined,
    data:
      ["POST", "PUT", "PATCH"].includes(endpoint.method) && Object.keys(bodyFields).length > 0
        ? bodyFields
        : undefined,
    validateStatus: () => true,
  };

  const response = await axios.request(config);
  return response.data;
}

export function toolSetArtifactToToolSet(artifact: ToolSetArtifact): ToolSet {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const toolSet: Record<string, any> = {};

  for (const storedTool of artifact.tools) {
    toolSet[storedTool.name] = tool({
      description: storedTool.description,
      inputSchema: jsonSchema(storedTool.inputSchema),
      execute: (input: unknown) => executeStoredTool(storedTool, input as Record<string, unknown>),
    });
  }

  return toolSet as ToolSet;
}
