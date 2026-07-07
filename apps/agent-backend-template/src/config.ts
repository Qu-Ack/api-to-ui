export interface AgentBackendConfig {
  /** Base URL of main-service, used to request a signed URL for this
   * deployment's toolset artifact — see SupabaseObjectStoreFetcher. */
  mainServiceUrl: string;
  /** Project-scoped API key issued by main-service (never a Supabase
   * credential — this deployment holds no Supabase session at all). */
  mainServiceApiKey: string;
  /** API key for the OpenAIProvider used by VercelAiSdkAgentBackend. */
  openaiApiKey: string;
  /** Which toolset version to serve — omit to use main-service's current latest. */
  toolsetVersion: number | undefined;
  port: number;
  /** Access-Control-Allow-Origin for POST /v1/execution — the deployed
   * frontend-template (e.g. on GitHub Pages) is a different origin, so this
   * has to be an explicit allowlist entry (or "*" by default) rather than
   * assuming same-origin. */
  corsAllowedOrigin: string;
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/**
 * This deployment is fixed to exactly one project (identified implicitly by
 * its API key) and optionally one version, configured entirely via env vars
 * at boot — there is no in-request way to change either.
 */
export function loadConfig(): AgentBackendConfig {
  return {
    mainServiceUrl: requiredEnv("MAIN_SERVICE_URL"),
    mainServiceApiKey: requiredEnv("MAIN_SERVICE_API_KEY"),
    openaiApiKey: requiredEnv("OPENAI_API_KEY"),
    toolsetVersion: process.env.TOOLSET_VERSION !== undefined ? Number(process.env.TOOLSET_VERSION) : undefined,
    port: Number(process.env.PORT ?? 3000),
    corsAllowedOrigin: process.env.CORS_ALLOWED_ORIGIN ?? "*",
  };
}
