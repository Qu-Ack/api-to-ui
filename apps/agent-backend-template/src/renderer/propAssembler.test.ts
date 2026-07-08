import { describe, expect, it } from "vitest";
import { assembleProps, AssemblyError, coerceToNumber, coerceToString, humanize } from "./propAssembler.js";
import type { ResolvedMatch } from "../catalog/types.js";

describe("humanize", () => {
  it("converts snake_case to Title Case", () => {
    expect(humanize("created_at")).toBe("Created At");
    expect(humanize("total_cents")).toBe("Total Cents");
    expect(humanize("new_this_week")).toBe("New This Week");
  });

  it("converts camelCase to Title Case", () => {
    expect(humanize("userId")).toBe("User Id");
  });
});

describe("coerceToString", () => {
  it("handles null/undefined", () => {
    expect(coerceToString(null)).toBe("");
    expect(coerceToString(undefined)).toBe("");
  });

  it("handles booleans", () => {
    expect(coerceToString(true)).toBe("Yes");
    expect(coerceToString(false)).toBe("No");
  });

  it("formats ISO date strings", () => {
    expect(coerceToString("2024-01-15")).toBe("Jan 15, 2024");
  });

  it("passes through non-date strings", () => {
    expect(coerceToString("hello")).toBe("hello");
  });

  it("joins arrays", () => {
    expect(coerceToString([1, "a", true])).toBe("1, a, Yes");
  });

  it("stringifies plain objects", () => {
    expect(coerceToString({ a: 1 })).toBe('{"a":1}');
  });
});

describe("coerceToNumber", () => {
  it("parses numeric strings", () => {
    expect(coerceToNumber("42")).toBe(42);
  });

  it("returns 0 for non-numeric values", () => {
    expect(coerceToNumber("abc")).toBe(0);
    expect(coerceToNumber(null)).toBe(0);
  });
});

describe("assembleProps", () => {
  it("assembles DataTable props from an object array", () => {
    const match: ResolvedMatch = {
      sourcePath: "getTodos",
      component: "DataTable",
      node: [
        { id: 1, title: "Buy milk", done: false },
        { id: 2, title: "Walk dog", done: true },
      ],
    };
    const props = assembleProps(match, { visibleFields: ["title", "done"] });
    expect(props.columns).toEqual(["Title", "Done"]);
    expect(props.rows).toEqual([
      { Title: "Buy milk", Done: "No" },
      { Title: "Walk dog", Done: "Yes" },
    ]);
  });

  it("defaults DataTable to all fields when visibleFields omitted", () => {
    const match: ResolvedMatch = { sourcePath: "getTodos", component: "DataTable", node: [{ id: 1, title: "x" }] };
    const props = assembleProps(match, {});
    expect(props.columns).toEqual(["Id", "Title"]);
  });

  it("returns an empty-data payload for DataTable given non-array", () => {
    const match: ResolvedMatch = { sourcePath: "getTodos", component: "DataTable", node: {} };
    const props = assembleProps(match, {});
    expect(props).toEqual({ columns: [], rows: [], emptyMessage: "No data" });
  });

  it("assembles DetailCard props from a single object", () => {
    const match: ResolvedMatch = { sourcePath: "getTodo", component: "DetailCard", node: { id: 1, title: "Buy milk" } };
    const props = assembleProps(match, {});
    expect(props.fields).toEqual([
      { label: "Id", value: "1" },
      { label: "Title", value: "Buy milk" },
    ]);
  });

  it("throws AssemblyError when DetailCard receives an array", () => {
    const match: ResolvedMatch = { sourcePath: "getTodos", component: "DetailCard", node: [{ id: 1 }] };
    expect(() => assembleProps(match, {})).toThrow(AssemblyError);
  });

  it("assembles StatsList props from a flat object", () => {
    const match: ResolvedMatch = { sourcePath: "getStats", component: "StatsList", node: { total: 5, active: 2 } };
    const props = assembleProps(match, {});
    expect(props.items).toEqual([
      { label: "Total", value: "5" },
      { label: "Active", value: "2" },
    ]);
  });

  it("throws AssemblyError when StatsList receives an array", () => {
    const match: ResolvedMatch = { sourcePath: "getTodos", component: "StatsList", node: [{ id: 1 }] };
    expect(() => assembleProps(match, {})).toThrow(AssemblyError);
  });

  it("assembles MetricGrid props from a flat object", () => {
    const match: ResolvedMatch = { sourcePath: "getStats", component: "MetricGrid", node: { total: 5 } };
    const props = assembleProps(match, {});
    expect(props.title).toBe("Get Stats");
    expect(props.metrics).toEqual([{ label: "Total", value: "5" }]);
  });

  it("assembles NumberCard props from a bare number", () => {
    const match: ResolvedMatch = { sourcePath: "getTotalCount", component: "NumberCard", node: 42 };
    const props = assembleProps(match, {});
    expect(props).toEqual({ label: "Get Total Count", value: 42 });
  });

  it("assembles NumberCard props from a single-entry object", () => {
    const match: ResolvedMatch = { sourcePath: "getStats", component: "NumberCard", node: { total: 42 } };
    const props = assembleProps(match, {});
    expect(props).toEqual({ label: "Total", value: 42 });
  });

  it("assembles BarChart props using labelField/valueField (pre-aggregated)", () => {
    const match: ResolvedMatch = {
      sourcePath: "getRevenue",
      component: "BarChart",
      node: [
        { category: "Electronics", revenue: 299 },
        { category: "Kitchen", revenue: 119 },
      ],
    };
    const props = assembleProps(match, { labelField: "category", valueField: "revenue" });
    expect(props.items).toEqual([
      { label: "Electronics", value: 299 },
      { label: "Kitchen", value: 119 },
    ]);
  });

  it("assembles BarChart props using groupByField (counting)", () => {
    const match: ResolvedMatch = {
      sourcePath: "getTodos",
      component: "BarChart",
      node: [{ status: "open" }, { status: "open" }, { status: "closed" }],
    };
    const props = assembleProps(match, { groupByField: "status" });
    expect(props.items).toEqual([
      { label: "Open", value: 2 },
      { label: "Closed", value: 1 },
    ]);
  });

  it("assembles PieChart props the same way as BarChart", () => {
    const match: ResolvedMatch = {
      sourcePath: "getRevenue",
      component: "PieChart",
      node: { Electronics: 299, Kitchen: 119 },
    };
    const props = assembleProps(match, {});
    expect(props.items).toEqual([
      { label: "Electronics", value: 299 },
      { label: "Kitchen", value: 119 },
    ]);
  });

  it("assembles LineChart props from xField/yField", () => {
    const match: ResolvedMatch = {
      sourcePath: "getSeries",
      component: "LineChart",
      node: [
        { date: "2024-01-01", value: 10 },
        { date: "2024-01-02", value: 20 },
      ],
    };
    const props = assembleProps(match, { xField: "date", yField: "value" });
    expect(props.points).toEqual([
      { x: "Jan 1, 2024", y: 10 },
      { x: "Jan 2, 2024", y: 20 },
    ]);
  });

  it("assembles AreaChart props identically to LineChart", () => {
    const match: ResolvedMatch = {
      sourcePath: "getSeries",
      component: "AreaChart",
      node: [{ date: "2024-01-01", value: 10 }],
    };
    const props = assembleProps(match, { xField: "date", yField: "value" });
    expect(props.points).toEqual([{ x: "Jan 1, 2024", y: 10 }]);
  });

  it("assembles ScatterPlot props from xField/yField/labelField", () => {
    const match: ResolvedMatch = {
      sourcePath: "getMeasurements",
      component: "ScatterPlot",
      node: [{ height: 170, weight: 65, name: "A" }],
    };
    const props = assembleProps(match, { xField: "height", yField: "weight", labelField: "name" });
    expect(props.points).toEqual([{ x: 170, y: 65, label: "A" }]);
  });

  it("assembles KanbanBoard props grouped by field", () => {
    const match: ResolvedMatch = {
      sourcePath: "getTodos",
      component: "KanbanBoard",
      node: [
        { id: 1, title: "Buy milk", status: "open" },
        { id: 2, title: "Walk dog", status: "done" },
      ],
    };
    const props = assembleProps(match, { groupByField: "status", cardTitleField: "title" });
    expect(props.columns).toEqual([
      { name: "Open", cards: [{ title: "Buy milk", subtitle: undefined, tags: undefined }] },
      { name: "Done", cards: [{ title: "Walk dog", subtitle: undefined, tags: undefined }] },
    ]);
  });

  it("assembles Timeline props from timeField/titleField", () => {
    const match: ResolvedMatch = {
      sourcePath: "getEvents",
      component: "Timeline",
      node: [{ ts: "2024-01-01", headline: "Launched" }],
    };
    const props = assembleProps(match, { timeField: "ts", titleField: "headline" });
    expect(props.events).toEqual([{ time: "Jan 1, 2024", title: "Launched", description: undefined, tag: undefined }]);
  });

  it("assembles EmptyState message", () => {
    const match: ResolvedMatch = { sourcePath: "getTodos", component: "EmptyState", node: [] };
    const props = assembleProps(match, { derivedTitle: "todos" });
    expect(props.message).toBe("No todos found");
  });

  it("assembles JsonViewer props verbatim", () => {
    const match: ResolvedMatch = { sourcePath: "getTodos", component: "JsonViewer", node: { a: 1 } };
    const props = assembleProps(match, {});
    expect(props.data).toEqual({ a: 1 });
  });
});
