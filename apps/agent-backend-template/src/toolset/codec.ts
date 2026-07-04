import { decode, encode } from "@msgpack/msgpack";
import type { ToolSetArtifact } from "../types.js";

export function encodeToolSetArtifact(artifact: ToolSetArtifact): Uint8Array {
  return encode(artifact);
}

export function decodeToolSetArtifact(bytes: Uint8Array): ToolSetArtifact {
  return decode(bytes) as ToolSetArtifact;
}
