import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BarChart } from "./BarChart.js";

describe("BarChart", () => {
  it("shows an empty-data message when there are no items", () => {
    render(<BarChart title="Revenue" items={[]} />);
    expect(screen.getByText("Revenue")).toBeInTheDocument();
    expect(screen.getByText("No data to chart")).toBeInTheDocument();
  });

  it("renders a chart container when items are present", () => {
    const { container } = render(
      <BarChart title="Revenue" items={[{ label: "Electronics", value: 299 }, { label: "Kitchen", value: 119 }]} />
    );
    expect(screen.getByText("Revenue")).toBeInTheDocument();
    expect(container.querySelector(".recharts-responsive-container")).toBeInTheDocument();
  });
});
