import { describe, expect, it, vi } from "vitest";
import { createApiKey } from "./apiKeysService.js";
import { hashApiKey } from "./apiKeyCrypto.js";

function makeFakeSupabase(overrides: { insertShouldFail?: boolean } = {}) {
  const inserted: Record<string, unknown>[] = [];

  const table = {
    insert: vi.fn((row: Record<string, unknown>) => {
      inserted.push(row);
      return {
        select: () => ({
          single: async () =>
            overrides.insertShouldFail
              ? { data: null, error: { message: "new row violates row-level security policy" } }
              : { data: { id: "key-1", ...row }, error: null },
        }),
      };
    }),
  };

  const client = {
    from: vi.fn((tableName: string) => {
      if (tableName !== "project_api_keys") throw new Error(`unexpected table ${tableName}`);
      return table;
    }),
  };

  return { client, inserted };
}

describe("createApiKey", () => {
  it("generates a raw key, stores only its hash + prefix, and returns the raw key exactly once", async () => {
    const { client, inserted } = makeFakeSupabase();

    const result = await createApiKey(client as never, "proj-1");

    expect(result.rawKey).toMatch(/^sk_[0-9a-f]{48}$/);
    expect(result.id).toBe("key-1");
    expect(result.keyPrefix).toBe(result.rawKey.slice(0, 12));

    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      project_id: "proj-1",
      key_hash: hashApiKey(result.rawKey),
      key_prefix: result.rawKey.slice(0, 12),
    });
    // The raw key itself must never be sent to the database.
    expect(Object.values(inserted[0])).not.toContain(result.rawKey);
  });

  it("propagates a descriptive error when the insert is rejected (e.g. RLS denies a project the caller doesn't own)", async () => {
    const { client } = makeFakeSupabase({ insertShouldFail: true });

    await expect(createApiKey(client as never, "someone-elses-project")).rejects.toThrow(
      /row-level security policy/
    );
  });
});
