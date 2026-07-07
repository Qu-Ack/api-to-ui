import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ThinkingTrace } from "./ThinkingTrace.js";
import type { ThinkingStep } from "../agent/chatReducer.js";

const steps: ThinkingStep[] = [
  { toolCallId: "c1", toolName: "listTodos", input: { limit: 5 }, output: [{ id: 1 }], status: "done" },
  { toolCallId: "c2", toolName: "createTodo", input: { title: "Buy milk" }, status: "calling" },
];

describe("ThinkingTrace", () => {
  it("renders nothing when there are no steps", () => {
    const { container } = render(<ThinkingTrace steps={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows a summary of tool calls, collapsed by default", () => {
    render(<ThinkingTrace steps={steps} />);

    expect(screen.getByText(/listTodos/)).toBeInTheDocument();
    expect(screen.getByText(/createTodo/)).toBeInTheDocument();
    expect(screen.queryByText(/"limit": 5/)).not.toBeInTheDocument();
  });

  it("reveals tool call input/output details when expanded", async () => {
    const user = userEvent.setup();
    render(<ThinkingTrace steps={steps} />);

    await user.click(screen.getByRole("button", { name: /thought/i }));

    expect(screen.getByText(/"limit": 5/)).toBeInTheDocument();
  });

  it("indicates in-progress tool calls distinctly from completed ones", () => {
    render(<ThinkingTrace steps={steps} />);

    expect(screen.getByText(/listTodos/).closest("li")).toHaveTextContent(/done/i);
    expect(screen.getByText(/createTodo/).closest("li")).toHaveTextContent(/calling|running/i);
  });
});
