import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseOpenAPISpec } from "./openapi.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const TODOS_SPEC = join(__dirname, "__fixtures__/todos.yaml");

describe("parseOpenAPISpec", () => {
  it("parses every operation across all paths into a flat EndpointDef[]", async () => {
    const endpoints = await parseOpenAPISpec(TODOS_SPEC);
    const operationIds = endpoints.map((e) => e.operationId).sort();
    expect(operationIds).toEqual(
      ["createTodo", "deleteTodo", "getTodoById", "listTodos", "updateTodo"].sort()
    );
  });

  it("captures the base URL from the servers block", async () => {
    const endpoints = await parseOpenAPISpec(TODOS_SPEC);
    for (const e of endpoints) {
      expect(e.baseUrl).toBe("https://paging-bobtail-smartness.ngrok-free.dev");
    }
  });

  it("preserves parameter location, requiredness, and schema for path/query params", async () => {
    const endpoints = await parseOpenAPISpec(TODOS_SPEC);
    const getById = endpoints.find((e) => e.operationId === "getTodoById")!;
    expect(getById.method).toBe("GET");
    expect(getById.path).toBe("/todos/{id}");
    expect(getById.parameters).toEqual([
      {
        name: "id",
        in: "path",
        required: true,
        description: "The todo ID",
        schema: { type: "integer" },
      },
    ]);

    const listTodos = endpoints.find((e) => e.operationId === "listTodos")!;
    expect(listTodos.parameters[0]).toMatchObject({ name: "completed", in: "query", required: false });
  });

  it("captures the request body schema separately from path/query parameters", async () => {
    const endpoints = await parseOpenAPISpec(TODOS_SPEC);
    const createTodo = endpoints.find((e) => e.operationId === "createTodo")!;
    expect(createTodo.method).toBe("POST");
    expect(createTodo.parameters).toEqual([]);
    expect(createTodo.requestBodySchema).toMatchObject({
      type: "object",
      required: ["title"],
      properties: {
        title: { type: "string" },
        completed: { type: "boolean" },
      },
    });
  });
});
