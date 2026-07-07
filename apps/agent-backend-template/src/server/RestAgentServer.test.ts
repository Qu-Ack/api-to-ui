import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { AgentBackend, AgentEvent, AgentRequest } from "../agent/types.js";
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

function makeAgentBackend(events: AgentEvent[]): AgentBackend {
  return {
    async *execute() {
      for (const event of events) yield event;
    },
  };
}

describe("RestAgentServer", () => {
  let server: RestAgentServer | undefined;
  let extraHttpServer: http.Server | undefined;

  afterEach(async () => {
    await server?.stop();
    server = undefined;
    if (extraHttpServer) {
      await new Promise<void>((resolve) => extraHttpServer?.close(() => resolve()));
      extraHttpServer = undefined;
    }
  });

  it("GET /health returns 503 'starting' before start() has fetched the artifact", async () => {
    server = new RestAgentServer(makeFetcher(), () => makeAgentBackend([]), { port: 0 });

    const res = await request(server.app).get("/health");

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "starting" });
  });

  it("start() fetches the artifact, builds the ToolSet, and GET /health then reports it as ready with tool names", async () => {
    const fetcher = makeFetcher();
    server = new RestAgentServer(fetcher, () => makeAgentBackend([]), { port: 0 });

    await server.start();

    expect(fetcher.fetch).toHaveBeenCalledTimes(1);

    const res = await request(server.app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", tools: ["listTodos", "createTodo"] });
  });

  it("stop() can be called safely even if start() was never called", async () => {
    server = new RestAgentServer(makeFetcher(), () => makeAgentBackend([]), { port: 0 });
    await expect(server.stop()).resolves.toBeUndefined();
  });

  it("POST /v1/execution returns 503 before start() has finished booting", async () => {
    server = new RestAgentServer(makeFetcher(), () => makeAgentBackend([]), { port: 0 });

    const res = await request(server.app).post("/v1/execution").send({ sessionId: "s1", userQuery: "hi" });

    expect(res.status).toBe(503);
  });

  it("POST /v1/execution returns 400 when sessionId or userQuery is missing", async () => {
    server = new RestAgentServer(makeFetcher(), () => makeAgentBackend([]), { port: 0 });
    await server.start();

    const missingSessionId = await request(server.app).post("/v1/execution").send({ userQuery: "hi" });
    expect(missingSessionId.status).toBe(400);

    const missingUserQuery = await request(server.app).post("/v1/execution").send({ sessionId: "s1" });
    expect(missingUserQuery.status).toBe(400);
  });

  it("POST /v1/execution streams the AgentBackend's events as SSE data frames", async () => {
    const events: AgentEvent[] = [
      { type: "start", sessionId: "s1" },
      { type: "text-start", id: "t1" },
      { type: "text-delta", id: "t1", delta: "hi" },
      { type: "text-end", id: "t1" },
      { type: "finish", reason: "stop" },
    ];
    server = new RestAgentServer(makeFetcher(), () => makeAgentBackend(events), { port: 0 });
    await server.start();

    const res = await request(server.app)
      .post("/v1/execution")
      .send({ sessionId: "s1", userQuery: "hi", chatHistory: [], screenContext: { foo: "bar" } });

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/event-stream");
    const frames = res.text
      .trim()
      .split("\n\n")
      .filter(Boolean)
      .map((frame) => JSON.parse(frame.replace(/^data: /, "")));
    expect(frames).toEqual(events);
  });

  it("passes the parsed AgentRequest through to AgentBackend.execute", async () => {
    let received: AgentRequest | undefined;
    const backend: AgentBackend = {
      async *execute(req) {
        received = req;
        yield { type: "finish", reason: "stop" };
      },
    };
    server = new RestAgentServer(makeFetcher(), () => backend, { port: 0 });
    await server.start();

    await request(server.app)
      .post("/v1/execution")
      .send({
        sessionId: "s1",
        userQuery: "list my todos",
        chatHistory: [{ role: "user", content: "hi" }],
        screenContext: { layoutId: "grid" },
      });

    expect(received).toEqual({
      sessionId: "s1",
      userQuery: "list my todos",
      chatHistory: [{ role: "user", content: "hi" }],
      screenContext: { layoutId: "grid" },
    });
  });

  it("aborts the AgentBackend's signal when the client disconnects mid-stream", async () => {
    let capturedSignal: AbortSignal | undefined;
    const backend: AgentBackend = {
      async *execute(_req, signal) {
        capturedSignal = signal;
        yield { type: "start", sessionId: "s1" };
        await new Promise<void>(() => {
          // never resolves on its own -- only the abort signal ends this test's wait
        });
      },
    };
    server = new RestAgentServer(makeFetcher(), () => backend, { port: 0 });
    await server.start();

    extraHttpServer = http.createServer(server.app).listen(0);
    const { port } = extraHttpServer.address() as AddressInfo;

    await new Promise<void>((resolve, reject) => {
      const clientReq = http.request(
        { method: "POST", host: "127.0.0.1", port, path: "/v1/execution", headers: { "Content-Type": "application/json" } },
        (res) => {
          res.once("data", () => clientReq.destroy());
        }
      );
      clientReq.on("error", () => resolve());
      clientReq.on("close", () => resolve());
      setTimeout(reject, 2000, new Error("timed out waiting for client request to close"));
      clientReq.write(JSON.stringify({ sessionId: "s1", userQuery: "hi" }));
      clientReq.end();
    });

    await vi.waitFor(() => expect(capturedSignal?.aborted).toBe(true));
  });

  it("does not abort the signal merely because the request body has finished being read", async () => {
    // Regression test: express.json() fully drains `req` before the handler
    // even runs, so `req` emits "close" almost immediately -- long before the
    // client actually disconnects. Wiring abort-on-disconnect off of `req`
    // instead of `res` aborts every execution right after it starts.
    let capturedSignal: AbortSignal | undefined;
    let sawAbortedBeforeFinishing = false;
    const backend: AgentBackend = {
      async *execute(_req, signal) {
        capturedSignal = signal;
        yield { type: "start", sessionId: "s1" };
        await new Promise((resolve) => setTimeout(resolve, 30));
        if (signal.aborted) sawAbortedBeforeFinishing = true;
        yield { type: "finish", reason: "stop" };
      },
    };
    server = new RestAgentServer(makeFetcher(), () => backend, { port: 0 });
    await server.start();

    extraHttpServer = http.createServer(server.app).listen(0);
    const { port } = extraHttpServer.address() as AddressInfo;

    const body = await new Promise<string>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const clientReq = http.request(
        {
          method: "POST",
          host: "127.0.0.1",
          port,
          path: "/v1/execution",
          headers: { "Content-Type": "application/json" },
        },
        (res) => {
          res.on("data", (chunk) => chunks.push(chunk as Buffer));
          res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
        }
      );
      clientReq.on("error", reject);
      clientReq.end(JSON.stringify({ sessionId: "s1", userQuery: "hi" }));
    });

    expect(sawAbortedBeforeFinishing).toBe(false);
    expect(body).toContain('"type":"finish"');
    expect(capturedSignal?.aborted).toBe(true);
  });

  it("sets Access-Control-Allow-Origin on responses to the configured origin", async () => {
    server = new RestAgentServer(makeFetcher(), () => makeAgentBackend([]), {
      port: 0,
      corsAllowedOrigin: "https://myproject.github.io",
    });
    await server.start();

    const res = await request(server.app).get("/health");

    expect(res.headers["access-control-allow-origin"]).toBe("https://myproject.github.io");
  });

  it("defaults Access-Control-Allow-Origin to '*' when not configured", async () => {
    server = new RestAgentServer(makeFetcher(), () => makeAgentBackend([]), { port: 0 });
    await server.start();

    const res = await request(server.app).get("/health");

    expect(res.headers["access-control-allow-origin"]).toBe("*");
  });

  it("responds to an OPTIONS preflight request without requiring the artifact to be loaded", async () => {
    server = new RestAgentServer(makeFetcher(), () => makeAgentBackend([]), {
      port: 0,
      corsAllowedOrigin: "https://myproject.github.io",
    });

    const res = await request(server.app)
      .options("/v1/execution")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "Content-Type");

    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe("https://myproject.github.io");
    expect(res.headers["access-control-allow-methods"]).toContain("POST");
  });
});
