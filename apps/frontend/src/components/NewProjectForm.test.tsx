import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NewProjectForm } from "./NewProjectForm.js";

describe("NewProjectForm", () => {
  it("submits a URL spec source with the entered name, spec URL, and model", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<NewProjectForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText(/project name/i), "My Todo API");
    await userEvent.type(screen.getByLabelText(/openapi spec url/i), "https://example.com/openapi.yaml");
    await userEvent.click(screen.getByRole("button", { name: /create project/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: "My Todo API",
      specSource: { type: "url", url: "https://example.com/openapi.yaml" },
      model: { provider: "openai", modelId: "gpt-4o" },
    });
  });

  it("disables the submit button while name or spec URL are empty", () => {
    render(<NewProjectForm onSubmit={vi.fn()} />);

    expect(screen.getByRole("button", { name: /create project/i })).toBeDisabled();
  });

  it("shows an error message when submission fails", async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error("spec fetch failed"));
    render(<NewProjectForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText(/project name/i), "My Todo API");
    await userEvent.type(screen.getByLabelText(/openapi spec url/i), "https://example.com/openapi.yaml");
    await userEvent.click(screen.getByRole("button", { name: /create project/i }));

    expect(await screen.findByText("spec fetch failed")).toBeInTheDocument();
  });
});
