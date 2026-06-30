/**
 * Multi-tenant agent worker — used when deployed on Railway for the SaaS platform.
 *
 * Unlike server/index.ts (which loads one spec at startup and keeps one Agent
 * in memory), this worker is stateless: each request carries a workspace ID,
 * loads its config + session state from Supabase, runs one agent turn, then
 * writes the updated state back. No in-process state survives between requests.
 *
 * Environment variables required:
 *   OPENAI_API_KEY       — platform key (used when workspace has no custom key)
 *   SUPABASE_URL         — Supabase project URL
 *   SUPABASE_SERVICE_KEY — Supabase service-role key (bypasses RLS)
 *   WORKER_SECRET        — shared secret checked in Authorization header
 *   PORT                 — optional, defaults to 3002
 */

import "dotenv/config";
import express, { type Request, type Response } from "express";
import { createClient } from "@supabase/supabase-js";
import { parseOpenAPISpec } from "../parser/openapi.js";
import { ToolRegistry } from "../registry/toolRegistry.js";
import { Agent } from "../agent/agent.js";
import type { ActiveLayout, LayoutSlotState } from "../types.js";
import type OpenAI from "openai";

const app = express();
app.use(express.json({ limit: "2mb" }));

// ── Supabase client (service role — only runs server-side on Railway) ─────────

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!
);

// ── Auth middleware ───────────────────────────────────────────────────────────

function requireWorkerAuth(req: Request, res: Response, next: () => void) {
  const secret = process.env.WORKER_SECRET;
  if (!secret) { next(); return; }  // no secret configured → open (dev only)
  const auth = req.headers.authorization ?? "";
  if (auth !== `Bearer ${secret}`) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface WorkspaceRow {
  id: string;
  name: string;
  spec_url: string;
  model: string;
  status: string;
}

interface SessionRow {
  id: string;
  workspace_id: string;
  active_layout: ActiveLayout | null;
  layout_source_requests: unknown[] | null;
}

// ── POST /parse — validate a spec and mark workspace ready/error ──────────────

app.post("/parse", requireWorkerAuth, async (req: Request, res: Response) => {
  const { workspaceId, specUrl } = req.body as {
    workspaceId?: string;
    specUrl?: string;
  };
  if (!workspaceId || !specUrl) {
    res.status(400).json({ error: "workspaceId and specUrl are required" });
    return;
  }

  try {
    const endpoints = await parseOpenAPISpec(specUrl);
    await supabase.from("workspaces").update({ status: "ready" }).eq("id", workspaceId);
    res.json({ ok: true, endpointCount: endpoints.length });
  } catch (err) {
    const msg = (err as Error).message;
    await supabase.from("workspaces").update({
      status: "error",
      error_message: msg,
    }).eq("id", workspaceId);
    res.json({ ok: false, error: msg });
  }
});

// ── POST /chat ────────────────────────────────────────────────────────────────

app.post("/chat", requireWorkerAuth, async (req: Request, res: Response) => {
  const { workspaceId, sessionId, message } = req.body as {
    workspaceId?: string;
    sessionId?: string;
    message?: string;
  };

  if (!workspaceId || !sessionId || !message) {
    res.status(400).json({ error: "workspaceId, sessionId, and message are required" });
    return;
  }

  // ── 1. Load workspace config ──────────────────────────────────────────────

  const { data: workspace, error: wsErr } = await supabase
    .from("workspaces")
    .select("id, name, spec_url, model, status")
    .eq("id", workspaceId)
    .single<WorkspaceRow>();

  if (wsErr || !workspace) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  if (workspace.status !== "ready") {
    res.status(409).json({ error: `Workspace is not ready (status: ${workspace.status})` });
    return;
  }

  // ── 2. Resolve API key (Supabase Vault or platform key) ───────────────────

  const platformKey = process.env.OPENAI_API_KEY!;
  let apiKey = platformKey;

  const { data: vaultRow } = await supabase
    .from("workspace_secrets")
    .select("secret_id")
    .eq("workspace_id", workspaceId)
    .maybeSingle<{ secret_id: string }>();

  if (vaultRow?.secret_id) {
    const { data: secret } = await supabase
      .rpc("get_secret", { secret_id: vaultRow.secret_id })
      .single<{ decrypted_secret: string }>();
    if (secret?.decrypted_secret) apiKey = secret.decrypted_secret;
  }

  // ── 3. Load session (history + layout) ───────────────────────────────────

  const { data: session } = await supabase
    .from("sessions")
    .select("id, workspace_id, active_layout, layout_source_requests")
    .eq("id", sessionId)
    .maybeSingle<SessionRow>();

  let history: OpenAI.ChatCompletionMessageParam[] = [];

  if (session) {
    const { data: messages } = await supabase
      .from("messages")
      .select("role, content")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true })
      .returns<{ role: string; content: string }[]>();

    history = (messages ?? []).map((m: { role: string; content: string }) => ({
      role: m.role,
      content: m.content,
    })) as OpenAI.ChatCompletionMessageParam[];
  }

  // ── 4. Parse spec and instantiate Agent ───────────────────────────────────

  let endpoints;
  try {
    endpoints = await parseOpenAPISpec(workspace.spec_url);
  } catch (err) {
    res.status(500).json({ error: `Failed to parse spec: ${(err as Error).message}` });
    return;
  }

  const registry = new ToolRegistry(endpoints);
  const agent = new Agent({
    apiKey,
    registry,
    model: workspace.model || "gpt-4o",
    history,
    activeLayout: session?.active_layout ?? undefined,
    layoutSourceRequests: (session?.layout_source_requests ?? []) as never,
  });

  // ── 5. Run the agent turn ─────────────────────────────────────────────────

  let result;
  try {
    result = await agent.chat(message);
  } catch (err) {
    console.error("[Worker] Agent error:", err);
    res.status(500).json({ error: (err as Error).message });
    return;
  }

  // ── 6. Persist updated state ──────────────────────────────────────────────

  // Upsert session layout
  await supabase.from("sessions").upsert({
    id: sessionId,
    workspace_id: workspaceId,
    active_layout: result.updatedLayout,
    layout_source_requests: result.updatedSourceRequests,
    updated_at: new Date().toISOString(),
  });

  // Append the new user + assistant messages (only new ones)
  const existingCount = history.length;
  const newMessages = result.updatedHistory.slice(existingCount);
  if (newMessages.length > 0) {
    await supabase.from("messages").insert(
      newMessages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => ({
          session_id: sessionId,
          role: m.role,
          content: typeof m.content === "string" ? m.content : JSON.stringify(m.content),
        }))
    );
  }

  res.json({
    text: result.text,
    activeLayout: result.activeLayout,
    mutatedResources: result.mutatedResources,
  });
});

// ── POST /refresh ─────────────────────────────────────────────────────────────

app.post("/refresh", requireWorkerAuth, async (req: Request, res: Response) => {
  const { workspaceId, sessionId } = req.body as {
    workspaceId?: string;
    sessionId?: string;
  };
  if (!workspaceId || !sessionId) {
    res.status(400).json({ error: "workspaceId and sessionId are required" });
    return;
  }

  const { data: session } = await supabase
    .from("sessions")
    .select("active_layout")
    .eq("id", sessionId)
    .maybeSingle<{ active_layout: ActiveLayout | null }>();

  if (!session?.active_layout) {
    res.json({ activeLayout: null });
    return;
  }

  const { data: workspace } = await supabase
    .from("workspaces")
    .select("spec_url")
    .eq("id", workspaceId)
    .single<{ spec_url: string }>();

  if (!workspace) { res.status(404).json({ error: "Workspace not found" }); return; }

  const endpoints = await parseOpenAPISpec(workspace.spec_url);
  const registry = new ToolRegistry(endpoints);

  // Import refreshSlot directly — no LLM needed
  const { refreshSlot } = await import("../renderer/slotRefresher.js");
  const layout = session.active_layout;
  const occupied = layout.slots.filter((s) => s.dataState !== null);
  const refreshed = await Promise.all(occupied.map((s) => refreshSlot(s, registry)));

  const byId = new Map(refreshed.map((r) => [r.slot.slotId, r.slot]));
  const updatedLayout: ActiveLayout = {
    ...layout,
    slots: layout.slots.map((s: LayoutSlotState) => byId.get(s.slotId) ?? s),
  };

  await supabase.from("sessions").update({
    active_layout: updatedLayout,
    updated_at: new Date().toISOString(),
  }).eq("id", sessionId);

  res.json({ activeLayout: updatedLayout });
});

// ── POST /layout ─────────────────────────────────────────────────────────────

app.post("/layout", requireWorkerAuth, async (req: Request, res: Response) => {
  const { workspaceId, sessionId, layoutId } = req.body as {
    workspaceId?: string;
    sessionId?: string;
    layoutId?: string;
  };
  if (!workspaceId || !sessionId || !layoutId) {
    res.status(400).json({ error: "workspaceId, sessionId, and layoutId are required" });
    return;
  }

  const { data: session } = await supabase
    .from("sessions")
    .select("active_layout, layout_source_requests")
    .eq("id", sessionId)
    .maybeSingle<{ active_layout: ActiveLayout | null; layout_source_requests: unknown[] | null }>();

  if (!session?.active_layout) {
    res.json({ activeLayout: null });
    return;
  }

  const { data: workspace } = await supabase
    .from("workspaces")
    .select("spec_url, model")
    .eq("id", workspaceId)
    .single<{ spec_url: string; model: string }>();

  if (!workspace) { res.status(404).json({ error: "Workspace not found" }); return; }

  const endpoints = await parseOpenAPISpec(workspace.spec_url);
  const registry = new ToolRegistry(endpoints);
  const agent = new Agent({
    apiKey: process.env.OPENAI_API_KEY!,
    registry,
    model: workspace.model,
    activeLayout: session.active_layout,
    layoutSourceRequests: (session.layout_source_requests ?? []) as never,
  });

  const updatedLayout = agent.switchLayout(layoutId as import("../types.js").LayoutId);

  await supabase.from("sessions").update({
    active_layout: updatedLayout,
    updated_at: new Date().toISOString(),
  }).eq("id", sessionId);

  res.json({ activeLayout: updatedLayout });
});

// ── POST /reset ───────────────────────────────────────────────────────────────

app.post("/reset", requireWorkerAuth, async (req: Request, res: Response) => {
  const { sessionId } = req.body as { sessionId?: string };
  if (!sessionId) { res.status(400).json({ error: "sessionId is required" }); return; }

  // Delete all messages for this session, null out layout
  await supabase.from("messages").delete().eq("session_id", sessionId);
  await supabase.from("sessions").update({
    active_layout: null,
    layout_source_requests: null,
    updated_at: new Date().toISOString(),
  }).eq("id", sessionId);

  res.json({ ok: true });
});

// ── Start ─────────────────────────────────────────────────────────────────────

const PORT = Number(process.env.PORT ?? 3002);
app.listen(PORT, () => {
  console.log(`Agent worker running at http://localhost:${PORT}`);
});
