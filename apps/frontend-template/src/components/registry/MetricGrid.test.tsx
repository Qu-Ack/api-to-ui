import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MetricGrid } from "./MetricGrid.js";

describe("MetricGrid", () => {
  it("shows an empty message when there are no metrics", () => {
    render(<MetricGrid title="KPIs" metrics={[]} />);
    expect(screen.getByText("No metrics available")).toBeInTheDocument();
  });

  it("renders metric values and an up-trend arrow", () => {
    render(<MetricGrid metrics={[{ label: "Revenue", value: "$5k", trend: "up" }]} />);
    expect(screen.getByText("Revenue")).toBeInTheDocument();
    expect(screen.getByText("↑")).toBeInTheDocument();
  });
});
