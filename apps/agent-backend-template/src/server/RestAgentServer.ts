import type { Server } from "node:http";
import express, { type Express, type Request, type Response } from "express";
import type { ToolSet } from "ai";
import type { AgentBackend, AgentChatMessage, AgentRequest } from "../agent/types.js";
import type { AgentStateFetcher } from "../stateFetcher/AgentStateFetcher.js";
import { toolSetArtifactToToolSet } from "../toolset/toToolSet.js";
import type { ToolSetArtifact } from "../types.js";
import type { AgentServer } from "./AgentServer.js";

export interface RestAgentServerOptions {
  port: number;
  /** Access-Control-Allow-Origin for every response. Defaults to "*". The
   * deployed frontend-template (e.g. on GitHub Pages) calls this server
   * cross-origin, so CORS has to be explicit rather than same-origin. */
  corsAllowedOrigin?: string;
}

/**
 * Builds the concrete AgentBackend once this deployment's artifact/ToolSet
 * are available at boot. Kept as an injected factory (rather than
 * RestAgentServer constructing a VercelAiSdkAgentBackend itself) so this
 * transport layer never depends on a specific AgentBackend implementation or
 * LLMProvider wiring -- that's index.ts's job.
 */
export type AgentBackendFactory = (artifact: ToolSetArtifact, toolSet: ToolSet) => AgentBackend;

function isValidChatHistory(value: unknown): value is AgentChatMessage[] {
  return (
    Array.isArray(value) &&
    value.every(
      (m) =>
        m !== null &&
        typeof m === "object" &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string"
    )
  );
}

function parseAgentRequest(body: unknown): AgentRequest | undefined {
  if (body === null || typeof body !== "object") return undefined;
  const { sessionId, userQuery, chatHistory, screenContext } = body as Record<string, unknown>;

  if (typeof sessionId !== "string" || sessionId.length === 0) return undefined;
  if (typeof userQuery !== "string" || userQuery.length === 0) return undefined;
  if (chatHistory !== undefined && !isValidChatHistory(chatHistory)) return undefined;
  if (screenContext !== undefined && (screenContext === null || typeof screenContext !== "object")) return undefined;

  return {
    sessionId,
    userQuery,
    chatHistory: (chatHistory as AgentChatMessage[] | undefined) ?? [],
    screenContext: screenContext as AgentRequest["screenContext"],
  };
}

/**
 * REST implementation of AgentServer. `start()` fetches this deployment's
 * artifact and builds the ToolSet + AgentBackend once (a long-running
 * process, not per-request). `GET /health` reports readiness, and
 * `POST /v1/execution` streams an AgentBackend execution back as
 * Server-Sent Events.
 */
export class RestAgentServer implements AgentServer {
  readonly app: Express = express();
  private httpServer: Server | undefined;
  private toolSet: ToolSet | null = null;
  private agentBackend: AgentBackend | null = null;

  constructor(
    private readonly fetcher: AgentStateFetcher,
    private readonly createAgentBackend: AgentBackendFactory,
    private readonly options: RestAgentServerOptions
  ) {
    const corsAllowedOrigin = this.options.corsAllowedOrigin ?? "*";

    this.app.use((req, res, next) => {
      res.setHeader("Access-Control-Allow-Origin", corsAllowedOrigin);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
      }
      next();
    });
    this.app.use(express.json());

    this.app.get("/health", (_req, res) => {
      if (!this.toolSet) {
        res.status(503).json({ status: "starting" });
        return;
      }
      res.status(200).json({ status: "ok", tools: Object.keys(this.toolSet) });
    });

    this.app.post("/v1/execution", (req, res) => {
      void this.handleExecution(req, res);
    });
  }

  private async handleExecution(req: Request, res: Response): Promise<void> {
    if (!this.agentBackend) {
      res.status(503).json({ error: "starting" });
      return;
    }

    const agentRequest = parseAgentRequest(req.body);
    if (!agentRequest) {
      res.status(400).json({ error: "sessionId and userQuery are required" });
      return;
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.flushHeaders();

    // Use res "close" (fires when the response socket actually disconnects),
    // not req "close" (fires as soon as express.json() finishes reading the
    // request body -- long before the client disconnects -- which would abort
    // every execution almost immediately after it starts).
    const controller = new AbortController();
    res.on("close", () => controller.abort());

    try {
      for await (const event of this.agentBackend.execute(agentRequest, controller.signal)) {
        // Not an XSS sink: Content-Type is text/event-stream (set above), never
        // text/html, so this is never parsed/rendered as HTML by a browser.
        // The payload is JSON.stringify'd (already escaped for its own format)
        // and framed as a standard SSE `data: ...\n\n` line, not raw HTML.
        res.write(`data: ${JSON.stringify(event)}\n\n`); // nosemgrep: javascript.express.security.audit.xss.direct-response-write.direct-response-write
      }
    } finally {
      res.end();
    }
  }

  async start(): Promise<void> {
    const artifact = await this.fetcher.fetch();
    this.toolSet = toolSetArtifactToToolSet(artifact);
    this.agentBackend = this.createAgentBackend(artifact, this.toolSet);

    await new Promise<void>((resolve) => {
      this.httpServer = this.app.listen(this.options.port, () => resolve());
    });
  }

  async stop(): Promise<void> {
    const server = this.httpServer;
    if (!server) return;

    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    this.httpServer = undefined;
  }
}
