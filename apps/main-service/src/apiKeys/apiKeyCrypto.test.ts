import { describe, expect, it } from "vitest";
import { generateRawApiKey, hashApiKey, keyPrefix } from "./apiKeyCrypto.js";

describe("apiKeyCrypto", () => {
  it("generates a raw key with a recognizable prefix and sufficient entropy", () => {
    const a = generateRawApiKey();
    const b = generateRawApiKey();

    expect(a).toMatch(/^sk_[0-9a-f]{48}$/);
    expect(a).not.toBe(b);
  });

  it("hashes deterministically, so the same raw key always verifies against its own hash", () => {
    const raw = generateRawApiKey();
    expect(hashApiKey(raw)).toBe(hashApiKey(raw));
  });

  it("produces different hashes for different keys", () => {
    const a = generateRawApiKey();
    const b = generateRawApiKey();
    expect(hashApiKey(a)).not.toBe(hashApiKey(b));
  });

  it("never stores the raw key recoverably — hash is not just the raw key", () => {
    const raw = generateRawApiKey();
    expect(hashApiKey(raw)).not.toBe(raw);
    expect(hashApiKey(raw)).toMatch(/^[0-9a-f]{64}$/); // sha256 hex digest
  });

  it("keyPrefix returns a short, non-secret identifier for display purposes", () => {
    const raw = generateRawApiKey();
    expect(keyPrefix(raw)).toBe(raw.slice(0, 12));
  });
});
