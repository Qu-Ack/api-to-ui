import "dotenv/config";
import express from "express";
import { requireAuth } from "./middleware/requireAuth.js";
import { createAuthRouter } from "./routes/auth.js";
import { createProjectsRouter } from "./routes/projects.js";

export function createApp() {
  const app = express();
  app.use(express.json({ limit: "5mb" }));

  app.get("/healthz", (_req, res) => res.status(200).json({ ok: true }));

  app.use(requireAuth());
  app.use(createAuthRouter());
  app.use(createProjectsRouter());

  return app;
}

/* c8 ignore start -- process bootstrap, not exercised in unit tests */
if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT ?? 3001);
  createApp().listen(port, () => {
    console.log(`[main-service] listening on :${port}`);
  });
}
/* c8 ignore stop */
