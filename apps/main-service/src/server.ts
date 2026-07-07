import "dotenv/config";
import express from "express";
import { createCorsMiddleware } from "./middleware/cors.js";
import { requireAuth } from "./middleware/requireAuth.js";
import { createAuthRouter } from "./routes/auth.js";
import { createProjectsRouter } from "./routes/projects.js";
import { createApiKeysRouter } from "./routes/apiKeys.js";
import { createAgentAccessRouter } from "./routes/agentAccess.js";
import { createGenerationRouter } from "./routes/generation.js";

export function createApp() {
  const app = express();
  app.use(createCorsMiddleware(process.env.CORS_ALLOWED_ORIGIN));
  app.use(express.json({ limit: "5mb" }));

  app.get("/healthz", (_req, res) => res.status(200).json({ ok: true }));

  // Deployed-agent-backend-facing routes: authenticated via a project-scoped
  // API key (requireProjectApiKey), never a user's Supabase JWT. Mounted
  // before requireAuth() so they never require a user session.
  app.use(createAgentAccessRouter());

  app.use(requireAuth());
  app.use(createAuthRouter());
  app.use(createProjectsRouter());
  app.use(createApiKeysRouter());
  app.use(createGenerationRouter(process.env.MAIN_SERVICE_URL ?? "http://localhost:3001"));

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
