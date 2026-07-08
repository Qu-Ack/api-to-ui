import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LanguageModel } from "ai";
import { emptyActiveLayout } from "../catalog/layouts.js";
import type { StoredToolDef } from "../types.js";

const generateObjectMock = vi.fn();

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    generateObject: (...args: unknown[]) => generateObjectMock(...args),
  };
});

import { enumerateSourcePaths, runDirector, type ToolCallResult } from "./director.js";

const fakeModel = {} as LanguageModel;

function makeTool(overrides: Partial<StoredToolDef> = {}): StoredToolDef {
  return {
    name: "getTodos",
    description: "List todos",
    inputSchema: { type: "object", properties: {} },
    endpoint: { method: "GET", path: "/todos", baseUrl: "http://localhost:4001", parameters: [] },
    ...overrides,
  };
}

beforeEach(() => {
  generateObjectMock.mockReset();
});

describe("enumerateSourcePaths", () => {
  it("emits a top-level path for array results", () => {
    const results: ToolCallResult[] = [{ toolName: "getTodos", input: {}, output: [{ id: 1, title: "Buy milk" }] }];
    const paths = enumerateSourcePaths(results, [makeTool()]);
    expect(paths.map((p) => p.sourcePath)).toEqual(["getTodos"]);
    expect(paths[0].description).toContain("array[1]");
  });

  it("emits sub-paths for nested object fields", () => {
    const results: ToolCallResult[] = [
      { toolName: "getAnalytics", input: {}, output: { revenueByCategory: { Electronics: 1 }, total: 5 } },
    ];
    const tool = makeTool({ name: "getAnalytics" });
    const paths = enumerateSourcePaths(results, [tool]);
    expect(paths.map((p) => p.sourcePath).sort()).toEqual(["getAnalytics", "getAnalytics.revenueByCategory"]);
  });
});

describe("runDirector", () => {
  const layout = emptyActiveLayout();
  const tools = [makeTool()];
  const results: ToolCallResult[] = [{ toolName: "getTodos", input: {}, output: [{ id: 1, title: "Buy milk", status: "open" }] }];

  it("returns decisions when the model output passes validation on the first try", async () => {
    generateObjectMock.mockResolvedValueOnce({
      object: {
        decisions: [{ slotId: "r1c1", sourcePath: "getTodos", component: "DataTable", fieldMapping: { visibleFields: ["title"] } }],
      },
    });

    const decisions = await runDirector(results, layout, "show my todos", tools, fakeModel);

    expect(decisions).toEqual([
      { slotId: "r1c1", sourcePath: "getTodos", component: "DataTable", fieldMapping: { visibleFields: ["title"] } },
    ]);
    expect(generateObjectMock).toHaveBeenCalledTimes(1);
  });

  it("drops structurally invalid decisions (unknown slotId/component/sourcePath)", async () => {
    generateObjectMock.mockResolvedValueOnce({
      object: {
        decisions: [
          { slotId: "not-a-slot", sourcePath: "getTodos", component: "DataTable", fieldMapping: {} },
          { slotId: "r1c1", sourcePath: "getTodos", component: "NotAComponent", fieldMapping: {} },
          { slotId: "r1c2", sourcePath: "not-a-path", component: "DataTable", fieldMapping: {} },
        ],
      },
    });

    const decisions = await runDirector(results, layout, "show my todos", tools, fakeModel);
    expect(decisions).toEqual([]);
  });

  it("retries once on layer-2 field validation failure and returns the corrected decision", async () => {
    generateObjectMock
      .mockResolvedValueOnce({
        object: {
          decisions: [
            { slotId: "r1c1", sourcePath: "getTodos", component: "KanbanBoard", fieldMapping: { groupByField: "bogus_field", cardTitleField: "title" } },
          ],
        },
      })
      .mockResolvedValueOnce({
        object: {
          decisions: [
            { slotId: "r1c1", sourcePath: "getTodos", component: "KanbanBoard", fieldMapping: { groupByField: "status", cardTitleField: "title" } },
          ],
        },
      });

    const decisions = await runDirector(results, layout, "group my todos by status", tools, fakeModel);

    expect(generateObjectMock).toHaveBeenCalledTimes(2);
    expect(decisions).toEqual([
      { slotId: "r1c1", sourcePath: "getTodos", component: "KanbanBoard", fieldMapping: { groupByField: "status", cardTitleField: "title" } },
    ]);
  });

  it("drops slots that still fail validation after the retry", async () => {
    generateObjectMock
      .mockResolvedValueOnce({
        object: {
          decisions: [{ slotId: "r1c1", sourcePath: "getTodos", component: "KanbanBoard", fieldMapping: {} }],
        },
      })
      .mockResolvedValueOnce({
        object: {
          decisions: [{ slotId: "r1c1", sourcePath: "getTodos", component: "KanbanBoard", fieldMapping: {} }],
        },
      });

    const decisions = await runDirector(results, layout, "group my todos", tools, fakeModel);
    expect(decisions).toEqual([]);
  });

  it("rejects StatsList/MetricGrid/DetailCard assigned to array data and retries with a corrective message", async () => {
    generateObjectMock
      .mockResolvedValueOnce({
        object: {
          decisions: [{ slotId: "r1c1", sourcePath: "getTodos", component: "StatsList", fieldMapping: {} }],
        },
      })
      .mockResolvedValueOnce({
        object: {
          decisions: [
            { slotId: "r1c1", sourcePath: "getTodos", component: "DataTable", fieldMapping: { visibleFields: ["title"] } },
          ],
        },
      });

    const decisions = await runDirector(results, layout, "show my todo stats", tools, fakeModel);

    expect(generateObjectMock).toHaveBeenCalledTimes(2);
    const retryPrompt = generateObjectMock.mock.calls[1][0].prompt as string;
    expect(retryPrompt).toContain("renders a single object or number");
    expect(decisions).toEqual([
      { slotId: "r1c1", sourcePath: "getTodos", component: "DataTable", fieldMapping: { visibleFields: ["title"] } },
    ]);
  });

  it("drops the slot if the retry still assigns an array-incompatible component", async () => {
    generateObjectMock
      .mockResolvedValueOnce({
        object: {
          decisions: [{ slotId: "r1c1", sourcePath: "getTodos", component: "MetricGrid", fieldMapping: {} }],
        },
      })
      .mockResolvedValueOnce({
        object: {
          decisions: [{ slotId: "r1c1", sourcePath: "getTodos", component: "DetailCard", fieldMapping: {} }],
        },
      });

    const decisions = await runDirector(results, layout, "show my todo stats", tools, fakeModel);
    expect(decisions).toEqual([]);
  });

  it("returns an empty array when the model call fails", async () => {
    generateObjectMock.mockRejectedValueOnce(new Error("boom"));
    const decisions = await runDirector(results, layout, "show my todos", tools, fakeModel);
    expect(decisions).toEqual([]);
  });

  it("returns passing decisions and drops only the failing ones when the retry call itself fails", async () => {
    generateObjectMock
      .mockResolvedValueOnce({
        object: {
          decisions: [
            { slotId: "r1c1", sourcePath: "getTodos", component: "DataTable", fieldMapping: {} },
            { slotId: "r1c2", sourcePath: "getTodos", component: "KanbanBoard", fieldMapping: {} },
          ],
        },
      })
      .mockRejectedValueOnce(new Error("retry boom"));

    const decisions = await runDirector(results, layout, "show my todos", tools, fakeModel);
    expect(decisions).toEqual([{ slotId: "r1c1", sourcePath: "getTodos", component: "DataTable", fieldMapping: {} }]);
  });
});
