import { describe, expect, it } from "vitest";
import { encode } from "@msgpack/msgpack";
import { decodeToolSetArtifact, encodeToolSetArtifact } from "./codec.js";
import type { ToolSetArtifact } from "../types.js";

const sampleArtifact: ToolSetArtifact = {
  formatVersion: 1,
  projectId: "proj-1",
  version: 3,
  createdAt: "2026-07-01T00:00:00.000Z",
  model: { provider: "openai", modelId: "gpt-4o", temperature: 0.2, systemPrompt: "You are helpful." },
  tools: [
    {
      name: "listWidgets",
      description: "List widgets",
      inputSchema: { type: "object", properties: {} },
      endpoint: {
        method: "GET",
        path: "/widgets",
        baseUrl: "https://example.com",
        parameters: [],
        responseSchema: { type: "array" },
      },
    },
  ],
};

describe("decodeToolSetArtifact", () => {
  it("decodes msgpack-encoded bytes back into a matching ToolSetArtifact", () => {
    const bytes = encode(sampleArtifact);
    const decoded = decodeToolSetArtifact(bytes);
    expect(decoded).toEqual(sampleArtifact);
  });

  it("round-trips through the module's own encode helper", () => {
    const bytes = encodeToolSetArtifact(sampleArtifact);
    expect(decodeToolSetArtifact(bytes)).toEqual(sampleArtifact);
  });
});
