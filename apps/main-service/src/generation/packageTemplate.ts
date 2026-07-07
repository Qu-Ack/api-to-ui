import AdmZip from "adm-zip";

export interface EnvVar {
  key: string;
  value: string;
  comment?: string;
}

/** Renders a .env file's contents from key/value pairs, one blank line apart. */
export function buildEnvFileContents(vars: EnvVar[]): string {
  return (
    vars
      .map((v) => (v.comment ? `# ${v.comment}\n${v.key}=${v.value}` : `${v.key}=${v.value}`))
      .join("\n") + "\n"
  );
}

const EXCLUDED_TOP_LEVEL_ENTRIES = new Set(["node_modules", "dist", ".git", ".env"]);

/**
 * Zips a template source directory into an in-memory buffer, excluding
 * node_modules/dist/.git and any existing .env, then injects a
 * project-specific .env with the given contents. Reads the real source tree
 * directly (assumes apps/main-service is deployed alongside a full monorepo
 * checkout) rather than a pre-built snapshot.
 */
export function packageTemplate(sourceDir: string, envFileContents: string): Buffer {
  const zip = new AdmZip();

  zip.addLocalFolder(sourceDir, undefined, (entryPath) => {
    const topLevelSegment = entryPath.split("/")[0];
    return !EXCLUDED_TOP_LEVEL_ENTRIES.has(topLevelSegment);
  });

  zip.addFile(".env", Buffer.from(envFileContents, "utf-8"));

  return zip.toBuffer();
}
