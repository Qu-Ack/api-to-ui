import "dotenv/config";
import { loadConfig } from "./config.js";
import { SupabaseObjectStoreFetcher } from "./stateFetcher/SupabaseObjectStoreFetcher.js";
import { RestAgentServer } from "./server/RestAgentServer.js";

/* c8 ignore start -- process bootstrap, not exercised in unit tests (see
   RestAgentServer.test.ts / config.test.ts / SupabaseObjectStoreFetcher.test.ts
   for the units this wires together). */
if (process.env.NODE_ENV !== "test") {
  const config = loadConfig();

  const fetcher = new SupabaseObjectStoreFetcher({
    mainServiceUrl: config.mainServiceUrl,
    apiKey: config.mainServiceApiKey,
    version: config.toolsetVersion,
  });

  const server = new RestAgentServer(fetcher, { port: config.port });

  server
    .start()
    .then(() => {
      console.log(`[agent-backend-template] listening on :${config.port}`);
    })
    .catch((err) => {
      console.error("[agent-backend-template] failed to start:", err);
      process.exit(1);
    });

  process.on("SIGTERM", () => void server.stop().then(() => process.exit(0)));
  process.on("SIGINT", () => void server.stop().then(() => process.exit(0)));
}
/* c8 ignore stop */
