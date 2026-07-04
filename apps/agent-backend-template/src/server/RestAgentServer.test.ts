import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { AgentStateFetcher } from "../stateFetcher/AgentStateFetcher.js";
import type { ToolSetArtifact } from "../types.js";
import { RestAgentServer } from "./RestAgentServer.js";

const sampleArtifact: ToolSetArtifact = {
  formatVersion: 1,
  projectId: "proj-1",
  version: 1,
  createdAt: "2026-07-04T00:00:00.000Z",
  model: { provider: "openai", modelId: "gpt-4o" },
  tools: [
    {
      name: "listTodos",
      description: "List todos",
      inputSchema: { type: "object", properties: {} },
      endpoint: { method: "GET", path: "/todos", baseUrl: "https://example.com", parameters: [] },
    },
    {
      name: "createTodo",
      description: "Create a todo",
      inputSchema: { type: "object", properties: { title: { type: "string" } } },
      endpoint: {
        method: "POST",
        path: "/todos",
        baseUrl: "https://example.com",
        parameters: [],
        requestBodySchema: { type: "object", properties: { title: { type: "string" } } },
      },
    },
  ],
};

function makeFetcher(artifact: ToolSetArtifact = sampleArtifact): AgentStateFetcher {
  return { fetch: vi.fn().mockResolvedValue(artifact) };
}

describe("RestAgentServer", () => {
  let server: RestAgentServer | undefined;

  afterEach(async () => {
    await server?.stop();
    server = undefined;
  });

  it("GET /health returns 503 'starting' before start() has fetched the artifact", async () => {
    server = new RestAgentServer(makeFetcher(), { port: 0 });

    const res = await request(server.app).get("/health");

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "starting" });
  });

  it("start() fetches the artifact, builds the ToolSet, and GET /health then reports it as ready with tool names", async () => {
    const fetcher = makeFetcher();
    server = new RestAgentServer(fetcher, { port: 0 });

    await server.start();

    expect(fetcher.fetch).toHaveBeenCalledTimes(1);

    const res = await request(server.app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", tools: ["listTodos", "createTodo"] });
  });

  it("stop() can be called safely even if start() was never called", async () => {
    server = new RestAgentServer(makeFetcher(), { port: 0 });
    await expect(server.stop()).resolves.toBeUndefined();
  });
});
