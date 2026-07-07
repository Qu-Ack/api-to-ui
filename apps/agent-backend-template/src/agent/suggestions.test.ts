import { describe, expect, it } from "vitest";
import type { StoredToolDef } from "../types.js";
import { suggestNextActions } from "./suggestions.js";

function tool(name: string, method: string, path: string): StoredToolDef {
  return {
    name,
    description: `${method} ${path}`,
    inputSchema: { type: "object", properties: {} },
    endpoint: {
      method: method as StoredToolDef["endpoint"]["method"],
      path,
      baseUrl: "https://api.example.com",
      parameters: [],
    },
  };
}

const TODO_TOOLS: StoredToolDef[] = [
  tool("listTodos", "GET", "/todos"),
  tool("createTodo", "POST", "/todos"),
  tool("getTodo", "GET", "/todos/{id}"),
  tool("updateTodo", "PATCH", "/todos/{id}"),
  tool("deleteTodo", "DELETE", "/todos/{id}"),
  tool("listUsers", "GET", "/users"),
];

describe("suggestNextActions", () => {
  it("suggests sibling operations on the same resource, excluding the one just called", () => {
    const suggestions = suggestNextActions(TODO_TOOLS, ["listTodos"]);

    const toolNames = suggestions.map((s) => s.toolName);
    expect(toolNames).toContain("createTodo");
    expect(toolNames).not.toContain("listTodos");
    // Different resource ({id} sub-path) siblings should also surface.
    expect(toolNames).toContain("getTodo");
  });

  it("normalizes path-param segments so collection and item routes are one resource group", () => {
    const suggestions = suggestNextActions(TODO_TOOLS, ["getTodo"]);
    const toolNames = suggestions.map((s) => s.toolName);

    expect(toolNames).toContain("updateTodo");
    expect(toolNames).toContain("deleteTodo");
    expect(toolNames).toContain("listTodos");
    expect(toolNames).not.toContain("getTodo");
  });

  it("does not suggest operations from unrelated resources", () => {
    const suggestions = suggestNextActions(TODO_TOOLS, ["listTodos"]);
    const toolNames = suggestions.map((s) => s.toolName);

    expect(toolNames).not.toContain("listUsers");
  });

  it("returns an empty array when no tools were called this turn", () => {
    expect(suggestNextActions(TODO_TOOLS, [])).toEqual([]);
  });

  it("returns an empty array when the called tool is unknown", () => {
    expect(suggestNextActions(TODO_TOOLS, ["nonexistentTool"])).toEqual([]);
  });

  it("de-duplicates suggestions across multiple tool calls in the same turn", () => {
    const suggestions = suggestNextActions(TODO_TOOLS, ["listTodos", "getTodo"]);
    const toolNames = suggestions.map((s) => s.toolName);
    const uniqueNames = new Set(toolNames);

    expect(toolNames.length).toBe(uniqueNames.size);
  });

  it("produces a human-readable label for each suggestion", () => {
    const suggestions = suggestNextActions(TODO_TOOLS, ["listTodos"]);
    const createSuggestion = suggestions.find((s) => s.toolName === "createTodo");

    expect(createSuggestion?.label).toMatch(/create/i);
  });
});
