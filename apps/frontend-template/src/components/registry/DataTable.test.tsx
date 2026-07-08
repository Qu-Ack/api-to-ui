import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DataTable } from "./DataTable.js";

describe("DataTable", () => {
  it("renders columns and rows", () => {
    render(<DataTable title="Todos" columns={["Title", "Done"]} rows={[{ Title: "Buy milk", Done: "No" }]} />);

    expect(screen.getByText("Todos")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Title" })).toBeInTheDocument();
    expect(screen.getByText("Buy milk")).toBeInTheDocument();
  });

  it("shows the empty message when there are no rows", () => {
    render(<DataTable columns={["Title"]} rows={[]} emptyMessage="Nothing here" />);
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
  });

  it("renders a dash for missing cell values", () => {
    render(<DataTable columns={["Title", "Status"]} rows={[{ Title: "Buy milk" }]} />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});
