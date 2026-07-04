import { Router } from "express";
import type { AuthedRequest } from "../middleware/requireAuth.js";
import { createApiKey } from "../apiKeys/apiKeysService.js";

export function createApiKeysRouter(): Router {
  const router = Router();

  router.post("/projects/:id/api-keys", async (req, res) => {
    const { supabase } = req as unknown as AuthedRequest;

    try {
      const result = await createApiKey(supabase, req.params.id);
      res.status(201).json(result);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  return router;
}
