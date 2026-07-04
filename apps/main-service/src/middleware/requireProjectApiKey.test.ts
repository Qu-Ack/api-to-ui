import { describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { hashApiKey } from "../apiKeys/apiKeyCrypto.js";
import { requireProjectApiKey, type AgentApiKeyRequest } from "./requireProjectApiKey.js";

function makeReqRes(authHeader?: string) {
  const req = { headers: { authorization: authHeader } } as unknown as Request;
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const res = { status } as unknown as Response;
  const next = vi.fn();
  return { req, res, status, json, next };
}

function makeClientFactory(row: { project_id: string; revoked_at: string | null } | null, error: unknown = null) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: row, error });
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const client = { from };
  return { factory: vi.fn(() => client), client, eq, select };
}

describe("requireProjectApiKey", () => {
  it("rejects a missing Authorization header", async () => {
    const { req, res, status, json, next } = makeReqRes(undefined);
    const { factory } = makeClientFactory(null);

    await requireProjectApiKey(factory as never)(req, res, next);

    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith({ error: "Missing or malformed Authorization header" });
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects a key with no matching hash", async () => {
    const { req, res, status, json, next } = makeReqRes("Bearer sk_doesnotexist");
    const { factory } = makeClientFactory(null);

    await requireProjectApiKey(factory as never)(req, res, next);

    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith({ error: "Invalid or revoked API key" });
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects a revoked key", async () => {
    const { req, res, status, next } = makeReqRes("Bearer sk_revokedkey");
    const { factory } = makeClientFactory({ project_id: "proj-1", revoked_at: "2026-01-01T00:00:00Z" });

    await requireProjectApiKey(factory as never)(req, res, next);

    expect(status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("looks up by the hash of the presented raw key, never the raw key itself", async () => {
    const { req, res, next } = makeReqRes("Bearer sk_validkey");
    const { factory, eq } = makeClientFactory({ project_id: "proj-1", revoked_at: null });

    await requireProjectApiKey(factory as never)(req, res, next);

    expect(eq).toHaveBeenCalledWith("key_hash", hashApiKey("sk_validkey"));
  });

  it("attaches the resolved projectId + a supabase client, then calls next()", async () => {
    const { req, res, next } = makeReqRes("Bearer sk_validkey");
    const { factory, client } = makeClientFactory({ project_id: "proj-1", revoked_at: null });

    await requireProjectApiKey(factory as never)(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as unknown as AgentApiKeyRequest).projectId).toBe("proj-1");
    expect((req as unknown as AgentApiKeyRequest).supabase).toBe(client);
  });
});
