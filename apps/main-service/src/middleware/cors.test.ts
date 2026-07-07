import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createCorsMiddleware } from "./cors.js";

function appWith(allowedOrigin?: string) {
  const app = express();
  app.use(createCorsMiddleware(allowedOrigin));
  app.get("/ping", (_req, res) => res.status(200).json({ ok: true }));
  return app;
}

describe("createCorsMiddleware", () => {
  it("defaults Access-Control-Allow-Origin to '*' when not configured", async () => {
    const res = await request(appWith()).get("/ping");

    expect(res.headers["access-control-allow-origin"]).toBe("*");
  });

  it("sets Access-Control-Allow-Origin to the configured origin", async () => {
    const res = await request(appWith("http://localhost:5173")).get("/ping");

    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  it("allows Authorization and Content-Type headers, needed for Bearer-token JSON requests", async () => {
    const res = await request(appWith("http://localhost:5173")).get("/ping");

    expect(res.headers["access-control-allow-headers"]).toContain("Authorization");
    expect(res.headers["access-control-allow-headers"]).toContain("Content-Type");
  });

  it("responds to an OPTIONS preflight request with 204 and the allowed methods", async () => {
    const res = await request(appWith("http://localhost:5173"))
      .options("/ping")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "Authorization, Content-Type");

    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(res.headers["access-control-allow-methods"]).toContain("POST");
  });
});
