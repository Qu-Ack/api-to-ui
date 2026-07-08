import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChatMessage, type DisplayMessage } from "./ChatMessage.js";

function makeMessage(overrides: Partial<DisplayMessage> = {}): DisplayMessage {
  return { id: "m1", role: "assistant", content: "", status: "streaming", ...overrides };
}

describe("ChatMessage", () => {
  it("shows an animated typing indicator instead of static text while streaming with no content yet", () => {
    render(<ChatMessage message={makeMessage()} onSelectSuggestion={vi.fn()} />);

    expect(screen.getByTestId("typing-indicator")).toBeInTheDocument();
    expect(screen.queryByText("…")).not.toBeInTheDocument();
  });

  it("does not show the typing indicator once content starts streaming in", () => {
    render(<ChatMessage message={makeMessage({ content: "Here" })} onSelectSuggestion={vi.fn()} />);

    expect(screen.queryByTestId("typing-indicator")).not.toBeInTheDocument();
    expect(screen.getByText("Here")).toBeInTheDocument();
  });

  it("does not show the typing indicator for a done message with no content", () => {
    render(<ChatMessage message={makeMessage({ content: "", status: "done" })} onSelectSuggestion={vi.fn()} />);

    expect(screen.queryByTestId("typing-indicator")).not.toBeInTheDocument();
  });

  it("never shows the typing indicator for user messages", () => {
    render(
      <ChatMessage
        message={makeMessage({ role: "user", content: "", status: "streaming" })}
        onSelectSuggestion={vi.fn()}
      />
    );

    expect(screen.queryByTestId("typing-indicator")).not.toBeInTheDocument();
  });
});
