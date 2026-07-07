import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ApiClient } from "../lib/apiClient.js";
import { useProjects } from "./useProjects.js";

function fakeApi(overrides: Partial<ApiClient> = {}): ApiClient {
  return {
    getJson: vi.fn().mockResolvedValue([]),
    postJson: vi.fn(),
    postForBlob: vi.fn(),
    ...overrides,
  };
}

describe("useProjects", () => {
  it("loads projects on mount", async () => {
    const api = fakeApi({ getJson: vi.fn().mockResolvedValue([{ id: "proj-1", name: "My API" }]) });

    const { result } = renderHook(() => useProjects(api));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.projects).toEqual([{ id: "proj-1", name: "My API" }]);
    expect(result.current.error).toBeNull();
  });

  it("surfaces a load error", async () => {
    const api = fakeApi({ getJson: vi.fn().mockRejectedValue(new Error("boom")) });

    const { result } = renderHook(() => useProjects(api));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe("boom");
    expect(result.current.projects).toEqual([]);
  });

  it("refresh() re-fetches the project list", async () => {
    const getJson = vi
      .fn()
      .mockResolvedValueOnce([{ id: "proj-1", name: "First" }])
      .mockResolvedValueOnce([
        { id: "proj-1", name: "First" },
        { id: "proj-2", name: "Second" },
      ]);
    const api = fakeApi({ getJson });

    const { result } = renderHook(() => useProjects(api));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.projects).toHaveLength(1);

    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.projects).toHaveLength(2);
  });
});
