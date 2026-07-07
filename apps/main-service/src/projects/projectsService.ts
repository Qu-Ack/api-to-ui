import type { SupabaseClient } from "@supabase/supabase-js";
import type { ToolSetModelConfig } from "@api-to-ui/shared";
import { loadEndpointsFromSpecSource } from "../spec/loadSpec.js";
import { buildArtifactPayload } from "./buildArtifact.js";
import { toolsetStoragePath } from "./storagePath.js";
import type { SpecSource } from "../spec/types.js";

const BUCKET = "toolsets";

export interface CreateProjectInput {
  name: string;
  specSource: SpecSource;
  model: ToolSetModelConfig;
}

export interface NewVersionInput {
  specSource: SpecSource;
  model: ToolSetModelConfig;
}

async function nextVersionNumber(supabase: SupabaseClient, projectId: string): Promise<number> {
  const { data, error } = await supabase
    .from("toolset_versions")
    .select("version")
    .eq("project_id", projectId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to determine next version: ${error.message}`);
  }

  return ((data as { version: number } | null)?.version ?? 0) + 1;
}

/**
 * Builds a new ToolSetArtifact version for a project: parses the spec,
 * converts to an artifact, encodes it, uploads to the user-scoped storage
 * path, and records a toolset_versions row. Uses the caller's own
 * user-scoped Supabase client throughout, so RLS is the real enforcement
 * boundary for both the DB rows and the storage object.
 */
export async function createNewVersion(
  supabase: SupabaseClient,
  userId: string,
  projectId: string,
  input: NewVersionInput
): Promise<{ version: number; row: Record<string, unknown> }> {
  const endpoints = await loadEndpointsFromSpecSource(input.specSource);
  const version = await nextVersionNumber(supabase, projectId);

  const payload = buildArtifactPayload({
    projectId,
    version,
    endpoints,
    model: input.model,
  });

  const storagePath = toolsetStoragePath(userId, projectId, version);

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(storagePath, payload.bytes, {
    contentType: "application/octet-stream",
    upsert: false,
  });
  if (uploadError) {
    throw new Error(`Failed to upload ToolSet artifact: ${uploadError.message}`);
  }

  const { data: row, error: insertError } = await supabase
    .from("toolset_versions")
    .insert({
      project_id: projectId,
      version,
      storage_path: storagePath,
      checksum: payload.checksum,
      size_bytes: payload.sizeBytes,
      endpoint_count: payload.endpointCount,
    })
    .select()
    .single();

  if (insertError || !row) {
    // The row is the commit point that makes a version visible (listVersions/
    // downloadVersion only look at this table) — if we can't record it, the
    // blob we just uploaded is an orphan nothing will ever reference, so we
    // clean it up rather than leaking it.
    await supabase.storage.from(BUCKET).remove([storagePath]);
    throw new Error(`Failed to record toolset_versions row: ${insertError?.message ?? "unknown error"}`);
  }

  return { version, row: row as Record<string, unknown> };
}

export async function createProjectWithFirstVersion(
  supabase: SupabaseClient,
  userId: string,
  input: CreateProjectInput
): Promise<{ project: Record<string, unknown>; version: Record<string, unknown> }> {
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .insert({
      user_id: userId,
      name: input.name,
      spec_source: input.specSource,
      model: input.model.modelId,
      status: "pending",
    })
    .select()
    .single();

  if (projectError || !project) {
    throw new Error(`Failed to create project: ${projectError?.message ?? "unknown error"}`);
  }

  const projectId = (project as { id: string }).id;

  try {
    const { row } = await createNewVersion(supabase, userId, projectId, {
      specSource: input.specSource,
      model: input.model,
    });
    await supabase.from("projects").update({ status: "ready" }).eq("id", projectId);
    return { project: { ...(project as Record<string, unknown>), status: "ready" }, version: row };
  } catch (err) {
    await supabase
      .from("projects")
      .update({ status: "error", error_message: (err as Error).message })
      .eq("id", projectId);
    throw err;
  }
}

/**
 * Lists the caller's own projects. Relies on the "projects: owner select"
 * RLS policy for scoping -- the user-scoped client already only sees rows
 * where user_id = auth.uid(), so no explicit filter is needed here.
 */
export async function listProjects(supabase: SupabaseClient): Promise<Record<string, unknown>[]> {
  const { data, error } = await supabase.from("projects").select("*").order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to list projects: ${error.message}`);
  }

  return (data ?? []) as Record<string, unknown>[];
}

export async function listVersions(supabase: SupabaseClient, projectId: string): Promise<Record<string, unknown>[]> {
  const { data, error } = await supabase
    .from("toolset_versions")
    .select("*")
    .eq("project_id", projectId)
    .order("version", { ascending: false });

  if (error) {
    throw new Error(`Failed to list versions: ${error.message}`);
  }

  return (data ?? []) as Record<string, unknown>[];
}

export async function downloadVersion(supabase: SupabaseClient, storagePath: string): Promise<Uint8Array> {
  const { data, error } = await supabase.storage.from(BUCKET).download(storagePath);
  if (error || !data) {
    throw new Error(`Failed to download artifact: ${error?.message ?? "not found"}`);
  }
  const buf = await data.arrayBuffer();
  return new Uint8Array(buf);
}
