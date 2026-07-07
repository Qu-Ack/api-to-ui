import AdmZip from "adm-zip";
import { describe, expect, it, vi } from "vitest";
import * as apiKeysService from "../apiKeys/apiKeysService.js";
import { generateAgentBackendZip, generateFrontendZip } from "./generateZip.js";

describe("generateAgentBackendZip", () => {
  it("mints a fresh project API key and zips apps/agent-backend-template with an injected .env", async () => {
    vi.spyOn(apiKeysService, "createApiKey").mockResolvedValue({
      id: "key-1",
      keyPrefix: "sk_abc",
      rawKey: "sk_abc.super-secret-raw-key",
    });
    const supabase = {} as never;

    const buffer = await generateAgentBackendZip(supabase, "proj-1", "https://main.example.com");

    expect(apiKeysService.createApiKey).toHaveBeenCalledWith(supabase, "proj-1");

    const zip = new AdmZip(buffer);
    const names = zip.getEntries().map((e) => e.entryName);
    expect(names).toContain("package.json");
    expect(names).toContain("src/agent/types.ts");
    expect(names.some((n) => n.startsWith("node_modules/"))).toBe(false);

    const envContents = zip.getEntry(".env")!.getData().toString("utf-8");
    expect(envContents).toContain("MAIN_SERVICE_URL=https://main.example.com");
    expect(envContents).toContain("MAIN_SERVICE_API_KEY=sk_abc.super-secret-raw-key");
    expect(envContents).toContain("OPENAI_API_KEY=");
  });

  it("mints a distinct API key on every call", async () => {
    vi.spyOn(apiKeysService, "createApiKey")
      .mockResolvedValueOnce({ id: "key-1", keyPrefix: "sk_a", rawKey: "sk_a.first" })
      .mockResolvedValueOnce({ id: "key-2", keyPrefix: "sk_b", rawKey: "sk_b.second" });
    const supabase = {} as never;

    const first = await generateAgentBackendZip(supabase, "proj-1", "https://main.example.com");
    const second = await generateAgentBackendZip(supabase, "proj-1", "https://main.example.com");

    const firstEnv = new AdmZip(first).getEntry(".env")!.getData().toString("utf-8");
    const secondEnv = new AdmZip(second).getEntry(".env")!.getData().toString("utf-8");
    expect(firstEnv).toContain("sk_a.first");
    expect(secondEnv).toContain("sk_b.second");
    expect(firstEnv).not.toBe(secondEnv);
  });
});

describe("generateFrontendZip", () => {
  it("zips apps/frontend-template with a blank VITE_AGENT_BACKEND_URL placeholder", () => {
    const buffer = generateFrontendZip();

    const zip = new AdmZip(buffer);
    const names = zip.getEntries().map((e) => e.entryName);
    expect(names).toContain("package.json");
    expect(names).toContain("src/App.tsx");
    expect(names.some((n) => n.startsWith("node_modules/"))).toBe(false);

    const envContents = zip.getEntry(".env")!.getData().toString("utf-8");
    expect(envContents).toContain("VITE_AGENT_BACKEND_URL=");
  });
});
