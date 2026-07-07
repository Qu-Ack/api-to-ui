import path from "node:path";
import { fileURLToPath } from "node:url";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createApiKey } from "../apiKeys/apiKeysService.js";
import { buildEnvFileContents, packageTemplate } from "./packageTemplate.js";

const currentDir = path.dirname(fileURLToPath(import.meta.url));

// apps/main-service/src/generation -> apps/{agent-backend-template,frontend-template}.
// Assumes main-service is deployed alongside a full monorepo checkout (see
// "Zip packaging reads sibling app folders" in the generation pipeline plan).
const AGENT_BACKEND_TEMPLATE_DIR = path.resolve(currentDir, "../../../agent-backend-template");
const FRONTEND_TEMPLATE_DIR = path.resolve(currentDir, "../../../frontend-template");

/**
 * Mints a fresh, project-scoped API key (a raw key can only ever be
 * returned once, so every generation gets its own -- there is no way to
 * "re-download" a previous key) and zips apps/agent-backend-template with
 * it injected into a generated .env, ready to deploy (e.g. to Render).
 */
export async function generateAgentBackendZip(
  supabase: SupabaseClient,
  projectId: string,
  mainServiceUrl: string
): Promise<Buffer> {
  const { rawKey } = await createApiKey(supabase, projectId);

  const envContents = buildEnvFileContents([
    {
      key: "MAIN_SERVICE_URL",
      value: mainServiceUrl,
      comment: "URL of the main-service deployment that issued this API key.",
    },
    {
      key: "MAIN_SERVICE_API_KEY",
      value: rawKey,
      comment: "Project-scoped API key -- keep secret, never commit this file.",
    },
    { key: "OPENAI_API_KEY", value: "", comment: "Fill in your own OpenAI API key before deploying." },
    { key: "PORT", value: "3000" },
  ]);

  return packageTemplate(AGENT_BACKEND_TEMPLATE_DIR, envContents);
}

/**
 * Zips apps/frontend-template with a blank VITE_AGENT_BACKEND_URL
 * placeholder -- the agent backend's deployed URL isn't known until the
 * user has deployed the zip from generateAgentBackendZip, so this can't be
 * filled in here.
 */
export function generateFrontendZip(): Buffer {
  const envContents = buildEnvFileContents([
    {
      key: "VITE_AGENT_BACKEND_URL",
      value: "",
      comment: "Fill in with your deployed agent backend's URL (see the agent-backend zip's README), then rebuild.",
    },
  ]);

  return packageTemplate(FRONTEND_TEMPLATE_DIR, envContents);
}
