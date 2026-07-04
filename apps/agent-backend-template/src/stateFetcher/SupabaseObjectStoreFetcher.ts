import axios from "axios";
import { decodeToolSetArtifact } from "../toolset/codec.js";
import type { ToolSetArtifact } from "../types.js";
import type { AgentStateFetcher } from "./AgentStateFetcher.js";

export interface SupabaseObjectStoreFetcherConfig {
  /** Base URL of main-service, e.g. https://api.your-domain.com */
  mainServiceUrl: string;
  /** Project-scoped API key (see main-service's POST /projects/:id/api-keys)
   * — never a Supabase user session. This deployment presents it to
   * main-service's /agent/toolset-url endpoint, which verifies it, resolves
   * the owning project, and mints a short-lived signed URL for exactly one
   * storage object. This deployment never holds any Supabase credential at
   * all — least privilege, time-boxed, and revocable centrally by rotating
   * or revoking the key in main-service. */
  apiKey: string;
  /** Which version to fetch — omit for main-service's current latest. */
  version?: number;
}

/**
 * Fetches the ToolSetArtifact for this deployment via main-service, rather
 * than talking to Supabase Storage directly: main-service verifies this
 * deployment's project-scoped API key, then mints a short-lived signed URL
 * for exactly the one object this project's toolset artifact lives at. This
 * deployment downloads that URL directly (Supabase Storage/CDN serves the
 * bytes, not main-service) and decodes the result.
 */
export class SupabaseObjectStoreFetcher implements AgentStateFetcher {
  constructor(private readonly config: SupabaseObjectStoreFetcherConfig) {}

  async fetch(): Promise<ToolSetArtifact> {
    const signedUrlResponse = await axios.get<{ signedUrl: string; version: number; expiresInSeconds: number }>(
      `${this.config.mainServiceUrl}/agent/toolset-url`,
      {
        headers: { Authorization: `Bearer ${this.config.apiKey}` },
        params: this.config.version !== undefined ? { version: this.config.version } : {},
      }
    );

    const { signedUrl } = signedUrlResponse.data;

    const download = await axios.get<ArrayBuffer>(signedUrl, { responseType: "arraybuffer" });
    return decodeToolSetArtifact(new Uint8Array(download.data));
  }
}
