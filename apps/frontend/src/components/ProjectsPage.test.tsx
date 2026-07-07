import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ApiClient } from "../lib/apiClient.js";
import { ProjectsPage } from "./ProjectsPage.js";

function fakeApi(overrides: Partial<ApiClient> = {}): ApiClient {
  return {
    getJson: vi.fn().mockResolvedValue([
      { id: "proj-1", name: "My Todo API", status: "ready", model: "gpt-4o", created_at: "2026-01-01T00:00:00.000Z" },
    ]),
    postJson: vi.fn(),
    postForBlob: vi.fn(),
    ...overrides,
  };
}

describe("ProjectsPage", () => {
  it("lists the caller's projects once loaded", async () => {
    render(<ProjectsPage api={fakeApi()} onSignOut={vi.fn()} downloadBlob={vi.fn()} />);

    expect(await screen.findByText("My Todo API")).toBeInTheDocument();
  });

  it("creates a project via the form and refreshes the list", async () => {
    const postJson = vi.fn().mockResolvedValue({ project: { id: "proj-2" }, version: { version: 1 } });
    const getJson = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: "proj-2", name: "New API", status: "ready", model: "gpt-4o", created_at: "2026-01-02T00:00:00.000Z" },
      ]);
    render(<ProjectsPage api={fakeApi({ postJson, getJson })} onSignOut={vi.fn()} downloadBlob={vi.fn()} />);

    await waitFor(() => expect(getJson).toHaveBeenCalledTimes(1));

    await userEvent.type(screen.getByLabelText(/project name/i), "New API");
    await userEvent.type(screen.getByLabelText(/openapi spec url/i), "https://example.com/openapi.yaml");
    await userEvent.click(screen.getByRole("button", { name: /create project/i }));

    expect(postJson).toHaveBeenCalledWith("/projects", {
      name: "New API",
      specSource: { type: "url", url: "https://example.com/openapi.yaml" },
      model: { provider: "openai", modelId: "gpt-4o" },
    });
    await waitFor(() => expect(getJson).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("New API")).toBeInTheDocument();
  });

  it("downloads the agent backend zip when its button is clicked", async () => {
    const blob = new Blob(["zip"]);
    const postForBlob = vi.fn().mockResolvedValue({ blob, filename: "agent-backend.zip" });
    const downloadBlob = vi.fn();
    render(<ProjectsPage api={fakeApi({ postForBlob })} onSignOut={vi.fn()} downloadBlob={downloadBlob} />);

    await userEvent.click(await screen.findByRole("button", { name: /agent backend/i }));

    await waitFor(() => expect(postForBlob).toHaveBeenCalledWith("/projects/proj-1/generate/agent-backend"));
    expect(downloadBlob).toHaveBeenCalledWith(blob, "agent-backend.zip");
  });
});
