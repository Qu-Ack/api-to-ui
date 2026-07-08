import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DetailCard } from "./DetailCard.js";

describe("DetailCard", () => {
  it("renders each field's label and value", () => {
    render(<DetailCard title="Todo" fields={[{ label: "Title", value: "Buy milk" }, { label: "Status", value: "Open" }]} />);
    expect(screen.getByText("Todo")).toBeInTheDocument();
    expect(screen.getByText("Title")).toBeInTheDocument();
    expect(screen.getByText("Buy milk")).toBeInTheDocument();
  });

  it("renders a dash for an empty value", () => {
    render(<DetailCard fields={[{ label: "Notes", value: "" }]} />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});
