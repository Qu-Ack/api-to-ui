import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createUserScopedClient } from "../supabaseClient.js";

export interface AuthedRequest extends Request {
  user: User;
  supabase: SupabaseClient;
}

type ClientFactory = (accessToken: string) => SupabaseClient;

/**
 * Resource-server auth: the client performs the Google OAuth dance directly
 * against Supabase Auth and sends us the resulting Supabase JWT as a Bearer
 * token. We only verify it here — main-service never owns the OAuth flow.
 *
 * Accepts a client-factory override for testing; production code should call
 * `requireAuth()` with no arguments to use the real Supabase-backed factory.
 */
export function requireAuth(clientFactory: ClientFactory = createUserScopedClient): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      res.status(401).json({ error: "Missing or malformed Authorization header" });
      return;
    }

    const token = header.slice("Bearer ".length);
    const supabase = clientFactory(token);
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data?.user) {
      res.status(401).json({ error: "Invalid or expired token" });
      return;
    }

    (req as AuthedRequest).user = data.user;
    (req as AuthedRequest).supabase = supabase;
    next();
  };
}
