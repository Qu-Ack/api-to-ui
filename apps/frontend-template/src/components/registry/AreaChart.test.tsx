import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AreaChart } from "./AreaChart.js";

describe("AreaChart", () => {
  it("shows an empty-data message when there are no points", () => {
    render(<AreaChart title="Cumulative" points={[]} />);
    expect(screen.getByText("No data to chart")).toBeInTheDocument();
  });

  it("renders a chart container when points are present", () => {
    const { container } = render(<AreaChart points={[{ x: "2024-01-01", y: 10 }]} />);
    expect(container.querySelector(".recharts-responsive-container")).toBeInTheDocument();
  });
});
