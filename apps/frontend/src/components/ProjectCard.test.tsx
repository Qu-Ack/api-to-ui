import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Project } from "../hooks/useProjects.js";
import { ProjectCard } from "./ProjectCard.js";

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "proj-1",
    name: "My Todo API",
    status: "ready",
    model: "gpt-4o",
    created_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("ProjectCard", () => {
  it("shows the project name, model, and a ready status badge", () => {
    render(<ProjectCard project={makeProject()} onGenerateAgentBackend={vi.fn()} onGenerateFrontend={vi.fn()} />);

    expect(screen.getByText("My Todo API")).toBeInTheDocument();
    expect(screen.getByText(/gpt-4o/)).toBeInTheDocument();
    expect(screen.getByText(/ready/i)).toBeInTheDocument();
  });

  it("shows the error message when the project failed to build", () => {
    render(
      <ProjectCard
        project={makeProject({ status: "error", error_message: "invalid spec" })}
        onGenerateAgentBackend={vi.fn()}
        onGenerateFrontend={vi.fn()}
      />
    );

    expect(screen.getByText("invalid spec")).toBeInTheDocument();
  });

  it("disables generate buttons while the project isn't ready", () => {
    render(
      <ProjectCard
        project={makeProject({ status: "pending" })}
        onGenerateAgentBackend={vi.fn()}
        onGenerateFrontend={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: /agent backend/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /frontend/i })).toBeDisabled();
  });

  it("calls onGenerateAgentBackend and onGenerateFrontend when their buttons are clicked", async () => {
    const onGenerateAgentBackend = vi.fn().mockResolvedValue(undefined);
    const onGenerateFrontend = vi.fn().mockResolvedValue(undefined);
    render(
      <ProjectCard
        project={makeProject()}
        onGenerateAgentBackend={onGenerateAgentBackend}
        onGenerateFrontend={onGenerateFrontend}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /agent backend/i }));
    await userEvent.click(screen.getByRole("button", { name: /frontend/i }));

    expect(onGenerateAgentBackend).toHaveBeenCalledWith("proj-1");
    expect(onGenerateFrontend).toHaveBeenCalledWith("proj-1");
  });
});
