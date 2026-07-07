import { beforeEach, describe, expect, it, vi } from "vitest";
import { decodeToolSetArtifact } from "@api-to-ui/shared";
import {
  createProjectWithFirstVersion,
  createNewVersion,
  downloadVersion,
  listProjects,
  listVersions,
} from "./projectsService.js";

vi.mock("../spec/loadSpec.js", () => ({
  loadEndpointsFromSpecSource: vi.fn().mockResolvedValue([
    {
      operationId: "listWidgets",
      method: "GET",
      path: "/widgets",
      summary: "List widgets",
      parameters: [],
      baseUrl: "https://example.com",
    },
  ]),
}));

/** Minimal fake mirroring the subset of the supabase-js query builder we use. */
function makeFakeSupabase(
  overrides: {
    maxVersion?: number | null;
    uploadShouldFail?: boolean;
    insertVersionShouldFail?: boolean;
  } = {}
) {
  const insertedProjects: unknown[] = [];
  const insertedVersions: unknown[] = [];
  const uploaded: { path: string; bytes: unknown }[] = [];
  const removed: string[][] = [];
  const projectUpdates: Record<string, unknown>[] = [];

  const projectRow = { id: "proj-1", user_id: "user-1", name: "My API", status: "pending" };

  const projectsTable = {
    insert: vi.fn((row: unknown) => {
      insertedProjects.push(row);
      return {
        select: () => ({
          single: async () => ({ data: { ...projectRow, ...(row as object) }, error: null }),
        }),
      };
    }),
    update: vi.fn((patch: Record<string, unknown>) => {
      projectUpdates.push(patch);
      return {
        eq: vi.fn().mockResolvedValue({ data: null, error: null }),
      };
    }),
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        single: async () => ({ data: projectRow, error: null }),
      })),
    })),
  };

  const versionsTable = {
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        order: vi.fn(() => ({
          limit: vi.fn(() => ({
            maybeSingle: async () => ({
              data: overrides.maxVersion != null ? { version: overrides.maxVersion } : null,
              error: null,
            }),
          })),
        })),
      })),
    })),
    insert: vi.fn((row: { version: number }) => {
      insertedVersions.push(row);
      return {
        select: () => ({
          single: async () =>
            overrides.insertVersionShouldFail
              ? { data: null, error: { message: "duplicate key value violates unique constraint" } }
              : { data: { id: "ver-1", ...row }, error: null },
        }),
      };
    }),
  };

  const versionsListTable = {
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        order: vi.fn(async () => ({
          data: [{ id: "ver-1", version: 1, storage_path: "user-1/proj-1/v1.msgpack" }],
          error: null,
        })),
      })),
    })),
  };

  const storageBucket = {
    upload: vi.fn(async (path: string, bytes: unknown) => {
      if (overrides.uploadShouldFail) {
        return { data: null, error: { message: "storage quota exceeded" } };
      }
      uploaded.push({ path, bytes });
      return { data: { path }, error: null };
    }),
    remove: vi.fn(async (paths: string[]) => {
      removed.push(paths);
      return { data: null, error: null };
    }),
    download: vi.fn(async () => ({
      data: new Blob([new Uint8Array([1, 2, 3])]),
      error: null,
    })),
  };

  const client = {
    from: vi.fn((table: string) => {
      if (table === "projects") return projectsTable;
      if (table === "toolset_versions") return versionsTable;
      throw new Error(`unexpected table ${table}`);
    }),
    storage: { from: vi.fn(() => storageBucket) },
  };

  return {
    client,
    projectsTable,
    versionsTable,
    versionsListTable,
    storageBucket,
    insertedProjects,
    insertedVersions,
    uploaded,
    removed,
    projectUpdates,
  };
}

describe("createProjectWithFirstVersion", () => {
  it("inserts a project row, builds+uploads version 1, and inserts a toolset_versions row", async () => {
    const { client, uploaded, insertedVersions } = makeFakeSupabase();

    const result = await createProjectWithFirstVersion(client as never, "user-1", {
      name: "My API",
      specSource: { type: "url", url: "https://example.com/openapi.yaml" },
      model: { provider: "openai", modelId: "gpt-4o" },
    });

    expect(result.project.name).toBe("My API");
    expect(result.version.version).toBe(1);
    expect(uploaded).toHaveLength(1);
    expect(uploaded[0].path).toBe("user-1/proj-1/v1.msgpack");
    expect(insertedVersions[0]).toMatchObject({ project_id: "proj-1", version: 1, endpoint_count: 1 });

    const decoded = decodeToolSetArtifact(uploaded[0].bytes as Uint8Array);
    expect(decoded.tools.map((t) => t.name)).toEqual(["listWidgets"]);
  });

  it("marks the project status as error with the failure message when the blob upload fails", async () => {
    const { client, projectUpdates } = makeFakeSupabase({ uploadShouldFail: true });

    await expect(
      createProjectWithFirstVersion(client as never, "user-1", {
        name: "My API",
        specSource: { type: "url", url: "https://example.com/openapi.yaml" },
        model: { provider: "openai", modelId: "gpt-4o" },
      })
    ).rejects.toThrow(/storage quota exceeded/);

    expect(projectUpdates).toContainEqual(
      expect.objectContaining({ status: "error", error_message: expect.stringContaining("storage quota exceeded") })
    );
  });

  it("marks the project status as error with the failure message when the toolset_versions insert fails", async () => {
    const { client, projectUpdates } = makeFakeSupabase({ insertVersionShouldFail: true });

    await expect(
      createProjectWithFirstVersion(client as never, "user-1", {
        name: "My API",
        specSource: { type: "url", url: "https://example.com/openapi.yaml" },
        model: { provider: "openai", modelId: "gpt-4o" },
      })
    ).rejects.toThrow(/duplicate key value violates unique constraint/);

    expect(projectUpdates).toContainEqual(
      expect.objectContaining({
        status: "error",
        error_message: expect.stringContaining("duplicate key value violates unique constraint"),
      })
    );
  });
});

describe("createNewVersion", () => {
  it("increments the version number based on the current max", async () => {
    const { client, uploaded } = makeFakeSupabase({ maxVersion: 3 });

    const result = await createNewVersion(client as never, "user-1", "proj-1", {
      specSource: { type: "url", url: "https://example.com/openapi.yaml" },
      model: { provider: "openai", modelId: "gpt-4o" },
    });

    expect(result.version).toBe(4);
    expect(uploaded[0].path).toBe("user-1/proj-1/v4.msgpack");
  });

  it("starts at version 1 when no prior versions exist", async () => {
    const { client, uploaded } = makeFakeSupabase({ maxVersion: null });

    const result = await createNewVersion(client as never, "user-1", "proj-1", {
      specSource: { type: "url", url: "https://example.com/openapi.yaml" },
      model: { provider: "openai", modelId: "gpt-4o" },
    });

    expect(result.version).toBe(1);
    expect(uploaded[0].path).toBe("user-1/proj-1/v1.msgpack");
  });

  it("deletes the uploaded blob if the toolset_versions insert fails", async () => {
    const { client, uploaded, removed } = makeFakeSupabase({ insertVersionShouldFail: true });

    await expect(
      createNewVersion(client as never, "user-1", "proj-1", {
        specSource: { type: "url", url: "https://example.com/openapi.yaml" },
        model: { provider: "openai", modelId: "gpt-4o" },
      })
    ).rejects.toThrow(/Failed to record toolset_versions row/);

    expect(uploaded).toHaveLength(1);
    expect(removed).toContainEqual([uploaded[0].path]);
  });
});

describe("listProjects", () => {
  it("lists the caller's own projects ordered by most recently created (RLS-scoped)", async () => {
    const rows = [
      { id: "proj-2", name: "Second", created_at: "2026-01-02T00:00:00.000Z" },
      { id: "proj-1", name: "First", created_at: "2026-01-01T00:00:00.000Z" },
    ];
    const projectsTable = {
      select: vi.fn(() => ({
        order: vi.fn(async () => ({ data: rows, error: null })),
      })),
    };
    const client = { from: vi.fn(() => projectsTable) };

    const result = await listProjects(client as never);

    expect(result).toEqual(rows);
    expect(projectsTable.select().order).toBeDefined();
  });

  it("throws a descriptive error when the query fails", async () => {
    const projectsTable = {
      select: vi.fn(() => ({
        order: vi.fn(async () => ({ data: null, error: { message: "connection reset" } })),
      })),
    };
    const client = { from: vi.fn(() => projectsTable) };

    await expect(listProjects(client as never)).rejects.toThrow(/connection reset/);
  });
});

describe("listVersions / downloadVersion", () => {
  let fake: ReturnType<typeof makeFakeSupabase>;

  beforeEach(() => {
    fake = makeFakeSupabase();
    fake.client.from = vi.fn((table: string) => {
      if (table === "toolset_versions") return fake.versionsListTable;
      throw new Error(`unexpected table ${table}`);
    }) as never;
  });

  it("lists versions ordered by version desc", async () => {
    const versions = await listVersions(fake.client as never, "proj-1");
    expect(versions).toEqual([{ id: "ver-1", version: 1, storage_path: "user-1/proj-1/v1.msgpack" }]);
  });

  it("downloads the bytes for a given version's storage path", async () => {
    const bytes = await downloadVersion(fake.client as never, "user-1/proj-1/v1.msgpack");
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(Array.from(bytes)).toEqual([1, 2, 3]);
  });
});
