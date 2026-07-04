import { createHash, randomBytes } from "node:crypto";

/**
 * Project-scoped API keys let a *deployed agent backend* authenticate to
 * main-service (to request a short-lived signed URL for its own toolset
 * artifact) without holding a Supabase user session. Only the SHA-256 hash
 * is ever persisted — the raw key is shown to the project owner exactly
 * once, at creation time, and cannot be recovered afterward.
 */
export function generateRawApiKey(): string {
  return `sk_${randomBytes(24).toString("hex")}`;
}

export function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey).digest("hex");
}

/** Short, non-secret identifier shown in listings so owners can tell keys apart. */
export function keyPrefix(rawKey: string): string {
  return rawKey.slice(0, 12);
}
