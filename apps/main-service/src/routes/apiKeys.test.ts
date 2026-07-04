import { describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import type { AuthedRequest } from "../middleware/requireAuth.js";
import { createApiKeysRouter } from "./apiKeys.js";
import * as apiKeysService from "../apiKeys/apiKeysService.js";

function appAsUser(userId: string) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as unknown as AuthedRequest).user = { id: userId } as never;
    (req as unknown as AuthedRequest).supabase = {} as never;
    next();
  });
  app.use(createApiKeysRouter());
  return app;
}

describe("POST /projects/:id/api-keys", () => {
  it("creates a key and returns the raw key exactly once", async () => {
    vi.spyOn(apiKeysService, "createApiKey").mockResolvedValue({
      id: "key-1",
      keyPrefix: "sk_abcdef123",
      rawKey: "sk_abcdef123456...",
    });

    const res = await request(appAsUser("user-1")).post("/projects/proj-1/api-keys");

    expect(res.status).toBe(201);
    expect(res.body.rawKey).toBe("sk_abcdef123456...");
    expect(apiKeysService.createApiKey).toHaveBeenCalledWith({}, "proj-1");
  });

  it("returns 500 (e.g. RLS denial for a project the caller doesn't own) with the error message", async () => {
    vi.spyOn(apiKeysService, "createApiKey").mockRejectedValue(
      new Error("new row violates row-level security policy")
    );

    const res = await request(appAsUser("attacker")).post("/projects/proj-1/api-keys");

    expect(res.status).toBe(500);
    expect(res.body.error).toContain("row-level security policy");
  });
});
