import { describe, expect, it } from "vitest";
import type { EndpointDef } from "@api-to-ui/shared";
import { decodeToolSetArtifact } from "@api-to-ui/shared";
import { buildArtifactPayload } from "./buildArtifact.js";

const endpoint: EndpointDef = {
  operationId: "listWidgets",
  method: "GET",
  path: "/widgets",
  summary: "List widgets",
  parameters: [],
  responseSchema: { type: "array", items: { type: "object" } },
  baseUrl: "https://example.com",
};

describe("buildArtifactPayload", () => {
  it("builds an encoded artifact with a matching sha256 checksum and byte size", () => {
    const payload = buildArtifactPayload({
      projectId: "proj-1",
      version: 2,
      endpoints: [endpoint],
      model: { provider: "openai", modelId: "gpt-4o" },
    });

    expect(payload.sizeBytes).toBe(payload.bytes.byteLength);
    expect(payload.checksum).toMatch(/^[a-f0-9]{64}$/);
    expect(payload.endpointCount).toBe(1);

    const decoded = decodeToolSetArtifact(payload.bytes);
    expect(decoded.version).toBe(2);
    expect(decoded.tools[0].endpoint.responseSchema).toEqual(endpoint.responseSchema);
  });

  it("produces a different checksum for different content", () => {
    const a = buildArtifactPayload({
      projectId: "proj-1",
      version: 1,
      endpoints: [endpoint],
      model: { provider: "openai", modelId: "gpt-4o" },
    });
    const b = buildArtifactPayload({
      projectId: "proj-1",
      version: 2,
      endpoints: [endpoint],
      model: { provider: "openai", modelId: "gpt-4o" },
    });
    expect(a.checksum).not.toBe(b.checksum);
  });
});
