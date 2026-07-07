import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SuggestionChips } from "./SuggestionChips.js";

describe("SuggestionChips", () => {
  it("renders nothing when there are no suggestions", () => {
    const { container } = render(<SuggestionChips suggestions={[]} onSelect={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders a chip per suggestion with its label", () => {
    render(
      <SuggestionChips
        suggestions={[
          { toolName: "createTodo", label: "Create todo" },
          { toolName: "deleteTodo", label: "Delete todo" },
        ]}
        onSelect={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: "Create todo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete todo" })).toBeInTheDocument();
  });

  it("calls onSelect with the suggestion when a chip is clicked", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    const suggestion = { toolName: "createTodo", label: "Create todo" };
    render(<SuggestionChips suggestions={[suggestion]} onSelect={onSelect} />);

    await user.click(screen.getByRole("button", { name: "Create todo" }));

    expect(onSelect).toHaveBeenCalledWith(suggestion);
  });
});
