import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./EmptyState.js";

describe("EmptyState", () => {
  it("renders the message and an optional hint", () => {
    render(<EmptyState message="No todos found" hint="Try adding one" />);
    expect(screen.getByText("No todos found")).toBeInTheDocument();
    expect(screen.getByText("Try adding one")).toBeInTheDocument();
  });

  it("omits the hint when not provided", () => {
    render(<EmptyState message="No todos found" />);
    expect(screen.queryByText("Try adding one")).not.toBeInTheDocument();
  });
});
