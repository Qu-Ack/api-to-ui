/**
 * Naming convention for versioned ToolSetArtifact objects in the private
 * "toolsets" bucket. The leading {userId} segment is required by the
 * storage.objects RLS policy (`auth.uid()::text = (storage.foldername(name))[1]`)
 * — enforcement happens at the storage layer, this just needs to match it.
 */
export function toolsetStoragePath(userId: string, projectId: string, version: number): string {
  return `${userId}/${projectId}/v${version}.msgpack`;
}
