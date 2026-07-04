import { describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { createAgentAccessRouter } from "./agentAccess.js";
import * as signedUrlService from "../agentAccess/signedUrlService.js";
import { requireProjectApiKey } from "../middleware/requireProjectApiKey.js";

vi.mock("../middleware/requireProjectApiKey.js", async () => {
  const actual = await vi.importActual<typeof import("../middleware/requireProjectApiKey.js")>(
    "../middleware/requireProjectApiKey.js"
  );
  return {
    ...actual,
    requireProjectApiKey: vi.fn(() => (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      (req as never as { projectId: string; supabase: unknown }).projectId = "proj-1";
      (req as never as { projectId: string; supabase: unknown }).supabase = {};
      next();
    }),
  };
});

function app() {
  const expressApp = express();
  expressApp.use(createAgentAccessRouter());
  return expressApp;
}

describe("GET /agent/toolset-url", () => {
  it("requires the requireProjectApiKey middleware to have resolved a projectId", async () => {
    expect(requireProjectApiKey).toBeDefined();
  });

  it("returns the signed URL for the latest version when no version is given", async () => {
    vi.spyOn(signedUrlService, "getSignedToolsetUrl").mockResolvedValue({
      signedUrl: "https://signed.example.com/x",
      version: 3,
      expiresInSeconds: 300,
    });

    const res = await request(app()).get("/agent/toolset-url");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ signedUrl: "https://signed.example.com/x", version: 3, expiresInSeconds: 300 });
    expect(signedUrlService.getSignedToolsetUrl).toHaveBeenCalledWith({}, "proj-1", { version: undefined });
  });

  it("passes a numeric ?version= through to the service", async () => {
    vi.spyOn(signedUrlService, "getSignedToolsetUrl").mockResolvedValue({
      signedUrl: "https://signed.example.com/x",
      version: 2,
      expiresInSeconds: 300,
    });

    const res = await request(app()).get("/agent/toolset-url?version=2");

    expect(res.status).toBe(200);
    expect(signedUrlService.getSignedToolsetUrl).toHaveBeenCalledWith({}, "proj-1", { version: 2 });
  });

  it("returns 400 for a non-numeric ?version=", async () => {
    const res = await request(app()).get("/agent/toolset-url?version=abc");
    expect(res.status).toBe(400);
  });

  it("returns 500 with the error message when signing fails", async () => {
    vi.spyOn(signedUrlService, "getSignedToolsetUrl").mockRejectedValue(new Error("No toolset versions found"));

    const res = await request(app()).get("/agent/toolset-url");

    expect(res.status).toBe(500);
    expect(res.body.error).toContain("No toolset versions found");
  });
});
