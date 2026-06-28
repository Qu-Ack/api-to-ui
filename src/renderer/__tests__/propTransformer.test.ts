import { describe, it, expect, vi } from "vitest";
import { humanize, coerceToString, assembleProps } from "../propAssembler.js";
import { mapFields } from "../fieldMapper.js";
import type { FieldMapping, ResolvedMatch } from "../../types.js";

// ── humanize() ────────────────────────────────────────────────────────────────

describe("humanize", () => {
  it("converts snake_case", () => {
    expect(humanize("created_at")).toBe("Created At");
    expect(humanize("new_this_week")).toBe("New This Week");
    expect(humanize("total_cents")).toBe("Total Cents");
  });

  it("converts camelCase", () => {
    expect(humanize("userId")).toBe("User Id");
    expect(humanize("byStatus")).toBe("By Status");
  });

  it("handles single word", () => {
    expect(humanize("total")).toBe("Total");
    expect(humanize("completed")).toBe("Completed");
  });

  it("handles mixed underscore and camelCase", () => {
    expect(humanize("by_status")).toBe("By Status");
  });
});

// ── coerceToString() ──────────────────────────────────────────────────────────

describe("coerceToString", () => {
  it("converts booleans", () => {
    expect(coerceToString(true)).toBe("Yes");
    expect(coerceToString(false)).toBe("No");
  });

  it("converts numbers", () => {
    expect(coerceToString(143)).toBe("143");
    expect(coerceToString(0)).toBe("0");
  });

  it("formats ISO date strings", () => {
    const result = coerceToString("2024-01-15");
    // Format depends on locale but should be readable and not raw ISO
    expect(result).not.toBe("2024-01-15");
    expect(result).toMatch(/Jan|January/i);
  });

  it("passes through plain strings unchanged", () => {
    expect(coerceToString("Buy groceries")).toBe("Buy groceries");
  });

  it("handles null/undefined", () => {
    expect(coerceToString(null)).toBe("");
    expect(coerceToString(undefined)).toBe("");
  });

  it("joins arrays as comma-separated strings", () => {
    expect(coerceToString(["a", "b", "c"])).toBe("a, b, c");
  });

  it("stringifies plain objects as JSON", () => {
    expect(coerceToString({ x: 1 })).toBe('{"x":1}');
  });
});

// ── assembleProps — StatsList ─────────────────────────────────────────────────

describe("assembleProps: StatsList", () => {
  it("converts flat object to label-value items", () => {
    const match: ResolvedMatch = {
      sourcePath: "metrics.orders.by_status",
      component: "StatsList",
      node: { pending: 43, active: 67, cancelled: 33 },
    };
    const mapping: FieldMapping = {};
    const props = assembleProps(match, mapping);

    expect(props.items).toEqual([
      { label: "Pending", value: "43" },
      { label: "Active", value: "67" },
      { label: "Cancelled", value: "33" },
    ]);
  });

  it("converts standalone number using path segment as label", () => {
    const match: ResolvedMatch = {
      sourcePath: "metrics.orders.total",
      component: "StatsList",
      node: 143,
    };
    const mapping: FieldMapping = {};
    const props = assembleProps(match, mapping);

    expect(props.items).toEqual([{ label: "Total", value: "143" }]);
  });

  it("handles root-level number with fallback label", () => {
    const match: ResolvedMatch = {
      sourcePath: "",
      component: "StatsList",
      node: 99,
    };
    const props = assembleProps(match, {});
    expect((props.items as { label: string; value: string }[])[0].value).toBe("99");
  });
});

// ── assembleProps — BarChart ──────────────────────────────────────────────────

describe("assembleProps: BarChart", () => {
  it("produces numeric values from a flat numeric object", () => {
    const match: ResolvedMatch = {
      sourcePath: "metrics.orders.by_status",
      component: "BarChart",
      node: { pending: 43, active: 67, cancelled: 33 },
    };
    const props = assembleProps(match, {});

    const items = props.items as { label: string; value: number }[];
    expect(items[0]).toEqual({ label: "Pending", value: 43 });
    expect(items[1]).toEqual({ label: "Active", value: 67 });
    expect(typeof items[0].value).toBe("number");
  });

  it("derives counts from an array when groupByField is set", () => {
    const todos = [
      { id: 1, title: "A", completed: false },
      { id: 2, title: "B", completed: true },
      { id: 3, title: "C", completed: false },
    ];
    const match: ResolvedMatch = {
      sourcePath: "todos",
      component: "BarChart",
      node: todos,
    };
    const props = assembleProps(match, { groupByField: "completed" });
    const items = props.items as { label: string; value: number }[];
    expect(items.find((i) => i.label === "No")?.value).toBe(2);
    expect(items.find((i) => i.label === "Yes")?.value).toBe(1);
  });
});

// ── assembleProps — PieChart ──────────────────────────────────────────────────

describe("assembleProps: PieChart", () => {
  it("produces numeric values from a flat numeric object", () => {
    const match: ResolvedMatch = {
      sourcePath: "metrics.orders.by_status",
      component: "PieChart",
      node: { pending: 43, active: 67, cancelled: 33 },
    };
    const props = assembleProps(match, {});

    const items = props.items as { label: string; value: number }[];
    expect(items[0]).toEqual({ label: "Pending", value: 43 });
    expect(typeof items[0].value).toBe("number");
  });
});

// ── assembleProps — NumberCard ────────────────────────────────────────────────

describe("assembleProps: NumberCard", () => {
  it("extracts label and value from a standalone number", () => {
    const match: ResolvedMatch = {
      sourcePath: "metrics.orders.total",
      component: "NumberCard",
      node: 143,
    };
    const props = assembleProps(match, {});
    expect(props.label).toBe("Total");
    expect(props.value).toBe(143);
  });

  it("extracts label and value from a single-key numeric object", () => {
    const match: ResolvedMatch = {
      sourcePath: "stats",
      component: "NumberCard",
      node: { total: 42 },
    };
    const props = assembleProps(match, {});
    expect(props.label).toBe("Total");
    expect(props.value).toBe(42);
  });
});

// ── assembleProps — DataTable ─────────────────────────────────────────────────

describe("assembleProps: DataTable", () => {
  const todos = [
    { id: 1, title: "Buy groceries", completed: false, userId: 1 },
    { id: 2, title: "Walk the dog", completed: true, userId: 1 },
  ];

  it("coerces boolean values to Yes/No", () => {
    const match: ResolvedMatch = {
      sourcePath: "",
      component: "DataTable",
      node: todos,
    };
    const mapping: FieldMapping = { visibleFields: ["title", "completed"] };
    const props = assembleProps(match, mapping);

    const rows = props.rows as Record<string, string>[];
    expect(rows[0]["Completed"]).toBe("No");
    expect(rows[1]["Completed"]).toBe("Yes");
  });

  it("humanizes column headers", () => {
    const match: ResolvedMatch = {
      sourcePath: "",
      component: "DataTable",
      node: todos,
    };
    const mapping: FieldMapping = { visibleFields: ["userId", "title"] };
    const props = assembleProps(match, mapping);

    expect(props.columns).toEqual(["User Id", "Title"]);
  });

  it("respects columnLabels overrides", () => {
    const match: ResolvedMatch = {
      sourcePath: "",
      component: "DataTable",
      node: todos,
    };
    const mapping: FieldMapping = {
      visibleFields: ["title", "completed"],
      columnLabels: { completed: "Done?" },
    };
    const props = assembleProps(match, mapping);
    expect(props.columns).toEqual(["Title", "Done?"]);
  });

  it("uses all fields when visibleFields not set", () => {
    const match: ResolvedMatch = {
      sourcePath: "",
      component: "DataTable",
      node: todos,
    };
    const props = assembleProps(match, {});
    expect(props.columns).toHaveLength(4); // id, title, completed, userId
  });
});

// ── assembleProps — DetailCard ────────────────────────────────────────────────

describe("assembleProps: DetailCard", () => {
  it("converts plain object fields to label-value pairs", () => {
    const match: ResolvedMatch = {
      sourcePath: "users.1",
      component: "DetailCard",
      node: { id: 1, name: "John", joined_at: "2024-01-15" },
    };
    const mapping: FieldMapping = { visibleFields: ["id", "name", "joined_at"] };
    const props = assembleProps(match, mapping);

    const fields = props.fields as { label: string; value: string }[];
    expect(fields[0]).toEqual({ label: "Id", value: "1" });
    expect(fields[1]).toEqual({ label: "Name", value: "John" });
    expect(fields[2].label).toBe("Joined At");
    // ISO date should be humanized
    expect(fields[2].value).toMatch(/Jan|January/i);
  });
});

// ── assembleProps — KanbanBoard ───────────────────────────────────────────────

describe("assembleProps: KanbanBoard", () => {
  const todos = [
    { id: 1, title: "Buy groceries", completed: false },
    { id: 2, title: "Walk the dog", completed: true },
    { id: 3, title: "Read a book", completed: true },
  ];

  it("groups items into columns by the groupByField", () => {
    const match: ResolvedMatch = {
      sourcePath: "",
      component: "KanbanBoard",
      node: todos,
    };
    const mapping: FieldMapping = {
      groupByField: "completed",
      cardTitleField: "title",
    };
    const props = assembleProps(match, mapping);

    const columns = props.columns as { name: string; cards: { title: string }[] }[];
    expect(columns).toHaveLength(2);

    const noCol = columns.find((c) => c.name === "No");
    const yesCol = columns.find((c) => c.name === "Yes");
    expect(noCol?.cards).toHaveLength(1);
    expect(yesCol?.cards).toHaveLength(2);
    expect(noCol?.cards[0].title).toBe("Buy groceries");
  });

  it("coerces boolean group-by values to Yes/No column names", () => {
    const match: ResolvedMatch = {
      sourcePath: "",
      component: "KanbanBoard",
      node: todos,
    };
    const mapping: FieldMapping = { groupByField: "completed", cardTitleField: "title" };
    const props = assembleProps(match, mapping);
    const columns = props.columns as { name: string }[];
    const names = columns.map((c) => c.name);
    expect(names).toContain("No");
    expect(names).toContain("Yes");
  });
});

// ── assembleProps — EmptyState ────────────────────────────────────────────────

describe("assembleProps: EmptyState", () => {
  it("derives message from sourcePath segment", () => {
    const match: ResolvedMatch = {
      sourcePath: "users.recent",
      component: "EmptyState",
      node: [],
    };
    const mapping: FieldMapping = { derivedTitle: "recent" };
    const props = assembleProps(match, mapping);

    expect(typeof props.message).toBe("string");
    expect((props.message as string).toLowerCase()).toContain("recent");
  });
});

// ── mapFields — LLM data isolation ───────────────────────────────────────────

function makeMockOpenAI(response: Record<string, unknown>) {
  return {
    chat: {
      completions: {
        create: vi.fn().mockResolvedValue({
          choices: [
            {
              message: {
                tool_calls: [
                  {
                    function: {
                      name: "mapDataTableFields",
                      arguments: JSON.stringify(response),
                    },
                  },
                ],
              },
            },
          ],
        }),
      },
    },
  };
}

describe("mapFields — data isolation (LLM never sees values)", () => {
  it("DataTable: prompt contains field names but not actual cell values", async () => {
    const todos = [
      { id: 1, title: "Buy groceries", completed: false },
      { id: 2, title: "Walk the dog", completed: true },
    ];
    const mock = makeMockOpenAI({ visibleFields: ["title", "completed"] });

    const match: ResolvedMatch = {
      sourcePath: "",
      component: "DataTable",
      node: todos,
    };

    await mapFields(match, "show todos", mock as never);

    const callArg = mock.chat.completions.create.mock.calls[0][0] as {
      messages: { content: string }[];
    };
    const prompt = callArg.messages[0].content;

    // Field names should appear (for context)
    expect(prompt).toContain("title");
    expect(prompt).toContain("completed");

    // Actual data values must NOT appear
    expect(prompt).not.toContain("Buy groceries");
    expect(prompt).not.toContain("Walk the dog");
    expect(prompt).not.toContain("true");
    expect(prompt).not.toContain("false");
  });

  it("KanbanBoard: prompt contains schema but not card titles or status values", async () => {
    const todos = [
      { id: 1, title: "Task A", completed: false, userId: 5 },
      { id: 2, title: "Task B", completed: true, userId: 5 },
    ];

    const mock = {
      chat: {
        completions: {
          create: vi.fn().mockResolvedValue({
            choices: [
              {
                message: {
                  tool_calls: [
                    {
                      function: {
                        name: "mapKanbanFields",
                        arguments: JSON.stringify({
                          groupByField: "completed",
                          cardTitleField: "title",
                        }),
                      },
                    },
                  ],
                },
              },
            ],
          }),
        },
      },
    };

    const match: ResolvedMatch = {
      sourcePath: "",
      component: "KanbanBoard",
      node: todos,
    };

    await mapFields(match, "show my todos as kanban", mock as never);

    const callArg = mock.chat.completions.create.mock.calls[0][0] as {
      messages: { content: string }[];
    };
    const prompt = callArg.messages[0].content;

    expect(prompt).toContain("id");
    expect(prompt).toContain("title");
    expect(prompt).toContain("completed");

    expect(prompt).not.toContain("Task A");
    expect(prompt).not.toContain("Task B");
    expect(prompt).not.toContain("true");
    expect(prompt).not.toContain("false");
    expect(prompt).not.toContain("5"); // userId value
  });
});

// ── mapFields — guard: invalid LLM field name ─────────────────────────────────

describe("mapFields — invalid field name guard", () => {
  it("DataTable: rejects hallucinated field names, keeps only valid ones", async () => {
    const mock = makeMockOpenAI({
      visibleFields: ["title", "nonExistentField", "completed"],
    });

    const match: ResolvedMatch = {
      sourcePath: "",
      component: "DataTable",
      node: [{ id: 1, title: "Test", completed: false }],
    };

    const mapping = await mapFields(match, "show todos", mock as never);
    // "nonExistentField" must be stripped
    expect(mapping.visibleFields).not.toContain("nonExistentField");
    expect(mapping.visibleFields).toContain("title");
    expect(mapping.visibleFields).toContain("completed");
  });

  it("DataTable: falls back to all fields when LLM returns empty list", async () => {
    const mock = makeMockOpenAI({ visibleFields: [] });

    const match: ResolvedMatch = {
      sourcePath: "",
      component: "DataTable",
      node: [{ id: 1, title: "Test" }],
    };

    const mapping = await mapFields(match, "show todos", mock as never);
    expect(mapping.visibleFields).toEqual(["id", "title"]);
  });
});

// ── mapFields — deterministic paths (no LLM) ─────────────────────────────────

describe("mapFields — deterministic (no LLM)", () => {
  const noopOpenAI = {
    chat: { completions: { create: vi.fn() } },
  };

  it("StatsList never calls the LLM", async () => {
    const match: ResolvedMatch = {
      sourcePath: "metrics.total",
      component: "StatsList",
      node: 143,
    };
    await mapFields(match, "show stats", noopOpenAI as never);
    expect(noopOpenAI.chat.completions.create).not.toHaveBeenCalled();
  });

  it("DetailCard never calls the LLM and sets visibleFields from node keys", async () => {
    const match: ResolvedMatch = {
      sourcePath: "user",
      component: "DetailCard",
      node: { id: 1, name: "John", email: "john@example.com" },
    };
    const mapping = await mapFields(match, "show user", noopOpenAI as never);
    expect(noopOpenAI.chat.completions.create).not.toHaveBeenCalled();
    expect(mapping.visibleFields).toEqual(["id", "name", "email"]);
  });

  it("EmptyState never calls the LLM", async () => {
    const match: ResolvedMatch = {
      sourcePath: "users.recent",
      component: "EmptyState",
      node: [],
    };
    await mapFields(match, "show recent users", noopOpenAI as never);
    expect(noopOpenAI.chat.completions.create).not.toHaveBeenCalled();
  });

  it("JsonViewer never calls the LLM", async () => {
    const match: ResolvedMatch = {
      sourcePath: "raw",
      component: "JsonViewer",
      node: { anything: "goes" },
    };
    await mapFields(match, "show raw", noopOpenAI as never);
    expect(noopOpenAI.chat.completions.create).not.toHaveBeenCalled();
  });
});
