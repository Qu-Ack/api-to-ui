import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT_ID, emptyActiveLayout, parseActiveLayout } from "./layouts.js";

describe("emptyActiveLayout", () => {
  it("returns the default layout with every slot cleared", () => {
    const layout = emptyActiveLayout();
    expect(layout.layoutId).toBe(DEFAULT_LAYOUT_ID);
    expect(layout.slots).toHaveLength(4);
    expect(layout.slots.every((s) => s.render === null)).toBe(true);
  });
});

describe("parseActiveLayout", () => {
  it("returns an empty canvas for undefined", () => {
    expect(parseActiveLayout(undefined)).toEqual(emptyActiveLayout());
  });

  it("returns an empty canvas for null", () => {
    expect(parseActiveLayout(null)).toEqual(emptyActiveLayout());
  });

  it("returns an empty canvas for a non-object", () => {
    expect(parseActiveLayout("not an object")).toEqual(emptyActiveLayout());
  });

  it("returns an empty canvas when layoutId is unknown", () => {
    expect(parseActiveLayout({ layoutId: "grid-9x9", slots: [] })).toEqual(emptyActiveLayout());
  });

  it("returns an empty canvas when slots is missing", () => {
    expect(parseActiveLayout({ layoutId: "grid-2x2" })).toEqual(emptyActiveLayout());
  });

  it("round-trips a valid ActiveLayout with populated slots", () => {
    const layout = {
      layoutId: "grid-2x2",
      slots: [
        { slotId: "r1c1", row: 1, col: 1, render: { component: "DataTable", slot: "r1c1", props: { rows: [] } } },
        { slotId: "r1c2", row: 1, col: 2, render: null },
        { slotId: "r2c1", row: 2, col: 1, render: null },
        { slotId: "r2c2", row: 2, col: 2, render: null },
      ],
    };

    const parsed = parseActiveLayout(layout);
    expect(parsed.layoutId).toBe("grid-2x2");
    expect(parsed.slots.find((s) => s.slotId === "r1c1")?.render).toEqual({
      component: "DataTable",
      slot: "r1c1",
      props: { rows: [] },
    });
    expect(parsed.slots.find((s) => s.slotId === "r1c2")?.render).toBeNull();
  });

  it("clears a slot whose render value is malformed", () => {
    const layout = {
      layoutId: "grid-2x2",
      slots: [{ slotId: "r1c1", row: 1, col: 1, render: "not an object" }],
    };
    const parsed = parseActiveLayout(layout);
    expect(parsed.slots.find((s) => s.slotId === "r1c1")?.render).toBeNull();
  });

  it("fills in slots absent from the input as cleared", () => {
    const layout = { layoutId: "grid-2x2", slots: [{ slotId: "r1c1", row: 1, col: 1, render: null }] };
    const parsed = parseActiveLayout(layout);
    expect(parsed.slots).toHaveLength(4);
    expect(parsed.slots.every((s) => s.render === null)).toBe(true);
  });
});
