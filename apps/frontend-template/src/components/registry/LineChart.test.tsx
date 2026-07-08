import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LineChart } from "./LineChart.js";

describe("LineChart", () => {
  it("shows an empty-data message when there are no points", () => {
    render(<LineChart title="Trend" points={[]} />);
    expect(screen.getByText("No data to chart")).toBeInTheDocument();
  });

  it("renders a chart container when points are present", () => {
    const { container } = render(<LineChart points={[{ x: "2024-01-01", y: 10 }]} xLabel="Date" yLabel="Value" />);
    expect(container.querySelector(".recharts-responsive-container")).toBeInTheDocument();
  });
});
