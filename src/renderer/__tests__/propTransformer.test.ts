import { describe, it, expect } from "vitest";
import { humanize, coerceToString, assembleProps } from "../propAssembler.js";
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

// ── mapFields tests removed — field mapping is now done by the Director ──────

