import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Timeline } from "./Timeline.js";

describe("Timeline", () => {
  it("shows an empty message when there are no events", () => {
    render(<Timeline title="History" events={[]} />);
    expect(screen.getByText("No events to display")).toBeInTheDocument();
  });

  it("renders event title, description, time, and tag", () => {
    render(
      <Timeline
        events={[{ time: "2024-01-01", title: "Launched", description: "Went live", tag: "success" }]}
      />
    );
    expect(screen.getByText("Launched")).toBeInTheDocument();
    expect(screen.getByText("Went live")).toBeInTheDocument();
    expect(screen.getByText("2024-01-01")).toBeInTheDocument();
    expect(screen.getByText("success")).toBeInTheDocument();
  });
});
