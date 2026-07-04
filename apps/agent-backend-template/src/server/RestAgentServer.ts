import type { Server } from "node:http";
import express, { type Express } from "express";
import type { ToolSet } from "ai";
import type { AgentStateFetcher } from "../stateFetcher/AgentStateFetcher.js";
import { toolSetArtifactToToolSet } from "../toolset/toToolSet.js";
import type { AgentServer } from "./AgentServer.js";

export interface RestAgentServerOptions {
  port: number;
}

/**
 * REST implementation of AgentServer. At this stage (chat endpoints and the
 * agent loop are out of scope), its job is limited to proving the
 * AgentStateFetcher -> toolSetArtifactToToolSet wiring works end to end:
 * `start()` fetches this deployment's artifact and builds the ToolSet once
 * (a long-running process, not per-request), and `GET /health` reports
 * whether that succeeded, along with the loaded tool names.
 */
export class RestAgentServer implements AgentServer {
  readonly app: Express = express();
  private httpServer: Server | undefined;
  private toolSet: ToolSet | null = null;

  constructor(
    private readonly fetcher: AgentStateFetcher,
    private readonly options: RestAgentServerOptions
  ) {
    this.app.get("/health", (_req, res) => {
      if (!this.toolSet) {
        res.status(503).json({ status: "starting" });
        return;
      }
      res.status(200).json({ status: "ok", tools: Object.keys(this.toolSet) });
    });
  }

  async start(): Promise<void> {
    const artifact = await this.fetcher.fetch();
    this.toolSet = toolSetArtifactToToolSet(artifact);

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
