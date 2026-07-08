import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PieChart } from "./PieChart.js";

describe("PieChart", () => {
  it("shows an empty-data message when there are no items", () => {
    render(<PieChart title="Distribution" items={[]} />);
    expect(screen.getByText("No data to chart")).toBeInTheDocument();
  });

  it("renders a chart container when items are present", () => {
    const { container } = render(<PieChart items={[{ label: "A", value: 1 }]} />);
    expect(container.querySelector(".recharts-responsive-container")).toBeInTheDocument();
  });
});
