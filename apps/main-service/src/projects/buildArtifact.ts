import { createHash } from "node:crypto";
import {
  encodeToolSetArtifact,
  endpointsToToolSetArtifact,
  type BuildToolSetArtifactOptions,
} from "@api-to-ui/shared";

export interface ArtifactPayload {
  bytes: Uint8Array;
  checksum: string;
  sizeBytes: number;
  endpointCount: number;
}

export function buildArtifactPayload(options: BuildToolSetArtifactOptions): ArtifactPayload {
  const artifact = endpointsToToolSetArtifact(options);
  const bytes = encodeToolSetArtifact(artifact);
  const checksum = createHash("sha256").update(bytes).digest("hex");

  return {
    bytes,
    checksum,
    sizeBytes: bytes.byteLength,
    endpointCount: artifact.tools.length,
  };
}
