import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/**
 * Creates a Supabase client scoped to the caller's own access token, not the
 * service-role key. All downstream Postgres/Storage RLS policies key off
 * `auth.uid()`, which is only populated when the request carries the user's
 * own JWT — using the service-role key here would silently bypass RLS and
 * defeat the "only accessible by the user who created it" requirement.
 */
export function createUserScopedClient(accessToken: string): SupabaseClient {
  const url = requiredEnv("SUPABASE_URL");
  const anonKey = requiredEnv("SUPABASE_ANON_KEY");

  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Bypasses RLS entirely — only used for the two narrow paths that have no
 * Supabase user session to hook `auth.uid()` off of:
 *   1. Verifying a project API key's hash against `project_api_keys` (the
 *      caller is a deployed agent backend, not a logged-in user).
 *   2. Minting a signed URL for that project's toolset artifact once the key
 *      has verified.
 * Every query made with this client MUST manually scope by the resolved
 * `project_id` in application code — nothing else enforces isolation here.
 * This key must never leave main-service (never sent to a client, never
 * embedded in a deployed agent-backend-template artifact).
 */
export function createServiceRoleClient(): SupabaseClient {
  const url = requiredEnv("SUPABASE_URL");
  const serviceRoleKey = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");

  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
