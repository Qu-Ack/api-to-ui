import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseOpenAPISpec, type EndpointDef } from "@api-to-ui/shared";
import type { SpecSource } from "./types.js";

function looksLikeJson(content: string): boolean {
  try {
    JSON.parse(content);
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves a SpecSource (a URL to fetch, or raw uploaded spec text) into
 * EndpointDef[]. `parseOpenAPISpec` (from @api-to-ui/shared) accepts a
 * file path or URL — for inline content we write it to a temp file first so
 * we can reuse the exact same, already-tested parsing path rather than
 * duplicating format-detection logic.
 */
export async function loadEndpointsFromSpecSource(source: SpecSource): Promise<EndpointDef[]> {
  if (source.type === "url") {
    return parseOpenAPISpec(source.url);
  }

  const dir = await mkdtemp(join(tmpdir(), "api-to-ui-spec-"));
  const extension = looksLikeJson(source.content) ? "json" : "yaml";
  const specPath = join(dir, `spec.${extension}`);

  try {
    await writeFile(specPath, source.content, "utf-8");
    return await parseOpenAPISpec(specPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
