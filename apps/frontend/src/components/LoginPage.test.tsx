import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LoginPage } from "./LoginPage.js";

describe("LoginPage", () => {
  it("calls onSignIn when the Google sign-in button is clicked", async () => {
    const onSignIn = vi.fn();
    render(<LoginPage onSignIn={onSignIn} />);

    await userEvent.click(screen.getByRole("button", { name: /continue with google/i }));

    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it("shows an error message when provided", () => {
    render(<LoginPage onSignIn={vi.fn()} error="Something went wrong" />);

    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
  });
});
