import type { SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "toolsets";
const DEFAULT_EXPIRES_IN_SECONDS = 300;

export interface SignedToolsetUrlOptions {
  version?: number;
  expiresInSeconds?: number;
}

export interface SignedToolsetUrl {
  signedUrl: string;
  version: number;
  expiresInSeconds: number;
}

/**
 * Mints a short-lived signed URL for one project's toolset artifact. Called
 * only after requireProjectApiKey has already resolved `projectId` from a
 * verified API key — `supabase` here is the service-role client, so every
 * query is manually scoped by `projectId` (RLS does not apply).
 */
export async function getSignedToolsetUrl(
  supabase: SupabaseClient,
  projectId: string,
  options: SignedToolsetUrlOptions = {}
): Promise<SignedToolsetUrl> {
  const expiresInSeconds = options.expiresInSeconds ?? DEFAULT_EXPIRES_IN_SECONDS;

  let query = supabase.from("toolset_versions").select("version, storage_path").eq("project_id", projectId);
  if (options.version !== undefined) {
    query = query.eq("version", options.version);
  }

  const { data, error } = await query.order("version", { ascending: false }).limit(1).maybeSingle();
  const row = data as { version: number; storage_path: string } | null;

  if (error) {
    throw new Error(`Failed to look up toolset version: ${error.message}`);
  }
  if (!row) {
    throw new Error(
      options.version !== undefined
        ? `Toolset version ${options.version} not found for this project`
        : "No toolset versions found for this project"
    );
  }

  const { data: signed, error: signError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(row.storage_path, expiresInSeconds);

  if (signError || !signed) {
    throw new Error(`Failed to create signed URL: ${signError?.message ?? "unknown error"}`);
  }

  return { signedUrl: signed.signedUrl, version: row.version, expiresInSeconds };
}
