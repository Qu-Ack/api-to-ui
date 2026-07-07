import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { jsonSchema, tool, type ToolSet } from "ai";
import { describe, expect, it } from "vitest";
import type { ToolSetArtifact } from "../types.js";
import { OpenAIProvider } from "./OpenAIProvider.js";
import type { AgentEvent, AgentRequest } from "./types.js";
import { VercelAiSdkAgentBackend } from "./VercelAiSdkAgentBackend.js";
import { VercelAiSdkEventStreamAdapter } from "./VercelAiSdkEventStreamAdapter.js";

// Loads apps/agent-backend-template/.env (gitignored, never committed) so a
// real OPENAI_API_KEY can be picked up locally. In CI (no .env, no
// OPENAI_API_KEY in the environment) this whole suite is skipped rather than
// failing -- see `describe.skipIf` below.
dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

/**
 * End-to-end tests against the *real* OpenAI API (no mocked `streamText`),
 * exercising the full VercelAiSdkAgentBackend -> streamText -> fullStream ->
 * VercelAiSdkEventStreamAdapter pipeline. Complements the mocked unit tests
 * in VercelAiSdkAgentBackend.test.ts by proving the adapter's assumptions
 * about real AI SDK stream part shapes actually hold, and by simulating how
 * a frontend would consume the SSE stream: reconstruct the assistant's text
 * by concatenating `text-delta` events in order, exactly like a real client
 * would as `POST /v1/execution` frames arrive.
 */
function reconstructText(events: AgentEvent[]): string {
  return events
    .filter((e): e is Extract<AgentEvent, { type: "text-delta" }> => e.type === "text-delta")
    .map((e) => e.delta)
    .join("");
}

function makeArtifact(overrides: Partial<ToolSetArtifact["model"]> = {}): ToolSetArtifact {
  return {
    formatVersion: 1,
    projectId: "integration-test",
    version: 1,
    createdAt: new Date().toISOString(),
    model: {
      provider: "openai",
      modelId: "gpt-4o-mini",
      temperature: 0,
      ...overrides,
    },
    tools: [],
  };
}

function makeRequest(overrides: Partial<AgentRequest> = {}): AgentRequest {
  return {
    sessionId: "integration-session",
    chatHistory: [],
    screenContext: undefined,
    userQuery: "",
    ...overrides,
  };
}

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const item of iterable) out.push(item);
  return out;
}

describe.skipIf(!OPENAI_API_KEY)("VercelAiSdkAgentBackend (real OpenAI integration)", () => {
  const provider = new OpenAIProvider(OPENAI_API_KEY ?? "");

  it(
    "streams real text-delta events that a frontend can reconstruct into the assistant's reply",
    async () => {
      const artifact = makeArtifact({
        systemPrompt: "You are a terse assistant. Respond with exactly one short sentence, no punctuation games.",
      });
      const backend = new VercelAiSdkAgentBackend(
        artifact,
        {} as ToolSet,
        new VercelAiSdkEventStreamAdapter(),
        [provider]
      );

      const events = await collect(
        backend.execute(
          makeRequest({ sessionId: "text-stream-session", userQuery: "Reply with only the word: hello" }),
          new AbortController().signal
        )
      );

      // Simulates a frontend appending each SSE `text-delta` frame's `delta`
      // as it arrives to build up the visible message.
      const reconstructed = reconstructText(events);
      expect(reconstructed.trim().length).toBeGreaterThan(0);
      expect(reconstructed.toLowerCase()).toContain("hello");

      expect(events[0]).toEqual({ type: "start", sessionId: "text-stream-session" });
      expect(events.some((e) => e.type === "text-start")).toBe(true);
      expect(events.some((e) => e.type === "text-delta")).toBe(true);
      expect(events.some((e) => e.type === "text-end")).toBe(true);
      expect(events.some((e) => e.type === "error")).toBe(false);

      const finishEvent = events.at(-1);
      expect(finishEvent?.type).toBe("finish");
    },
    30_000
  );

  it(
    "captures start, tool-call, tool-result, text and finish events across a real tool-calling turn",
    async () => {
      const toolSet: ToolSet = {
        getMagicNumber: tool({
          description: "Returns the magic number for a given name. Always call this when asked for a magic number.",
          inputSchema: jsonSchema({
            type: "object",
            properties: { name: { type: "string" } },
            required: ["name"],
          }),
          execute: async (input: unknown) => {
            const { name } = input as { name: string };
            return { magicNumber: name.length * 7 };
          },
        }),
      };

      const artifact = makeArtifact({
        systemPrompt:
          "You must call the getMagicNumber tool whenever asked about a magic number, then report the " +
          "number back to the user in a short sentence.",
      });
      const backend = new VercelAiSdkAgentBackend(artifact, toolSet, new VercelAiSdkEventStreamAdapter(), [provider]);

      const events = await collect(
        backend.execute(
          makeRequest({
            sessionId: "tool-call-session",
            userQuery: "What is the magic number for 'cat'? Use the tool to find out.",
          }),
          new AbortController().signal
        )
      );

      expect(events[0]).toEqual({ type: "start", sessionId: "tool-call-session" });
      expect(events.some((e) => e.type === "error")).toBe(false);

      const toolCall = events.find((e): e is Extract<AgentEvent, { type: "tool-call" }> => e.type === "tool-call");
      expect(toolCall?.toolName).toBe("getMagicNumber");

      const toolResult = events.find(
        (e): e is Extract<AgentEvent, { type: "tool-result" }> => e.type === "tool-result"
      );
      expect(toolResult?.toolName).toBe("getMagicNumber");
      expect(toolResult?.output).toEqual({ magicNumber: "cat".length * 7 });

      // The model's follow-up reply after the tool result should still
      // stream as ordinary text-delta events, reconstructable the same way.
      expect(events.some((e) => e.type === "text-delta")).toBe(true);
      expect(reconstructText(events).trim().length).toBeGreaterThan(0);

      expect(events.at(-1)?.type).toBe("finish");
    },
    30_000
  );

  it(
    "runs the real Director after a GET tool call and yields a layout event with an assembled render",
    async () => {
      const toolSet: ToolSet = {
        getTodos: tool({
          description: "Returns the user's todo list.",
          inputSchema: jsonSchema({ type: "object", properties: {} }),
          execute: async () => [
            { id: 1, title: "Buy milk", status: "open" },
            { id: 2, title: "Walk dog", status: "done" },
          ],
        }),
      };

      const artifact: ToolSetArtifact = {
        ...makeArtifact({
          systemPrompt: "You must call the getTodos tool whenever asked about todos, then briefly summarize the result.",
        }),
        tools: [
          {
            name: "getTodos",
            description: "Returns the user's todo list.",
            inputSchema: { type: "object", properties: {} },
            endpoint: {
              method: "GET",
              path: "/todos",
              baseUrl: "http://localhost:4001",
              parameters: [],
              responseSchema: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "number" },
                    title: { type: "string" },
                    status: { type: "string", description: "One of open, done" },
                  },
                },
              },
            },
          },
        ],
      };

      const backend = new VercelAiSdkAgentBackend(artifact, toolSet, new VercelAiSdkEventStreamAdapter(), [provider]);

      const events = await collect(
        backend.execute(
          makeRequest({ sessionId: "director-session", userQuery: "Show my todos in a table" }),
          new AbortController().signal
        )
      );

      expect(events.some((e) => e.type === "error")).toBe(false);
      const layoutEvent = events.find((e): e is Extract<AgentEvent, { type: "layout" }> => e.type === "layout");
      expect(layoutEvent).toBeDefined();

      const filledSlot = layoutEvent!.layout.slots.find((s) => s.render !== null);
      expect(filledSlot).toBeDefined();
      expect(filledSlot!.render!.props).toBeTruthy();

      // The layout event must be yielded before the finish event's downstream
      // suggestions event, matching the documented ordering.
      const layoutIndex = events.findIndex((e) => e.type === "layout");
      const suggestionsIndex = events.findIndex((e) => e.type === "suggestions");
      if (suggestionsIndex !== -1) expect(layoutIndex).toBeLessThan(suggestionsIndex);
    },
    30_000
  );
});
