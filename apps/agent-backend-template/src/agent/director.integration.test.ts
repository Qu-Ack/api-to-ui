import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { describe, expect, it } from "vitest";
import { emptyActiveLayout } from "../catalog/layouts.js";
import type { StoredToolDef } from "../types.js";
import { OpenAIProvider } from "./OpenAIProvider.js";
import { runDirector, type ToolCallResult } from "./director.js";

// Loads apps/agent-backend-template/.env (gitignored, never committed) so a
// real OPENAI_API_KEY can be picked up locally. In CI this whole suite is
// skipped rather than failing -- see `describe.skipIf` below, matching the
// precedent set by VercelAiSdkAgentBackend.integration.test.ts.
dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

describe.skipIf(!OPENAI_API_KEY)("runDirector (real OpenAI integration)", () => {
  const provider = new OpenAIProvider(OPENAI_API_KEY ?? "");
  const model = provider.resolveModel("gpt-4o-mini");

  const todosTool: StoredToolDef = {
    name: "getTodos",
    description: "List the user's todo items",
    inputSchema: { type: "object", properties: {} },
    endpoint: {
      method: "GET",
      path: "/todos",
      baseUrl: "http://localhost:4001",
      parameters: [],
      responseSchema: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "number", description: "Todo id" },
            title: { type: "string", description: "Todo title" },
            status: { type: "string", description: "One of open, done" },
          },
        },
      },
    },
  };

  it(
    "picks a real component + valid field mapping for a simple list request",
    async () => {
      const results: ToolCallResult[] = [
        {
          toolName: "getTodos",
          input: {},
          output: [
            { id: 1, title: "Buy milk", status: "open" },
            { id: 2, title: "Walk dog", status: "done" },
          ],
        },
      ];

      const decisions = await runDirector(results, emptyActiveLayout(), "Show my todos in a table", [todosTool], model);

      expect(decisions.length).toBeGreaterThan(0);
      const decision = decisions[0];
      expect(["r1c1", "r1c2", "r2c1", "r2c2"]).toContain(decision.slotId);
      expect(decision.sourcePath).toBe("getTodos");
      // A reasonable model should pick DataTable (or another list-shaped
      // component) for an explicit "table" request over raw JSON.
      expect(decision.component).not.toBe("JsonViewer");
    },
    30_000
  );

  it(
    "groups by status into a KanbanBoard with a valid groupByField when asked",
    async () => {
      const results: ToolCallResult[] = [
        {
          toolName: "getTodos",
          input: {},
          output: [
            { id: 1, title: "Buy milk", status: "open" },
            { id: 2, title: "Walk dog", status: "done" },
          ],
        },
      ];

      const decisions = await runDirector(
        results,
        emptyActiveLayout(),
        "Group my todos into a kanban board by status",
        [todosTool],
        model
      );

      expect(decisions.length).toBeGreaterThan(0);
      const decision = decisions.find((d) => d.component === "KanbanBoard");
      expect(decision).toBeDefined();
      expect(decision?.fieldMapping.groupByField).toBe("status");
    },
    30_000
  );
});
