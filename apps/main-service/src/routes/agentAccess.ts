import { Router } from "express";
import type { AgentApiKeyRequest } from "../middleware/requireProjectApiKey.js";
import { requireProjectApiKey } from "../middleware/requireProjectApiKey.js";
import { getSignedToolsetUrl } from "../agentAccess/signedUrlService.js";

/**
 * Endpoints called by a *deployed agent backend* (never a logged-in user),
 * authenticated via a project-scoped API key rather than a Supabase JWT —
 * see requireProjectApiKey. Mounted before the global requireAuth()
 * middleware in server.ts so these routes never require a user session.
 */
export function createAgentAccessRouter(): Router {
  const router = Router();

  router.get("/agent/toolset-url", requireProjectApiKey(), async (req, res) => {
    const { supabase, projectId } = req as unknown as AgentApiKeyRequest;
    const versionParam = req.query.version;
    const version = versionParam !== undefined ? Number(versionParam) : undefined;

    if (version !== undefined && Number.isNaN(version)) {
      res.status(400).json({ error: "version must be a number" });
      return;
    }

    try {
      const result = await getSignedToolsetUrl(supabase, projectId, { version });
      res.status(200).json(result);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  return router;
}
