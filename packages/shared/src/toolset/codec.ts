import { decode, encode } from "@msgpack/msgpack";
import type { ToolSetArtifact } from "../types.js";

/**
 * Encodes a ToolSetArtifact into MessagePack bytes for storage in Supabase
 * Storage. MessagePack was chosen over JSON for compactness (no repeated key
 * names, binary-packed numbers) without needing a predefined schema/codegen
 * step the way Protobuf would.
 */
export function encodeToolSetArtifact(artifact: ToolSetArtifact): Uint8Array {
  return encode(artifact);
}

export function decodeToolSetArtifact(bytes: Uint8Array): ToolSetArtifact {
  return decode(bytes) as ToolSetArtifact;
}
