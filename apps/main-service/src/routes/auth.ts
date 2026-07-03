import { Router } from "express";
import type { AuthedRequest } from "../middleware/requireAuth.js";

/**
 * GET /auth/me — proves the JWT verification loop works end to end by
 * returning the caller's own row from `profiles` (the pre-existing
 * auth.users mirror table, populated by the `handle_new_user()` trigger on
 * signup regardless of which OAuth provider was used).
 */
export function createAuthRouter(): Router {
  const router = Router();

  router.get("/auth/me", async (req, res) => {
    const { user, supabase } = req as unknown as AuthedRequest;

    const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).single();

    if (error || !data) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }

    res.status(200).json(data);
  });

  return router;
}
