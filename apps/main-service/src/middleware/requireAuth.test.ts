import { describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { requireAuth, type AuthedRequest } from "./requireAuth.js";

function makeRes() {
  const res: Partial<Response> & { statusCode?: number; body?: unknown } = {};
  res.status = vi.fn((code: number) => {
    res.statusCode = code;
    return res as Response;
  });
  res.json = vi.fn((body: unknown) => {
    res.body = body;
    return res as Response;
  });
  return res as Response & { statusCode?: number; body?: unknown };
}

function makeClientFactory(result: { user?: { id: string; email: string } | null; error?: Error | null }) {
  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: result.user ?? null },
        error: result.error ?? null,
      }),
    },
  };
  return { factory: vi.fn().mockReturnValue(client), client };
}

describe("requireAuth", () => {
  it("returns 401 when the Authorization header is missing", async () => {
    const req = { headers: {} } as Request;
    const res = makeRes();
    const next = vi.fn();
    const { factory } = makeClientFactory({ user: { id: "u1", email: "a@b.com" } });

    await requireAuth(factory)(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 401 when the header is not a Bearer token", async () => {
    const req = { headers: { authorization: "Basic abc123" } } as Request;
    const res = makeRes();
    const next = vi.fn();
    const { factory } = makeClientFactory({ user: { id: "u1", email: "a@b.com" } });

    await requireAuth(factory)(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 401 when Supabase rejects the token", async () => {
    const req = { headers: { authorization: "Bearer bad-token" } } as Request;
    const res = makeRes();
    const next = vi.fn();
    const { factory } = makeClientFactory({ user: null, error: new Error("invalid JWT") });

    await requireAuth(factory)(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("attaches req.user and req.supabase and calls next() for a valid token", async () => {
    const req = { headers: { authorization: "Bearer good-token" } } as Request;
    const res = makeRes();
    const next = vi.fn();
    const { factory, client } = makeClientFactory({ user: { id: "u1", email: "a@b.com" } });

    await requireAuth(factory)(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    expect((req as unknown as AuthedRequest).user).toEqual({ id: "u1", email: "a@b.com" });
    expect((req as unknown as AuthedRequest).supabase).toBe(client);
    expect(factory).toHaveBeenCalledWith("good-token");
  });
});
