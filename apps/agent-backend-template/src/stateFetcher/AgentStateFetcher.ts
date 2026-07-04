import type { ToolSetArtifact } from "../types.js";

/**
 * Fetches this deployment's own agent configuration (tools + model config)
 * as a decoded ToolSetArtifact. Kept as an interface so alternative sources
 * (e.g. a proxied fetch through main-service instead of talking to Supabase
 * Storage directly) can be added later without touching callers.
 */
export interface AgentStateFetcher {
  fetch(): Promise<ToolSetArtifact>;
}
