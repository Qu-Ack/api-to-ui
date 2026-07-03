import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ToolSetArtifact } from "../types.js";

vi.mock("axios", () => ({
  default: {
    request: vi.fn(),
  },
}));

import axios from "axios";
import { buildToolSet } from "./runtime.js";
import { validateOutboundUrl } from "./ssrfGuard.js";

const mockedRequest = vi.mocked(axios.request);

const artifact: ToolSetArtifact = {
  formatVersion: 1,
  projectId: "proj-1",
  version: 1,
  createdAt: "2026-07-04T00:00:00.000Z",
  model: { provider: "openai", modelId: "gpt-4o" },
  tools: [
    {
      name: "getTodoById",
      description: "Get a single todo by ID — [GET /todos/{id}]",
      inputSchema: {
        type: "object",
        properties: { id: { type: "integer" } },
        required: ["id"],
      },
      endpoint: {
        method: "GET",
        path: "/todos/{id}",
        baseUrl: "https://example.com",
        parameters: [
          { name: "id", in: "path", required: true, description: "id", schema: { type: "integer" } },
        ],
        responseSchema: { type: "object", properties: { id: { type: "integer" } } },
      },
    },
    {
      name: "listTodos",
      description: "List todos — [GET /todos]",
      inputSchema: {
        type: "object",
        properties: { completed: { type: "boolean" } },
      },
      endpoint: {
        method: "GET",
        path: "/todos",
        baseUrl: "https://example.com",
        parameters: [
          { name: "completed", in: "query", required: false, description: "c", schema: { type: "boolean" } },
        ],
      },
    },
    {
      name: "createTodo",
      description: "Create a todo — [POST /todos]",
      inputSchema: {
        type: "object",
        properties: { title: { type: "string" } },
        required: ["title"],
      },
      endpoint: {
        method: "POST",
        path: "/todos",
        baseUrl: "https://example.com",
        parameters: [],
        requestBodySchema: {
          type: "object",
          required: ["title"],
          properties: { title: { type: "string" } },
        },
      },
    },
  ],
};

describe("buildToolSet", () => {
  beforeEach(() => {
    mockedRequest.mockReset();
  });

  it("produces a ToolSet keyed by tool name with description + inputSchema preserved", () => {
    const toolSet = buildToolSet(artifact);
    expect(Object.keys(toolSet).sort()).toEqual(["createTodo", "getTodoById", "listTodos"].sort());
    expect(toolSet.getTodoById.description).toBe(artifact.tools[0].description);
    expect(typeof toolSet.getTodoById.execute).toBe("function");
  });

  it("execute() substitutes path params into the URL and does not send them as query/body", async () => {
    mockedRequest.mockResolvedValue({ status: 200, data: { id: 42, title: "hi" } });
    const toolSet = buildToolSet(artifact);

    await (toolSet.getTodoById.execute as (input: unknown) => Promise<unknown>)({ id: 42 });

    expect(mockedRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "GET",
        url: "https://example.com/todos/42",
      })
    );
    const callArgs = mockedRequest.mock.calls[0][0] as { params?: unknown; data?: unknown };
    expect(callArgs.params).toBeUndefined();
    expect(callArgs.data).toBeUndefined();
  });

  it("execute() sends query params on the querystring", async () => {
    mockedRequest.mockResolvedValue({ status: 200, data: [] });
    const toolSet = buildToolSet(artifact);

    await (toolSet.listTodos.execute as (input: unknown) => Promise<unknown>)({ completed: true });

    expect(mockedRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "GET",
        url: "https://example.com/todos",
        params: { completed: true },
      })
    );
  });

  it("execute() sends request-body fields as the JSON body, not the querystring", async () => {
    mockedRequest.mockResolvedValue({ status: 201, data: { id: 1, title: "hi" } });
    const toolSet = buildToolSet(artifact);

    await (toolSet.createTodo.execute as (input: unknown) => Promise<unknown>)({ title: "hi" });

    expect(mockedRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "POST",
        url: "https://example.com/todos",
        data: { title: "hi" },
      })
    );
  });
});

describe("validateOutboundUrl (SSRF guard)", () => {
  it("rejects loopback, private, and metadata addresses", () => {
    expect(() => validateOutboundUrl("http://127.0.0.1/x")).toThrow();
    expect(() => validateOutboundUrl("http://10.0.0.5/x")).toThrow();
    expect(() => validateOutboundUrl("http://192.168.1.1/x")).toThrow();
    expect(() => validateOutboundUrl("http://169.254.169.254/x")).toThrow();
    expect(() => validateOutboundUrl("http://localhost/x")).toThrow();
  });

  it("allows normal public URLs", () => {
    expect(() => validateOutboundUrl("https://example.com/todos")).not.toThrow();
  });
});
