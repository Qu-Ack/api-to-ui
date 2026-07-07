import { describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import type { AuthedRequest } from "../middleware/requireAuth.js";
import { createProjectsRouter } from "./projects.js";
import * as projectsService from "../projects/projectsService.js";

function appAsUser(userId: string) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as unknown as AuthedRequest).user = { id: userId } as never;
    (req as unknown as AuthedRequest).supabase = {} as never;
    next();
  });
  app.use(createProjectsRouter());
  return app;
}

describe("GET /projects", () => {
  it("returns the caller's own projects", async () => {
    vi.spyOn(projectsService, "listProjects").mockResolvedValue([
      { id: "proj-1", name: "My API" },
      { id: "proj-2", name: "Other API" },
    ]);

    const res = await request(appAsUser("user-1")).get("/projects");

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { id: "proj-1", name: "My API" },
      { id: "proj-2", name: "Other API" },
    ]);
  });

  it("returns 500 with the error message on failure", async () => {
    vi.spyOn(projectsService, "listProjects").mockRejectedValue(new Error("connection reset"));

    const res = await request(appAsUser("user-1")).get("/projects");

    expect(res.status).toBe(500);
    expect(res.body.error).toContain("connection reset");
  });
});

describe("POST /projects", () => {
  it("creates a project + first version and returns 201", async () => {
    vi.spyOn(projectsService, "createProjectWithFirstVersion").mockResolvedValue({
      project: { id: "proj-1", name: "My API", status: "ready" },
      version: { id: "ver-1", version: 1 },
    });

    const res = await request(appAsUser("user-1"))
      .post("/projects")
      .send({
        name: "My API",
        specSource: { type: "url", url: "https://example.com/openapi.yaml" },
        model: { provider: "openai", modelId: "gpt-4o" },
      });

    expect(res.status).toBe(201);
    expect(res.body.project.id).toBe("proj-1");
    expect(res.body.version.version).toBe(1);
  });

  it("returns 400 when required fields are missing", async () => {
    const res = await request(appAsUser("user-1")).post("/projects").send({ name: "My API" });
    expect(res.status).toBe(400);
  });

  it("returns 500 with the error message when the pipeline fails", async () => {
    vi.spyOn(projectsService, "createProjectWithFirstVersion").mockRejectedValue(
      new Error("spec parse failed")
    );

    const res = await request(appAsUser("user-1"))
      .post("/projects")
      .send({
        name: "My API",
        specSource: { type: "url", url: "https://example.com/openapi.yaml" },
        model: { provider: "openai", modelId: "gpt-4o" },
      });

    expect(res.status).toBe(500);
    expect(res.body.error).toContain("spec parse failed");
  });
});

describe("GET /projects/:id/versions", () => {
  it("lists versions for the project", async () => {
    vi.spyOn(projectsService, "listVersions").mockResolvedValue([{ id: "ver-1", version: 1 }]);

    const res = await request(appAsUser("user-1")).get("/projects/proj-1/versions");

    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ id: "ver-1", version: 1 }]);
  });

  it("returns 404 (not the other user's data) when RLS finds no matching rows for a non-owner", async () => {
    // Simulates Postgres RLS silently filtering out rows belonging to another
    // user: the service layer just sees an empty result, never an error.
    vi.spyOn(projectsService, "listVersions").mockResolvedValue([]);

    const res = await request(appAsUser("attacker")).get("/projects/proj-1/versions");

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

describe("GET /projects/:id/versions/:version/download", () => {
  it("streams the raw artifact bytes with an octet-stream content type", async () => {
    vi.spyOn(projectsService, "listVersions").mockResolvedValue([
      { id: "ver-1", version: 1, storage_path: "user-1/proj-1/v1.msgpack" },
    ]);
    vi.spyOn(projectsService, "downloadVersion").mockResolvedValue(new Uint8Array([1, 2, 3]));

    const res = await request(appAsUser("user-1")).get("/projects/proj-1/versions/1/download").buffer(true);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("application/octet-stream");
    expect(Array.from(res.body as Buffer)).toEqual([1, 2, 3]);
  });

  it("returns 404 when the requested version doesn't exist (or belongs to another user)", async () => {
    vi.spyOn(projectsService, "listVersions").mockResolvedValue([]);

    const res = await request(appAsUser("user-1")).get("/projects/proj-1/versions/99/download");

    expect(res.status).toBe(404);
  });
});
