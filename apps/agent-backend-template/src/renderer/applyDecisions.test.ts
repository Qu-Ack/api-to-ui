import { describe, expect, it } from "vitest";
import { applyDecisions, getOperationFromPath } from "./applyDecisions.js";
import { emptyActiveLayout } from "../catalog/layouts.js";
import type { ActiveLayout, SlotRenderDecision } from "../catalog/types.js";

describe("getOperationFromPath", () => {
  it("returns the whole path when there is no dot", () => {
    expect(getOperationFromPath("getTodos")).toBe("getTodos");
  });

  it("returns the first segment when there is a sub-path", () => {
    expect(getOperationFromPath("getAnalytics.revenueByCategory")).toBe("getAnalytics");
  });
});

describe("applyDecisions", () => {
  it("returns the layout unchanged when there are no decisions", () => {
    const layout = emptyActiveLayout();
    expect(applyDecisions([], new Map(), layout)).toBe(layout);
  });

  it("fills a slot from a top-level operation result", () => {
    const layout = emptyActiveLayout();
    const dataByOp = new Map<string, unknown>([["getTodos", [{ id: 1, title: "Buy milk" }]]]);
    const decisions: SlotRenderDecision[] = [
      { slotId: "r1c1", sourcePath: "getTodos", component: "DataTable", fieldMapping: {} },
    ];

    const next = applyDecisions(decisions, dataByOp, layout);
    const slot = next.slots.find((s) => s.slotId === "r1c1")!;
    expect(slot.render?.component).toBe("DataTable");
    expect(slot.render?.props.rows).toEqual([{ Id: "1", Title: "Buy milk" }]);
    expect(slot.renderError).toBeUndefined();
  });

  it("resolves a nested sub-path", () => {
    const layout = emptyActiveLayout();
    const dataByOp = new Map<string, unknown>([
      ["getAnalytics", { revenueByCategory: { Electronics: 299, Kitchen: 119 } }],
    ]);
    const decisions: SlotRenderDecision[] = [
      { slotId: "r1c1", sourcePath: "getAnalytics.revenueByCategory", component: "BarChart", fieldMapping: {} },
    ];

    const next = applyDecisions(decisions, dataByOp, layout);
    const slot = next.slots.find((s) => s.slotId === "r1c1")!;
    expect(slot.render?.props.items).toEqual([
      { label: "Electronics", value: 299 },
      { label: "Kitchen", value: 119 },
    ]);
  });

  it("clears a slot when sourcePath is empty", () => {
    const layout: ActiveLayout = {
      layoutId: "grid-2x2",
      slots: [
        {
          slotId: "r1c1",
          row: 1,
          col: 1,
          render: { component: "DataTable", slot: "r1c1", props: {} },
        },
      ],
    };
    const decisions: SlotRenderDecision[] = [{ slotId: "r1c1", sourcePath: "empty", component: "DataTable", fieldMapping: {} }];

    const next = applyDecisions(decisions, new Map(), layout);
    expect(next.slots[0].render).toBeNull();
  });

  it("leaves slots without a decision unchanged", () => {
    const layout: ActiveLayout = {
      layoutId: "grid-2x2",
      slots: [
        { slotId: "r1c1", row: 1, col: 1, render: { component: "DataTable", slot: "r1c1", props: { rows: [] } } },
        { slotId: "r1c2", row: 1, col: 2, render: null },
      ],
    };
    const next = applyDecisions([], new Map(), layout);
    expect(next).toBe(layout);
  });

  it("sets renderError and clears render when the sourcePath has no data", () => {
    const layout = emptyActiveLayout();
    const decisions: SlotRenderDecision[] = [
      { slotId: "r1c1", sourcePath: "getMissing", component: "DataTable", fieldMapping: {} },
    ];

    const next = applyDecisions(decisions, new Map(), layout);
    const slot = next.slots.find((s) => s.slotId === "r1c1")!;
    expect(slot.render).toBeNull();
    expect(slot.renderError).toContain("getMissing");
  });

  it("sets renderError when prop assembly throws", () => {
    const layout = emptyActiveLayout();
    const dataByOp = new Map<string, unknown>([["getTodos", [{ id: 1 }, { id: 2 }]]]);
    const decisions: SlotRenderDecision[] = [
      { slotId: "r1c1", sourcePath: "getTodos", component: "DetailCard", fieldMapping: {} },
    ];

    const next = applyDecisions(decisions, dataByOp, layout);
    const slot = next.slots.find((s) => s.slotId === "r1c1")!;
    expect(slot.render).toBeNull();
    expect(slot.renderError).toMatch(/DetailCard/);
  });
});
