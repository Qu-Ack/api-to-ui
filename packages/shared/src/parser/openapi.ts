import SwaggerParser from "@apidevtools/swagger-parser";
import type { OpenAPI, OpenAPIV3, OpenAPIV2 } from "openapi-types";
import type { EndpointDef, EndpointParam, HttpMethod, ParameterLocation } from "../types.js";

const HTTP_METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

function sanitizeOperationId(method: string, path: string): string {
  const sanitized = path
    .replace(/\{([^}]+)\}/g, "By_$1")
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return `${method.toLowerCase()}_${sanitized}`;
}

function extractBaseUrl(api: OpenAPI.Document): string {
  const v3 = api as OpenAPIV3.Document;
  if (v3.openapi && v3.servers && v3.servers.length > 0) {
    return v3.servers[0].url.replace(/\/$/, "");
  }
  const v2 = api as OpenAPIV2.Document;
  if (v2.swagger) {
    const scheme = (v2.schemes && v2.schemes[0]) || "https";
    const host = v2.host || "localhost";
    const basePath = v2.basePath || "";
    return `${scheme}://${host}${basePath}`.replace(/\/$/, "");
  }
  return "";
}

function normalizeSchema(schema: unknown): Record<string, unknown> {
  if (!schema || typeof schema !== "object") return { type: "string" };
  return schema as Record<string, unknown>;
}

function extractResponseSchema(operation: OpenAPIV3.OperationObject): Record<string, unknown> | undefined {
  const responses = operation.responses as Record<string, OpenAPIV3.ResponseObject> | undefined;
  if (!responses) return undefined;

  // Prefer 200, then 201, then the first available success code
  const successCode = ["200", "201"].find((c) => responses[c]) ?? Object.keys(responses).find((c) => c.startsWith("2"));
  if (!successCode) return undefined;

  const response = responses[successCode] as OpenAPIV3.ResponseObject;
  const jsonContent =
    response?.content?.["application/json"] ||
    (response?.content ? Object.values(response.content)[0] : undefined);

  if (!jsonContent?.schema) return undefined;
  return normalizeSchema(jsonContent.schema);
}

function extractRequestBodySchema(operation: OpenAPIV3.OperationObject): Record<string, unknown> | undefined {
  const requestBody = operation.requestBody as OpenAPIV3.RequestBodyObject | undefined;
  if (!requestBody?.content) return undefined;

  const jsonContent =
    requestBody.content["application/json"] ||
    requestBody.content["application/x-www-form-urlencoded"] ||
    Object.values(requestBody.content)[0];

  if (!jsonContent?.schema) return undefined;
  return normalizeSchema(jsonContent.schema);
}

export async function parseOpenAPISpec(specPath: string): Promise<EndpointDef[]> {
  const api = (await SwaggerParser.dereference(specPath)) as OpenAPI.Document;
  const baseUrl = extractBaseUrl(api);
  const paths = api.paths || {};
  const endpoints: EndpointDef[] = [];

  for (const [path, pathItem] of Object.entries(paths)) {
    if (!pathItem) continue;

    for (const method of HTTP_METHODS) {
      const operation = (pathItem as Record<string, unknown>)[method.toLowerCase()] as
        | OpenAPIV3.OperationObject
        | undefined;

      if (!operation) continue;

      const operationId = operation.operationId || sanitizeOperationId(method, path);

      const parameters: EndpointParam[] = ((operation.parameters as OpenAPIV3.ParameterObject[]) || []).map(
        (p) => ({
          name: p.name,
          in: p.in as ParameterLocation,
          required: p.required ?? false,
          description: p.description,
          schema: normalizeSchema(p.schema),
        })
      );

      const requestBodySchema = extractRequestBodySchema(operation);
      const responseSchema = extractResponseSchema(operation);

      endpoints.push({
        operationId,
        method,
        path,
        summary: operation.summary || operationId,
        description: operation.description,
        parameters,
        requestBodySchema,
        responseSchema,
        baseUrl,
      });
    }
  }

  return endpoints;
}
