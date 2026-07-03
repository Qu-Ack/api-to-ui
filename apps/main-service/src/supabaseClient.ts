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
