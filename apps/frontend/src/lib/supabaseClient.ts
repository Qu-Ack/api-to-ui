import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cachedClient: SupabaseClient | null = null;

/**
 * Browser Supabase client (anon key only -- this app never sees a
 * service-role key). Performs the Google OAuth flow directly against
 * Supabase Auth; main-service only ever verifies the resulting JWT.
 */
export function getSupabaseClient(): SupabaseClient {
  if (!cachedClient) {
    const url = import.meta.env.VITE_SUPABASE_URL;
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      throw new Error("VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set (see .env.example).");
    }
    cachedClient = createClient(url, anonKey);
  }
  return cachedClient;
}

export function signInWithGoogle(): Promise<{ error: Error | null }> {
  return getSupabaseClient().auth.signInWithOAuth({ provider: "google" });
}

export function signOut(): Promise<{ error: Error | null }> {
  return getSupabaseClient().auth.signOut();
}
