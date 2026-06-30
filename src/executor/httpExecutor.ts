import axios, { type AxiosRequestConfig } from "axios";
import type { ToolRegistry } from "../registry/toolRegistry.js";

// ── SSRF protection ───────────────────────────────────────────────────────────

/**
 * Blocks outbound requests to private/loopback/metadata addresses.
 *
 * Covers:
 *   - Private IPv4 ranges: 10.x, 172.16–31.x, 192.168.x, 127.x, 0.0.0.0/8
 *   - IPv6 loopback/link-local: ::1, fe80::
 *   - Cloud IMDS: 169.254.169.254 (AWS/GCP/Azure), fd00:ec2::254
 *   - Bare hostnames (no dot = no TLD, e.g. "localhost", "internal")
 *
 * Note: does not fully mitigate DNS rebinding (that requires post-resolve IP
 * checks). Blocking the known static addresses removes the obvious attack surface.
 */
export function validateOutboundUrl(rawUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`SSRF guard: invalid URL "${rawUrl}"`);
  }

  const { hostname } = parsed;

  // Bare hostnames (no dot means no TLD — catches "localhost", "internal", etc.)
  if (!hostname.includes(".") && !hostname.includes(":")) {
    throw new Error(`SSRF guard: bare hostname rejected — "${hostname}"`);
  }

  // IPv6 loopback / link-local
  const h6 = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (h6 === "::1" || h6.startsWith("fe80:") || h6 === "fd00:ec2::254") {
    throw new Error(`SSRF guard: IPv6 private/loopback address rejected — "${hostname}"`);
  }

  // Literal IPv4 checks — only fires if hostname looks like a dotted decimal
  const ipv4 = hostname.match(
    /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/
  );
  if (ipv4) {
    const [, a, b, c] = ipv4.map(Number);
    const blocked =
      a === 0 ||                                    // 0.0.0.0/8
      a === 10 ||                                   // 10.0.0.0/8
      a === 127 ||                                  // 127.0.0.0/8 (loopback)
      (a === 169 && b === 254) ||                   // 169.254.0.0/16 (link-local / IMDS)
      (a === 172 && b >= 16 && b <= 31) ||          // 172.16.0.0/12
      (a === 192 && b === 168);                     // 192.168.0.0/16

    if (blocked) {
      throw new Error(`SSRF guard: private/reserved IPv4 address rejected — "${hostname}"`);
    }
  }
}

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

  // Block SSRF before any outbound network call (production only — localhost is fine in dev)
  if (process.env.NODE_ENV === "production") {
    try {
      validateOutboundUrl(fullUrl);
    } catch (err) {
      return { success: false, data: null, error: (err as Error).message };
    }
  }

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
