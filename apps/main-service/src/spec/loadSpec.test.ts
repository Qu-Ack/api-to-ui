import { describe, expect, it } from "vitest";
import { loadEndpointsFromSpecSource } from "./loadSpec.js";

const INLINE_YAML = `
openapi: "3.0.3"
info:
  title: Mini API
  version: "1.0.0"
servers:
  - url: https://example.com
paths:
  /widgets:
    get:
      operationId: listWidgets
      summary: List widgets
      responses:
        "200":
          description: ok
`;

const INLINE_JSON = JSON.stringify({
  openapi: "3.0.3",
  info: { title: "Mini API", version: "1.0.0" },
  servers: [{ url: "https://example.com" }],
  paths: {
    "/widgets": {
      get: {
        operationId: "listWidgets",
        summary: "List widgets",
        responses: { "200": { description: "ok" } },
      },
    },
  },
});

describe("loadEndpointsFromSpecSource", () => {
  it("parses an inline YAML spec into EndpointDef[]", async () => {
    const endpoints = await loadEndpointsFromSpecSource({ type: "inline", content: INLINE_YAML });
    expect(endpoints.map((e) => e.operationId)).toEqual(["listWidgets"]);
    expect(endpoints[0].baseUrl).toBe("https://example.com");
  });

  it("parses an inline JSON spec into EndpointDef[]", async () => {
    const endpoints = await loadEndpointsFromSpecSource({ type: "inline", content: INLINE_JSON });
    expect(endpoints.map((e) => e.operationId)).toEqual(["listWidgets"]);
  });

  it("rejects an unparseable inline spec with a clear error", async () => {
    await expect(
      loadEndpointsFromSpecSource({ type: "inline", content: "not: [valid, yaml: :" })
    ).rejects.toThrow();
  });
});
