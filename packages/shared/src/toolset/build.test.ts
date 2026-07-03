import { describe, expect, it } from "vitest";
import type { EndpointDef } from "../types.js";
import { endpointsToToolSetArtifact } from "./build.js";

const listTodos: EndpointDef = {
  operationId: "listTodos",
  method: "GET",
  path: "/todos",
  summary: "List all todos",
  description: "Returns a list of todos, optionally filtered by completion status.",
  parameters: [
    {
      name: "completed",
      in: "query",
      required: false,
      description: "Filter by completion status",
      schema: { type: "boolean" },
    },
  ],
  responseSchema: {
    type: "array",
    items: {
      type: "object",
      properties: {
        id: { type: "integer" },
        title: { type: "string" },
        completed: { type: "boolean" },
      },
    },
  },
  baseUrl: "https://example.com",
};

const createTodo: EndpointDef = {
  operationId: "createTodo",
  method: "POST",
  path: "/todos",
  summary: "Create a new todo",
  parameters: [],
  requestBodySchema: {
    type: "object",
    required: ["title"],
    properties: {
      title: { type: "string", description: "The todo title" },
      completed: { type: "boolean", description: "Whether the todo is completed" },
    },
  },
  responseSchema: {
    type: "object",
    properties: { id: { type: "integer" }, title: { type: "string" } },
  },
  baseUrl: "https://example.com",
};

const getTodoById: EndpointDef = {
  operationId: "getTodoById",
  method: "GET",
  path: "/todos/{id}",
  summary: "Get a single todo by ID",
  parameters: [
    { name: "id", in: "path", required: true, description: "The todo ID", schema: { type: "integer" } },
  ],
  baseUrl: "https://example.com",
};

const modelConfig = { provider: "openai", modelId: "gpt-4o", temperature: 0.2 };

describe("endpointsToToolSetArtifact", () => {
  it("produces one StoredToolDef per endpoint, named by operationId", () => {
    const artifact = endpointsToToolSetArtifact({
      projectId: "proj-1",
      version: 1,
      endpoints: [listTodos, createTodo, getTodoById],
      model: modelConfig,
    });

    expect(artifact.formatVersion).toBe(1);
    expect(artifact.projectId).toBe("proj-1");
    expect(artifact.version).toBe(1);
    expect(artifact.model).toEqual(modelConfig);
    expect(artifact.tools.map((t) => t.name).sort()).toEqual(
      ["createTodo", "getTodoById", "listTodos"].sort()
    );
  });

  it("builds a flattened inputSchema merging path/query params and request body fields", () => {
    const artifact = endpointsToToolSetArtifact({
      projectId: "proj-1",
      version: 1,
      endpoints: [createTodo],
      model: modelConfig,
    });
    const tool = artifact.tools[0];
    expect(tool.inputSchema).toMatchObject({
      type: "object",
      properties: {
        title: { type: "string" },
        completed: { type: "boolean" },
      },
      required: ["title"],
    });
  });

  it("preserves parameter location info in endpoint.parameters even though inputSchema flattens it", () => {
    const artifact = endpointsToToolSetArtifact({
      projectId: "proj-1",
      version: 1,
      endpoints: [getTodoById],
      model: modelConfig,
    });
    const tool = artifact.tools[0];
    expect(tool.endpoint.parameters).toEqual([
      { name: "id", in: "path", required: true, description: "The todo ID", schema: { type: "integer" } },
    ]);
    expect(tool.endpoint.method).toBe("GET");
    expect(tool.endpoint.path).toBe("/todos/{id}");
    expect(tool.endpoint.baseUrl).toBe("https://example.com");
  });

  it("preserves requestBodySchema verbatim on endpoint, separate from the flattened inputSchema", () => {
    const artifact = endpointsToToolSetArtifact({
      projectId: "proj-1",
      version: 1,
      endpoints: [createTodo],
      model: modelConfig,
    });
    const tool = artifact.tools[0];
    expect(tool.endpoint.requestBodySchema).toEqual(createTodo.requestBodySchema);
  });

  it("preserves responseSchema when present, and omits it when absent", () => {
    const artifact = endpointsToToolSetArtifact({
      projectId: "proj-1",
      version: 1,
      endpoints: [listTodos, getTodoById],
      model: modelConfig,
    });
    const listTool = artifact.tools.find((t) => t.name === "listTodos")!;
    const getTool = artifact.tools.find((t) => t.name === "getTodoById")!;
    expect(listTool.endpoint.responseSchema).toEqual(listTodos.responseSchema);
    expect(getTool.endpoint.responseSchema).toBeUndefined();
  });

  it("combines summary, description, and method/path into the LLM-facing description", () => {
    const artifact = endpointsToToolSetArtifact({
      projectId: "proj-1",
      version: 1,
      endpoints: [listTodos],
      model: modelConfig,
    });
    expect(artifact.tools[0].description).toContain("List all todos");
    expect(artifact.tools[0].description).toContain("Returns a list of todos");
    expect(artifact.tools[0].description).toContain("GET /todos");
  });

  it("stamps createdAt as an ISO timestamp", () => {
    const artifact = endpointsToToolSetArtifact({
      projectId: "proj-1",
      version: 1,
      endpoints: [listTodos],
      model: modelConfig,
    });
    expect(() => new Date(artifact.createdAt).toISOString()).not.toThrow();
  });
});
