import { Router } from "express";
import type { AuthedRequest } from "../middleware/requireAuth.js";
import * as projectsService from "../projects/projectsService.js";
import type { SpecSource } from "../spec/types.js";
import type { ToolSetModelConfig } from "@api-to-ui/shared";

interface CreateProjectBody {
  name?: string;
  specSource?: SpecSource;
  model?: ToolSetModelConfig;
}

function validateCreateBody(body: CreateProjectBody): string | null {
  if (!body.name || typeof body.name !== "string") return "name is required";
  if (!body.specSource || (body.specSource.type !== "url" && body.specSource.type !== "inline")) {
    return "specSource must be { type: 'url', url } or { type: 'inline', content }";
  }
  if (!body.model || !body.model.provider || !body.model.modelId) {
    return "model.provider and model.modelId are required";
  }
  return null;
}

export function createProjectsRouter(): Router {
  const router = Router();

  router.get("/projects", async (req, res) => {
    const { supabase } = req as unknown as AuthedRequest;

    try {
      const projects = await projectsService.listProjects(supabase);
      res.status(200).json(projects);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  router.post("/projects", async (req, res) => {
    const { user, supabase } = req as unknown as AuthedRequest;
    const body = req.body as CreateProjectBody;

    const validationError = validateCreateBody(body);
    if (validationError) {
      res.status(400).json({ error: validationError });
      return;
    }

    try {
      const result = await projectsService.createProjectWithFirstVersion(supabase, user.id, {
        name: body.name!,
        specSource: body.specSource!,
        model: body.model!,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  router.post("/projects/:id/versions", async (req, res) => {
    const { supabase, user } = req as unknown as AuthedRequest;
    const body = req.body as { specSource?: SpecSource; model?: ToolSetModelConfig };

    if (!body.specSource || !body.model) {
      res.status(400).json({ error: "specSource and model are required" });
      return;
    }

    try {
      const result = await projectsService.createNewVersion(supabase, user.id, req.params.id, {
        specSource: body.specSource,
        model: body.model,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  router.get("/projects/:id/versions", async (req, res) => {
    const { supabase } = req as unknown as AuthedRequest;
    try {
      const versions = await projectsService.listVersions(supabase, req.params.id);
      res.status(200).json(versions);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  router.get("/projects/:id/versions/:version/download", async (req, res) => {
    const { supabase } = req as unknown as AuthedRequest;
    const versionNumber = Number(req.params.version);

    try {
      const versions = await projectsService.listVersions(supabase, req.params.id);
      const match = versions.find((v) => v.version === versionNumber) as
        | { storage_path?: string }
        | undefined;

      if (!match?.storage_path) {
        res.status(404).json({ error: "Version not found" });
        return;
      }

      const bytes = await projectsService.downloadVersion(supabase, match.storage_path);
      res.status(200).setHeader("Content-Type", "application/octet-stream").send(Buffer.from(bytes));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  return router;
}
