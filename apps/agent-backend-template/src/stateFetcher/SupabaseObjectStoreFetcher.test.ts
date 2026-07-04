import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("axios", () => ({
  default: { get: vi.fn() },
}));

import axios from "axios";
import { encodeToolSetArtifact } from "../toolset/codec.js";
import type { ToolSetArtifact } from "../types.js";
import { SupabaseObjectStoreFetcher } from "./SupabaseObjectStoreFetcher.js";

const mockedGet = vi.mocked(axios.get);

const sampleArtifact: ToolSetArtifact = {
  formatVersion: 1,
  projectId: "proj-1",
  version: 2,
  createdAt: "2026-07-01T00:00:00.000Z",
  model: { provider: "openai", modelId: "gpt-4o" },
  tools: [],
};

describe("SupabaseObjectStoreFetcher", () => {
  beforeEach(() => {
    mockedGet.mockReset();
  });

  it("requests a signed URL from main-service using the project-scoped API key, then downloads and decodes the artifact from it", async () => {
    mockedGet.mockImplementation(async (url: string) => {
      if (url === "https://main.example.com/agent/toolset-url") {
        return { data: { signedUrl: "https://storage.example.com/signed/v2.msgpack", version: 2, expiresInSeconds: 300 } };
      }
      if (url === "https://storage.example.com/signed/v2.msgpack") {
        return { data: Buffer.from(encodeToolSetArtifact(sampleArtifact)) };
      }
      throw new Error(`unexpected url ${url}`);
    });

    const fetcher = new SupabaseObjectStoreFetcher({
      mainServiceUrl: "https://main.example.com",
      apiKey: "sk_test123",
    });

    const artifact = await fetcher.fetch();

    expect(mockedGet).toHaveBeenCalledWith(
      "https://main.example.com/agent/toolset-url",
      expect.objectContaining({
        headers: { Authorization: "Bearer sk_test123" },
        params: {},
      })
    );
    expect(mockedGet).toHaveBeenCalledWith(
      "https://storage.example.com/signed/v2.msgpack",
      expect.objectContaining({ responseType: "arraybuffer" })
    );
    expect(artifact).toEqual(sampleArtifact);
  });

  it("passes an explicit version through as a query param when configured", async () => {
    mockedGet.mockImplementation(async (url: string) => {
      if (url === "https://main.example.com/agent/toolset-url") {
        return { data: { signedUrl: "https://storage.example.com/signed/v1.msgpack", version: 1, expiresInSeconds: 300 } };
      }
      return { data: Buffer.from(encodeToolSetArtifact({ ...sampleArtifact, version: 1 })) };
    });

    const fetcher = new SupabaseObjectStoreFetcher({
      mainServiceUrl: "https://main.example.com",
      apiKey: "sk_test123",
      version: 1,
    });

    await fetcher.fetch();

    expect(mockedGet).toHaveBeenCalledWith(
      "https://main.example.com/agent/toolset-url",
      expect.objectContaining({ params: { version: 1 } })
    );
  });

  it("throws a descriptive error when main-service rejects the signed-url request", async () => {
    mockedGet.mockRejectedValue(new Error("Request failed with status code 401"));

    const fetcher = new SupabaseObjectStoreFetcher({
      mainServiceUrl: "https://main.example.com",
      apiKey: "sk_invalid",
    });

    await expect(fetcher.fetch()).rejects.toThrow(/Request failed with status code 401/);
  });
});
