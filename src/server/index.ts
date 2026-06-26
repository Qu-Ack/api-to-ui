import "dotenv/config";
import express, { type Request, type Response } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseOpenAPISpec } from "../parser/openapi.js";
import { ToolRegistry } from "../registry/toolRegistry.js";
import { Agent } from "../agent/agent.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(): { specPath: string; port: number } {
  const args = process.argv.slice(2);
  const specIndex = args.indexOf("--spec");
  if (specIndex === -1 || !args[specIndex + 1]) {
    console.error("Usage: npx tsx src/server/index.ts --spec <path-to-openapi-spec> [--port 3001]");
    process.exit(1);
  }
  const portIndex = args.indexOf("--port");
  const port = portIndex !== -1 && args[portIndex + 1] ? Number(args[portIndex + 1]) : 3001;
  return { specPath: args[specIndex + 1], port };
}

async function main() {
  const { specPath, port } = parseArgs();

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error("Error: OPENAI_API_KEY is not set.");
    process.exit(1);
  }

  console.log(`Loading API spec: ${specPath}`);
  const endpoints = await parseOpenAPISpec(specPath);
  const registry = new ToolRegistry(endpoints);
  const agent = new Agent(apiKey, registry);

  console.log(`Loaded ${endpoints.length} endpoint(s):`);
  console.log(registry.summary());

  const app = express();
  app.use(express.json());

  const clientDist = path.resolve(__dirname, "../../client/dist");
  app.use(express.static(clientDist));

  app.post("/api/chat", async (req: Request, res: Response) => {
    const { message } = req.body as { message?: string };
    if (!message || typeof message !== "string" || !message.trim()) {
      res.status(400).json({ error: "message is required" });
      return;
    }
    try {
      const result = await agent.chat(message.trim());
      res.json(result);
    } catch (err) {
      console.error("Agent error:", err);
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post("/api/reset", (_req: Request, res: Response) => {
    agent.resetHistory();
    res.json({ ok: true });
  });

  app.post("/api/rerender", async (req: Request, res: Response) => {
    const { compositionName } = req.body as { compositionName?: string };
    if (!compositionName || typeof compositionName !== "string") {
      res.status(400).json({ error: "compositionName is required" });
      return;
    }
    try {
      const composed = await agent.rerender(compositionName);
      res.json({ composed });
    } catch (err) {
      console.error("Rerender error:", err);
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post("/api/refresh", async (req: Request, res: Response) => {
    const { compositionId } = req.body as { compositionId?: string };
    if (!compositionId || typeof compositionId !== "string") {
      res.status(400).json({ error: "compositionId is required" });
      return;
    }
    try {
      const composed = await agent.refresh(compositionId);
      res.json({ composed });
    } catch (err) {
      console.error("Refresh error:", err);
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get("/api/info", (_req: Request, res: Response) => {
    res.json({
      specPath,
      endpoints: endpoints.map((e) => ({
        operationId: e.operationId,
        method: e.method,
        path: e.path,
        summary: e.summary,
      })),
    });
  });

  app.use((_req: Request, res: Response) => {
    const indexPath = path.join(clientDist, "index.html");
    res.sendFile(indexPath, (err) => {
      if (err) res.status(404).send("Client not built. Run: cd client && npm run build");
    });
  });

  app.listen(port, () => {
    console.log(`\nServer running at http://localhost:${port}`);
    console.log(`Open http://localhost:${port} in your browser (after building the client)`);
    console.log(`Or run the Vite dev server: cd client && npm run dev\n`);
  });
}

main();
