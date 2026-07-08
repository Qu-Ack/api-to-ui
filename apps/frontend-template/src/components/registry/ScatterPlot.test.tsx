import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ScatterPlot } from "./ScatterPlot.js";

describe("ScatterPlot", () => {
  it("shows an empty-data message when there are no points", () => {
    render(<ScatterPlot title="Correlation" points={[]} />);
    expect(screen.getByText("No data to plot")).toBeInTheDocument();
  });

  it("renders a chart container when points are present", () => {
    const { container } = render(<ScatterPlot points={[{ x: 1, y: 2, label: "A" }]} xLabel="X" yLabel="Y" />);
    expect(container.querySelector(".recharts-responsive-container")).toBeInTheDocument();
  });
});
