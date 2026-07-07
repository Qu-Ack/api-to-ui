import type { NextFunction, Request, RequestHandler, Response } from "express";

/**
 * main-service is called cross-origin by apps/frontend (and, in local dev,
 * a Vite dev server on a different port) -- there's no server-side proxy in
 * front of either, so CORS has to be explicit. Mirrors the same pattern
 * used by apps/agent-backend-template's RestAgentServer, but also allows
 * the Authorization header (Bearer <Supabase JWT>) that every authenticated
 * route here requires.
 */
export function createCorsMiddleware(allowedOrigin: string = "*"): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  };
}
