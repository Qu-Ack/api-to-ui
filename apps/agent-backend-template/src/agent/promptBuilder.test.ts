import { describe, expect, it } from "vitest";
import { buildPrompt } from "./promptBuilder.js";
import type { AgentRequest } from "./types.js";
import type { ToolSetArtifact } from "../types.js";

function makeArtifact(overrides: Partial<ToolSetArtifact["model"]> = {}): ToolSetArtifact {
  return {
    formatVersion: 1,
    projectId: "proj_1",
    version: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    model: {
      provider: "openai",
      modelId: "gpt-4o",
      temperature: 0.2,
      systemPrompt: "You are a helpful assistant for Acme's API.",
      ...overrides,
    },
    tools: [],
  };
}

function makeRequest(overrides: Partial<AgentRequest> = {}): AgentRequest {
  return {
    sessionId: "session_1",
    chatHistory: [],
    screenContext: undefined,
    userQuery: "What's the weather today?",
    ...overrides,
  };
}

describe("buildPrompt", () => {
  it("uses the artifact's systemPrompt as the base system message", () => {
    const { system } = buildPrompt(makeArtifact(), makeRequest());

    expect(system).toContain("You are a helpful assistant for Acme's API.");
  });

  it("falls back to a sensible default system prompt when the artifact has none", () => {
    const { system } = buildPrompt(makeArtifact({ systemPrompt: undefined }), makeRequest());

    expect(system.length).toBeGreaterThan(0);
    expect(system).toMatch(/tool/i);
  });

  it("always appends tool-usage guidance about not guessing optional filter parameters, even with a custom systemPrompt", () => {
    const { system } = buildPrompt(makeArtifact(), makeRequest());

    expect(system).toMatch(/optional/i);
    expect(system).toMatch(/filter/i);
  });

  it("embeds the screenContext as a serialized block when present", () => {
    const { system } = buildPrompt(
      makeArtifact(),
      makeRequest({ screenContext: { layoutId: "grid-2x2", slots: [{ id: "a", component: "Table" }] } })
    );

    expect(system).toContain("grid-2x2");
    expect(system).toContain("Table");
  });

  it("omits any screenContext section when screenContext is undefined", () => {
    const withContext = buildPrompt(makeArtifact(), makeRequest({ screenContext: { foo: "bar" } })).system;
    const withoutContext = buildPrompt(makeArtifact(), makeRequest({ screenContext: undefined })).system;

    expect(withoutContext.length).toBeLessThan(withContext.length);
    expect(withoutContext).not.toContain("foo");
  });

  it("passes chatHistory through unchanged and appends the userQuery as a final user message", () => {
    const { messages } = buildPrompt(
      makeArtifact(),
      makeRequest({
        chatHistory: [
          { role: "user", content: "hi" },
          { role: "assistant", content: "hello, how can I help?" },
        ],
        userQuery: "list my todos",
      })
    );

    expect(messages).toEqual([
      { role: "user", content: "hi" },
      { role: "assistant", content: "hello, how can I help?" },
      { role: "user", content: "list my todos" },
    ]);
  });

  it("does not mutate the request's chatHistory array", () => {
    const chatHistory = [{ role: "user" as const, content: "hi" }];
    const request = makeRequest({ chatHistory });

    buildPrompt(makeArtifact(), request);

    expect(chatHistory).toEqual([{ role: "user", content: "hi" }]);
  });
});
