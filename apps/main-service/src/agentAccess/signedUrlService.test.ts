import { describe, expect, it, vi } from "vitest";
import { getSignedToolsetUrl } from "./signedUrlService.js";

function makeFakeSupabase(overrides: {
  versionsRows?: { version: number; storage_path: string }[];
  createSignedUrlShouldFail?: boolean;
} = {}) {
  const versionsRows = overrides.versionsRows ?? [
    { version: 2, storage_path: "user-1/proj-1/v2.msgpack" },
    { version: 1, storage_path: "user-1/proj-1/v1.msgpack" },
  ];

  const eqCalls: [string, unknown][] = [];

  const versionsTable = {
    select: vi.fn(() => ({
      eq: vi.fn((col: string, val: unknown) => {
        eqCalls.push([col, val]);
        const filtered = col === "version" ? versionsRows.filter((r) => r.version === val) : versionsRows;
        return {
          eq: vi.fn((col2: string, val2: unknown) => {
            eqCalls.push([col2, val2]);
            const filtered2 = col2 === "version" ? filtered.filter((r) => r.version === val2) : filtered;
            return {
              order: vi.fn(() => ({
                limit: vi.fn(() => ({
                  maybeSingle: async () => ({ data: filtered2[0] ?? null, error: null }),
                })),
              })),
            };
          }),
          order: vi.fn(() => ({
            limit: vi.fn(() => ({
              maybeSingle: async () => ({ data: filtered[0] ?? null, error: null }),
            })),
          })),
        };
      }),
    })),
  };

  const createSignedUrl = vi.fn(async (path: string, expiresIn: number) => {
    if (overrides.createSignedUrlShouldFail) {
      return { data: null, error: { message: "object not found" } };
    }
    return { data: { signedUrl: `https://signed.example.com/${path}?expires=${expiresIn}` }, error: null };
  });

  const client = {
    from: vi.fn((table: string) => {
      if (table !== "toolset_versions") throw new Error(`unexpected table ${table}`);
      return versionsTable;
    }),
    storage: { from: vi.fn(() => ({ createSignedUrl })) },
  };

  return { client, createSignedUrl, eqCalls };
}

describe("getSignedToolsetUrl", () => {
  it("defaults to the latest version when none is specified, and scopes the lookup by projectId", async () => {
    const { client, createSignedUrl, eqCalls } = makeFakeSupabase();

    const result = await getSignedToolsetUrl(client as never, "proj-1");

    expect(eqCalls).toContainEqual(["project_id", "proj-1"]);
    expect(result.version).toBe(2);
    expect(createSignedUrl).toHaveBeenCalledWith("user-1/proj-1/v2.msgpack", 300);
    expect(result.signedUrl).toContain("user-1/proj-1/v2.msgpack");
  });

  it("fetches a specific version when requested", async () => {
    const { client } = makeFakeSupabase();

    const result = await getSignedToolsetUrl(client as never, "proj-1", { version: 1 });

    expect(result.version).toBe(1);
  });

  it("throws when the requested project/version has no toolset_versions row", async () => {
    const { client } = makeFakeSupabase({ versionsRows: [] });

    await expect(getSignedToolsetUrl(client as never, "proj-1")).rejects.toThrow(/No toolset versions found/);
  });

  it("propagates a descriptive error when signing fails", async () => {
    const { client } = makeFakeSupabase({ createSignedUrlShouldFail: true });

    await expect(getSignedToolsetUrl(client as never, "proj-1")).rejects.toThrow(/object not found/);
  });
});
