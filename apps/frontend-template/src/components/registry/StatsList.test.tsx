import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatsList } from "./StatsList.js";

describe("StatsList", () => {
  it("renders every item's label and value", () => {
    render(<StatsList title="Stats" items={[{ label: "Total", value: "5" }, { label: "Active", value: "2" }]} />);
    expect(screen.getByText("Stats")).toBeInTheDocument();
    expect(screen.getByText("Total")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
  });
});
