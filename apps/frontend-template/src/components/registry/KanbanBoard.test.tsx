import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { KanbanBoard } from "./KanbanBoard.js";

describe("KanbanBoard", () => {
  it("shows an empty message when there are no columns", () => {
    render(<KanbanBoard title="Board" columns={[]} />);
    expect(screen.getByText("No columns to display")).toBeInTheDocument();
  });

  it("renders columns with their card counts and card content", () => {
    render(
      <KanbanBoard
        columns={[
          { name: "Open", cards: [{ title: "Buy milk", subtitle: "due today", tags: ["urgent"] }] },
          { name: "Done", cards: [] },
        ]}
      />
    );

    expect(screen.getByText("Open")).toBeInTheDocument();
    expect(screen.getByText("Buy milk")).toBeInTheDocument();
    expect(screen.getByText("due today")).toBeInTheDocument();
    expect(screen.getByText("urgent")).toBeInTheDocument();
    expect(screen.getByText("Empty")).toBeInTheDocument();
  });
});
