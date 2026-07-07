import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSession } from "./useSession.js";

function fakeSupabase(initialSession: unknown) {
  let authStateCallback: ((event: string, session: unknown) => void) | null = null;
  return {
    client: {
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: initialSession } }),
        onAuthStateChange: vi.fn((cb: (event: string, session: unknown) => void) => {
          authStateCallback = cb;
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        }),
      },
    },
    fireAuthStateChange: (event: string, session: unknown) => authStateCallback?.(event, session),
  };
}

describe("useSession", () => {
  it("starts in a loading state, then resolves the current session", async () => {
    const { client } = fakeSupabase({ access_token: "tok-1", user: { id: "user-1" } });

    const { result } = renderHook(() => useSession(client as never));

    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toEqual({ access_token: "tok-1", user: { id: "user-1" } });
  });

  it("resolves with a null session when signed out", async () => {
    const { client } = fakeSupabase(null);

    const { result } = renderHook(() => useSession(client as never));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toBeNull();
  });

  it("updates the session when the auth state changes (e.g. after sign-in)", async () => {
    const { client, fireAuthStateChange } = fakeSupabase(null);

    const { result } = renderHook(() => useSession(client as never));
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      fireAuthStateChange("SIGNED_IN", { access_token: "tok-2", user: { id: "user-2" } });
    });

    expect(result.current.session).toEqual({ access_token: "tok-2", user: { id: "user-2" } });
  });
});
