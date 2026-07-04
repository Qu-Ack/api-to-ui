import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

const REQUIRED_ENV = {
  MAIN_SERVICE_URL: "https://main.example.com",
  MAIN_SERVICE_API_KEY: "sk_test123",
  OPENAI_API_KEY: "sk-openai-test",
};

const ENV_KEYS = [...Object.keys(REQUIRED_ENV), "TOOLSET_VERSION", "PORT"];

describe("loadConfig", () => {
  let originalEnv: Record<string, string | undefined>;

  beforeEach(() => {
    originalEnv = {};
    for (const key of ENV_KEYS) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    }
  });

  it("loads all required env vars and applies defaults for optional ones", () => {
    Object.assign(process.env, REQUIRED_ENV);

    const config = loadConfig();

    expect(config).toEqual({
      mainServiceUrl: "https://main.example.com",
      mainServiceApiKey: "sk_test123",
      openaiApiKey: "sk-openai-test",
      toolsetVersion: undefined,
      port: 3000,
    });
  });

  it("respects TOOLSET_VERSION and PORT overrides", () => {
    Object.assign(process.env, REQUIRED_ENV, { TOOLSET_VERSION: "5", PORT: "8080" });

    const config = loadConfig();

    expect(config.toolsetVersion).toBe(5);
    expect(config.port).toBe(8080);
  });

  it.each(Object.keys(REQUIRED_ENV))("throws a descriptive error when %s is missing", (missingKey) => {
    Object.assign(process.env, REQUIRED_ENV);
    delete process.env[missingKey];

    expect(() => loadConfig()).toThrow(missingKey);
  });
});
