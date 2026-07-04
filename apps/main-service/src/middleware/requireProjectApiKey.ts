import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hashApiKey } from "../apiKeys/apiKeyCrypto.js";
import { createServiceRoleClient } from "../supabaseClient.js";

export interface AgentApiKeyRequest extends Request {
  projectId: string;
  /** Service-role client — every downstream query MUST manually filter by
   * `projectId` above; RLS does not apply to this credential. */
  supabase: SupabaseClient;
}

type ClientFactory = () => SupabaseClient;

/**
 * Authenticates a *deployed agent backend* calling main-service — not a
 * logged-in user, so there is no Supabase JWT to verify. Instead it presents
 * a project-scoped API key (see src/apiKeys/), which we look up by hash
 * (never by the raw key) against `project_api_keys` using the service-role
 * client, since there's no `auth.uid()` for RLS to key off of here.
 *
 * Accepts a client-factory override for testing; production code should
 * call `requireProjectApiKey()` with no arguments.
 */
export function requireProjectApiKey(clientFactory: ClientFactory = createServiceRoleClient): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      res.status(401).json({ error: "Missing or malformed Authorization header" });
      return;
    }

    const rawKey = header.slice("Bearer ".length);
    const supabase = clientFactory();

    const { data, error } = await supabase
      .from("project_api_keys")
      .select("project_id, revoked_at")
      .eq("key_hash", hashApiKey(rawKey))
      .maybeSingle();

    const row = data as { project_id: string; revoked_at: string | null } | null;
    if (error || !row || row.revoked_at) {
      res.status(401).json({ error: "Invalid or revoked API key" });
      return;
    }

    (req as AgentApiKeyRequest).projectId = row.project_id;
    (req as AgentApiKeyRequest).supabase = supabase;
    next();
  };
}
