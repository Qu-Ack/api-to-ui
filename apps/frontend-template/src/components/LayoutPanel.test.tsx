import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LayoutPanel } from "./LayoutPanel.js";
import { emptyActiveLayout } from "../layout/layouts.js";
import type { ActiveLayout } from "../layout/types.js";

describe("LayoutPanel", () => {
  it("shows a placeholder when every slot is empty", () => {
    render(<LayoutPanel activeLayout={emptyActiveLayout()} />);
    expect(screen.getByText(/UI will appear here/i)).toBeInTheDocument();
  });

  it("renders a filled slot's component", () => {
    const layout: ActiveLayout = {
      layoutId: "grid-2x2",
      slots: [
        {
          slotId: "r1c1",
          row: 1,
          col: 1,
          render: { component: "DataTable", slot: "r1c1", props: { columns: ["Title"], rows: [{ Title: "Buy milk" }] } },
        },
        { slotId: "r1c2", row: 1, col: 2, render: null },
        { slotId: "r2c1", row: 2, col: 1, render: null },
        { slotId: "r2c2", row: 2, col: 2, render: null },
      ],
    };

    render(<LayoutPanel activeLayout={layout} />);
    expect(screen.getByText("Buy milk")).toBeInTheDocument();
  });

  it("renders coordinates for empty slots alongside a filled one", () => {
    const layout: ActiveLayout = {
      layoutId: "grid-2x2",
      slots: [
        { slotId: "r1c1", row: 1, col: 1, render: { component: "NumberCard", slot: "r1c1", props: { label: "Total", value: 5 } } },
        { slotId: "r1c2", row: 1, col: 2, render: null },
        { slotId: "r2c1", row: 2, col: 1, render: null },
        { slotId: "r2c2", row: 2, col: 2, render: null },
      ],
    };

    render(<LayoutPanel activeLayout={layout} />);
    expect(screen.getByText("1,2")).toBeInTheDocument();
    expect(screen.getByText("2,1")).toBeInTheDocument();
  });

  it("renders an error state for a slot with a renderError", () => {
    const layout: ActiveLayout = {
      layoutId: "grid-2x2",
      slots: [
        { slotId: "r1c1", row: 1, col: 1, render: null, renderError: "DetailCard cannot render an array" },
        { slotId: "r1c2", row: 1, col: 2, render: null },
        { slotId: "r2c1", row: 2, col: 1, render: null },
        { slotId: "r2c2", row: 2, col: 2, render: null },
      ],
    };

    render(<LayoutPanel activeLayout={layout} />);
    expect(screen.getByText("DetailCard cannot render an array")).toBeInTheDocument();
  });

  it("does not show the updating banner by default", () => {
    render(<LayoutPanel activeLayout={emptyActiveLayout()} />);
    expect(screen.queryByTestId("layout-pending-banner")).not.toBeInTheDocument();
  });

  it("shows an updating banner over the empty placeholder when isLayoutPending is true", () => {
    render(<LayoutPanel activeLayout={emptyActiveLayout()} isLayoutPending />);
    expect(screen.getByTestId("layout-pending-banner")).toBeInTheDocument();
    expect(screen.getByText(/updating dashboard/i)).toBeInTheDocument();
  });

  it("shows an updating banner over a filled canvas when isLayoutPending is true", () => {
    const layout: ActiveLayout = {
      layoutId: "grid-2x2",
      slots: [
        { slotId: "r1c1", row: 1, col: 1, render: { component: "NumberCard", slot: "r1c1", props: { label: "Total", value: 5 } } },
        { slotId: "r1c2", row: 1, col: 2, render: null },
        { slotId: "r2c1", row: 2, col: 1, render: null },
        { slotId: "r2c2", row: 2, col: 2, render: null },
      ],
    };

    render(<LayoutPanel activeLayout={layout} isLayoutPending />);
    expect(screen.getByTestId("layout-pending-banner")).toBeInTheDocument();
    expect(screen.getByText("Total")).toBeInTheDocument();
  });
});
