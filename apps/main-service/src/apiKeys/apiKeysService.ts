import type { SupabaseClient } from "@supabase/supabase-js";
import { generateRawApiKey, hashApiKey, keyPrefix } from "./apiKeyCrypto.js";

export interface CreatedApiKey {
  id: string;
  keyPrefix: string;
  /** Shown exactly once — the caller must persist this themselves; we never store it. */
  rawKey: string;
}

/**
 * Creates a new API key for a project. Uses the caller's own user-scoped
 * client so `project_api_keys`'s RLS insert policy enforces that the caller
 * actually owns the project — main-service never has to re-implement that
 * ownership check itself.
 */
export async function createApiKey(supabase: SupabaseClient, projectId: string): Promise<CreatedApiKey> {
  const rawKey = generateRawApiKey();
  const prefix = keyPrefix(rawKey);

  const { data: row, error } = await supabase
    .from("project_api_keys")
    .insert({
      project_id: projectId,
      key_hash: hashApiKey(rawKey),
      key_prefix: prefix,
    })
    .select()
    .single();

  if (error || !row) {
    throw new Error(`Failed to create API key: ${error?.message ?? "unknown error"}`);
  }

  return { id: (row as { id: string }).id, keyPrefix: prefix, rawKey };
}
