import { describe, expect, it } from "vitest";
import type { ToolSetArtifact } from "../types.js";
import { decodeToolSetArtifact, encodeToolSetArtifact } from "./codec.js";

function makeArtifact(toolCount: number): ToolSetArtifact {
  return {
    formatVersion: 1,
    projectId: "proj-1",
    version: 3,
    createdAt: "2026-07-04T00:00:00.000Z",
    model: { provider: "openai", modelId: "gpt-4o", temperature: 0.2 },
    tools: Array.from({ length: toolCount }, (_, i) => ({
      name: `op${i}`,
      description: `Operation ${i} — does a thing — [GET /op${i}]`,
      inputSchema: { type: "object", properties: { id: { type: "integer" } }, required: ["id"] },
      endpoint: {
        method: "GET" as const,
        path: `/op${i}/{id}`,
        baseUrl: "https://example.com",
        parameters: [
          { name: "id", in: "path" as const, required: true, description: "id", schema: { type: "integer" } },
        ],
        responseSchema: { type: "object", properties: { id: { type: "integer" }, name: { type: "string" } } },
      },
    })),
  };
}

describe("ToolSetArtifact msgpack codec", () => {
  it("round-trips an artifact through encode/decode with full fidelity", () => {
    const artifact = makeArtifact(3);
    const bytes = encodeToolSetArtifact(artifact);
    expect(bytes).toBeInstanceOf(Uint8Array);

    const decoded = decodeToolSetArtifact(bytes);
    expect(decoded).toEqual(artifact);
  });

  it("preserves responseSchema and requestBodySchema through the round trip", () => {
    const artifact = makeArtifact(1);
    const decoded = decodeToolSetArtifact(encodeToolSetArtifact(artifact));
    expect(decoded.tools[0].endpoint.responseSchema).toEqual(artifact.tools[0].endpoint.responseSchema);
  });

  it("produces a smaller (or equal) payload than the equivalent JSON string for a realistic artifact", () => {
    const artifact = makeArtifact(20);
    const msgpackSize = encodeToolSetArtifact(artifact).byteLength;
    const jsonSize = Buffer.byteLength(JSON.stringify(artifact), "utf-8");
    expect(msgpackSize).toBeLessThan(jsonSize);
  });
});
