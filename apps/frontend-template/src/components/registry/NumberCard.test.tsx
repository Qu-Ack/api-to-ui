import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NumberCard } from "./NumberCard.js";

describe("NumberCard", () => {
  it("renders a formatted value, unit, and label", () => {
    render(<NumberCard label="Total todos" value={1234} unit="items" />);
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.getByText("items")).toBeInTheDocument();
    expect(screen.getByText("Total todos")).toBeInTheDocument();
  });
});
