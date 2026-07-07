import { Router } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuthedRequest } from "../middleware/requireAuth.js";
import { generateAgentBackendZip, generateFrontendZip } from "../generation/generateZip.js";

/**
 * `projects` only has an "owner select" RLS policy, so this simply returns
 * whether the row is visible to the caller's own user-scoped client -- no
 * separate ownership check needs to be reimplemented here.
 */
async function callerOwnsProject(supabase: SupabaseClient, projectId: string): Promise<boolean> {
  const { data, error } = await supabase.from("projects").select("id").eq("id", projectId).maybeSingle();
  if (error) {
    throw new Error(`Failed to look up project: ${error.message}`);
  }
  return data !== null;
}

function sendZip(res: import("express").Response, filename: string, buffer: Buffer): void {
  res
    .status(200)
    .setHeader("Content-Type", "application/zip")
    .setHeader("Content-Disposition", `attachment; filename="${filename}"`)
    .send(buffer);
}

/**
 * Generation pipeline routes: stream a downloadable zip of a customized
 * copy of apps/agent-backend-template or apps/frontend-template for one
 * project, rather than persisting it anywhere. `mainServiceUrl` is baked
 * into the agent-backend zip's .env so the deployed instance knows where to
 * request its signed toolset URL from.
 */
export function createGenerationRouter(mainServiceUrl: string): Router {
  const router = Router();

  router.post("/projects/:id/generate/agent-backend", async (req, res) => {
    const { supabase } = req as unknown as AuthedRequest;

    try {
      if (!(await callerOwnsProject(supabase, req.params.id))) {
        res.status(404).json({ error: "Project not found" });
        return;
      }

      const zipBuffer = await generateAgentBackendZip(supabase, req.params.id, mainServiceUrl);
      sendZip(res, "agent-backend.zip", zipBuffer);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  router.post("/projects/:id/generate/frontend", async (req, res) => {
    const { supabase } = req as unknown as AuthedRequest;

    try {
      if (!(await callerOwnsProject(supabase, req.params.id))) {
        res.status(404).json({ error: "Project not found" });
        return;
      }

      sendZip(res, "frontend.zip", generateFrontendZip());
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  return router;
}
