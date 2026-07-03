import { describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import type { AuthedRequest } from "../middleware/requireAuth.js";
import { createAuthRouter } from "./auth.js";

function appWithFakeAuth(user: { id: string; email: string }, profileResult: unknown) {
  const app = express();
  app.use((req, _res, next) => {
    (req as unknown as AuthedRequest).user = user as never;
    (req as unknown as AuthedRequest).supabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue(profileResult),
          }),
        }),
      }),
    } as never;
    next();
  });
  app.use(createAuthRouter());
  return app;
}

describe("GET /auth/me", () => {
  it("returns the caller's own profile row", async () => {
    const app = appWithFakeAuth(
      { id: "u1", email: "a@b.com" },
      { data: { id: "u1", email: "a@b.com", full_name: "Ada" }, error: null }
    );

    const res = await request(app).get("/auth/me");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: "u1", email: "a@b.com", full_name: "Ada" });
  });

  it("returns 404 when the profile row is missing", async () => {
    const app = appWithFakeAuth({ id: "u1", email: "a@b.com" }, { data: null, error: { message: "no rows" } });

    const res = await request(app).get("/auth/me");

    expect(res.status).toBe(404);
  });
});
