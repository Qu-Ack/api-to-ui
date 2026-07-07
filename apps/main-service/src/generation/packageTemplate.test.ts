import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AdmZip from "adm-zip";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildEnvFileContents, packageTemplate } from "./packageTemplate.js";

describe("buildEnvFileContents", () => {
  it("renders KEY=value lines with a trailing newline", () => {
    const contents = buildEnvFileContents([
      { key: "FOO", value: "bar" },
      { key: "BAZ", value: "qux" },
    ]);

    expect(contents).toBe("FOO=bar\nBAZ=qux\n");
  });

  it("prefixes an entry with a comment line when provided", () => {
    const contents = buildEnvFileContents([{ key: "FOO", value: "bar", comment: "explains FOO" }]);

    expect(contents).toBe("# explains FOO\nFOO=bar\n");
  });
});

describe("packageTemplate", () => {
  let sourceDir: string;

  beforeEach(() => {
    sourceDir = mkdtempSync(join(tmpdir(), "template-fixture-"));
    writeFileSync(join(sourceDir, "package.json"), '{"name":"fixture"}');
    writeFileSync(join(sourceDir, "README.md"), "# fixture");
    mkdirSync(join(sourceDir, "src"));
    writeFileSync(join(sourceDir, "src", "index.ts"), "console.log('hi');");
    mkdirSync(join(sourceDir, "node_modules", "some-dep"), { recursive: true });
    writeFileSync(join(sourceDir, "node_modules", "some-dep", "index.js"), "module.exports = {};");
    mkdirSync(join(sourceDir, "dist"));
    writeFileSync(join(sourceDir, "dist", "index.js"), "compiled output");
    mkdirSync(join(sourceDir, ".git"));
    writeFileSync(join(sourceDir, ".git", "HEAD"), "ref: refs/heads/main");
    writeFileSync(join(sourceDir, ".env"), "SHOULD_NOT_BE_INCLUDED=1");
  });

  afterEach(() => {
    rmSync(sourceDir, { recursive: true, force: true });
  });

  it("includes real source files from the template directory", () => {
    const buffer = packageTemplate(sourceDir, "INJECTED=1\n");
    const zip = new AdmZip(buffer);
    const names = zip.getEntries().map((e) => e.entryName);

    expect(names).toContain("package.json");
    expect(names).toContain("README.md");
    expect(names).toContain("src/index.ts");
  });

  it("excludes node_modules, dist, and .git", () => {
    const buffer = packageTemplate(sourceDir, "INJECTED=1\n");
    const zip = new AdmZip(buffer);
    const names = zip.getEntries().map((e) => e.entryName);

    expect(names.some((n) => n.startsWith("node_modules/"))).toBe(false);
    expect(names.some((n) => n.startsWith("dist/"))).toBe(false);
    expect(names.some((n) => n.startsWith(".git/"))).toBe(false);
  });

  it("injects the given .env contents, overriding any existing .env in the source directory", () => {
    const buffer = packageTemplate(sourceDir, "INJECTED=1\n");
    const zip = new AdmZip(buffer);
    const envEntry = zip.getEntry(".env");

    expect(envEntry).not.toBeNull();
    expect(envEntry!.getData().toString("utf-8")).toBe("INJECTED=1\n");
    expect(zip.getEntries().filter((e) => e.entryName === ".env")).toHaveLength(1);
  });
});
