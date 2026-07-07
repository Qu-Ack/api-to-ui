import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, createApiClient } from "./apiClient.js";

function mockFetchOnce(response: { status: number; json?: unknown; blob?: Blob; headers?: Record<string, string> }) {
  return vi.fn().mockResolvedValue({
    status: response.status,
    ok: response.status >= 200 && response.status < 300,
    headers: new Headers(response.headers ?? {}),
    json: async () => response.json,
    blob: async () => response.blob,
  });
}

describe("createApiClient", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends the access token as a bearer header and returns parsed JSON on success", async () => {
    const fetchImpl = mockFetchOnce({ status: 200, json: [{ id: "proj-1" }] });
    const client = createApiClient("https://main.example.com", () => "token-abc", fetchImpl);

    const result = await client.getJson("/projects");

    expect(result).toEqual([{ id: "proj-1" }]);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://main.example.com/projects",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer token-abc" }),
      })
    );
  });

  it("sends a JSON body and Content-Type on postJson", async () => {
    const fetchImpl = mockFetchOnce({ status: 201, json: { id: "proj-1" } });
    const client = createApiClient("https://main.example.com", () => "token-abc", fetchImpl);

    await client.postJson("/projects", { name: "My API" });

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://main.example.com/projects",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "Content-Type": "application/json" }),
        body: JSON.stringify({ name: "My API" }),
      })
    );
  });

  it("throws ApiError with the server's error message on a non-2xx JSON response", async () => {
    const fetchImpl = mockFetchOnce({ status: 500, json: { error: "boom" } });
    const client = createApiClient("https://main.example.com", () => "token-abc", fetchImpl);

    await expect(client.getJson("/projects")).rejects.toThrow(ApiError);
    await expect(client.getJson("/projects")).rejects.toThrow("boom");
  });

  it("resolves postForBlob with the response blob and suggested filename from Content-Disposition", async () => {
    const blob = new Blob(["zip-bytes"]);
    const fetchImpl = mockFetchOnce({
      status: 200,
      blob,
      headers: { "content-disposition": 'attachment; filename="agent-backend.zip"' },
    });
    const client = createApiClient("https://main.example.com", () => "token-abc", fetchImpl);

    const result = await client.postForBlob("/projects/proj-1/generate/agent-backend");

    expect(result.blob).toBe(blob);
    expect(result.filename).toBe("agent-backend.zip");
  });

  it("falls back to a default filename when Content-Disposition is missing", async () => {
    const blob = new Blob(["zip-bytes"]);
    const fetchImpl = mockFetchOnce({ status: 200, blob });
    const client = createApiClient("https://main.example.com", () => "token-abc", fetchImpl);

    const result = await client.postForBlob("/projects/proj-1/generate/frontend", "download.zip");

    expect(result.filename).toBe("download.zip");
  });
});
