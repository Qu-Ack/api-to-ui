import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { JsonViewer } from "./JsonViewer.js";

describe("JsonViewer", () => {
  it("renders primitive values directly", () => {
    render(<JsonViewer title="Payload" data={{ id: 1, active: true, name: "todo" }} />);
    expect(screen.getByText("Payload")).toBeInTheDocument();
    expect(screen.getByText('"todo"')).toBeInTheDocument();
    expect(screen.getByText("true")).toBeInTheDocument();
  });

  it("collapses nested objects/arrays beyond depth 1 by default and expands on click", async () => {
    const user = userEvent.setup();
    render(<JsonViewer data={{ outer: { inner: { deep: "value" } } }} />);

    expect(screen.getByText("1 keys")).toBeInTheDocument();
    expect(screen.queryByText('"value"')).not.toBeInTheDocument();

    await user.click(screen.getByText("1 keys"));
    expect(screen.getByText('"value"')).toBeInTheDocument();
  });

  it("renders empty arrays and objects", () => {
    render(<JsonViewer data={{ list: [], obj: {} }} />);
    expect(screen.getByText("[]")).toBeInTheDocument();
    expect(screen.getByText("{}")).toBeInTheDocument();
  });
});
