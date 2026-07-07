import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ChatInput } from "./ChatInput.js";

describe("ChatInput", () => {
  it("calls onSend with the trimmed input value and clears the field", async () => {
    const onSend = vi.fn();
    const user = userEvent.setup();
    render(<ChatInput onSend={onSend} disabled={false} />);

    const textbox = screen.getByRole("textbox");
    await user.type(textbox, "  list my todos  ");
    await user.click(screen.getByRole("button", { name: /send/i }));

    expect(onSend).toHaveBeenCalledWith("list my todos");
    expect(textbox).toHaveValue("");
  });

  it("does not call onSend for empty/whitespace-only input", async () => {
    const onSend = vi.fn();
    const user = userEvent.setup();
    render(<ChatInput onSend={onSend} disabled={false} />);

    await user.type(screen.getByRole("textbox"), "   ");
    await user.click(screen.getByRole("button", { name: /send/i }));

    expect(onSend).not.toHaveBeenCalled();
  });

  it("disables the input and button while disabled=true", () => {
    render(<ChatInput onSend={vi.fn()} disabled={true} />);

    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(screen.getByRole("button", { name: /send/i })).toBeDisabled();
  });

  it("sends on Enter without Shift, but not with Shift", async () => {
    const onSend = vi.fn();
    const user = userEvent.setup();
    render(<ChatInput onSend={onSend} disabled={false} />);

    const textbox = screen.getByRole("textbox");
    await user.type(textbox, "hello{Shift>}{Enter}{/Shift}");
    expect(onSend).not.toHaveBeenCalled();

    await user.type(textbox, "{Enter}");
    expect(onSend).toHaveBeenCalledWith(expect.stringContaining("hello"));
  });
});
