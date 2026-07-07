import express from "express";
import request from "supertest";
import type { Response as SuperagentResponse } from "superagent";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthedRequest } from "../middleware/requireAuth.js";
import * as generateZip from "../generation/generateZip.js";
import { createGenerationRouter } from "./generation.js";

/** application/zip has no built-in superagent parser, so buffer it manually. */
function binaryParser(res: SuperagentResponse, callback: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on("data", (chunk: Buffer) => chunks.push(chunk));
  res.on("end", () => callback(null, Buffer.concat(chunks)));
}

function fakeSupabase(projectRow: { id: string } | null, error: { message: string } | null = null) {
  return {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({ data: projectRow, error }),
        }),
      }),
    }),
  };
}

function appWithSupabase(supabase: unknown) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as unknown as AuthedRequest).user = { id: "user-1" } as never;
    (req as unknown as AuthedRequest).supabase = supabase as never;
    next();
  });
  app.use(createGenerationRouter("https://main.example.com"));
  return app;
}

describe("POST /projects/:id/generate/agent-backend", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns the zip as application/zip when the caller owns the project", async () => {
    vi.spyOn(generateZip, "generateAgentBackendZip").mockResolvedValue(Buffer.from("zip-bytes"));
    const supabase = fakeSupabase({ id: "proj-1" });

    const res = await request(appWithSupabase(supabase))
      .post("/projects/proj-1/generate/agent-backend")
      .buffer(true)
      .parse(binaryParser);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("application/zip");
    expect(res.headers["content-disposition"]).toContain("agent-backend.zip");
    expect(res.body).toEqual(Buffer.from("zip-bytes"));
    expect(generateZip.generateAgentBackendZip).toHaveBeenCalledWith(supabase, "proj-1", "https://main.example.com");
  });

  it("returns 404 without generating a zip when the project row isn't visible to the caller (RLS)", async () => {
    const generateSpy = vi.spyOn(generateZip, "generateAgentBackendZip");
    const supabase = fakeSupabase(null);

    const res = await request(appWithSupabase(supabase)).post("/projects/not-mine/generate/agent-backend");

    expect(res.status).toBe(404);
    expect(generateSpy).not.toHaveBeenCalled();
  });

  it("returns 500 with the error message when zip generation fails", async () => {
    vi.spyOn(generateZip, "generateAgentBackendZip").mockRejectedValue(new Error("boom"));
    const supabase = fakeSupabase({ id: "proj-1" });

    const res = await request(appWithSupabase(supabase)).post("/projects/proj-1/generate/agent-backend");

    expect(res.status).toBe(500);
    expect(res.body.error).toBe("boom");
  });
});

describe("POST /projects/:id/generate/frontend", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns the zip as application/zip when the caller owns the project", async () => {
    vi.spyOn(generateZip, "generateFrontendZip").mockReturnValue(Buffer.from("frontend-zip-bytes"));
    const supabase = fakeSupabase({ id: "proj-1" });

    const res = await request(appWithSupabase(supabase))
      .post("/projects/proj-1/generate/frontend")
      .buffer(true)
      .parse(binaryParser);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("application/zip");
    expect(res.headers["content-disposition"]).toContain("frontend.zip");
    expect(res.body).toEqual(Buffer.from("frontend-zip-bytes"));
  });

  it("returns 404 when the project row isn't visible to the caller (RLS)", async () => {
    const supabase = fakeSupabase(null);

    const res = await request(appWithSupabase(supabase)).post("/projects/not-mine/generate/frontend");

    expect(res.status).toBe(404);
  });
});
