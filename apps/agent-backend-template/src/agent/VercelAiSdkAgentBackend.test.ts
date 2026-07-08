import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ToolSet } from "ai";
import type { ToolSetArtifact } from "../types.js";
import type { LLMProvider } from "./LLMProvider.js";
import type { AgentEvent, AgentRequest } from "./types.js";
import type { VercelAiSdkStreamPart } from "./VercelAiSdkEventStreamAdapter.js";

const streamTextMock = vi.fn();
const generateObjectMock = vi.fn();

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    streamText: (...args: unknown[]) => streamTextMock(...args),
    generateObject: (...args: unknown[]) => generateObjectMock(...args),
  };
});

import { VercelAiSdkAgentBackend } from "./VercelAiSdkAgentBackend.js";
import { VercelAiSdkEventStreamAdapter } from "./VercelAiSdkEventStreamAdapter.js";

function makeArtifact(
  overrides: Partial<ToolSetArtifact["model"]> = {},
  tools: ToolSetArtifact["tools"] = []
): ToolSetArtifact {
  return {
    formatVersion: 1,
    projectId: "proj_1",
    version: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    model: { provider: "openai", modelId: "gpt-4o", temperature: 0.3, ...overrides },
    tools,
  };
}

function makeRequest(overrides: Partial<AgentRequest> = {}): AgentRequest {
  return {
    sessionId: "session_1",
    chatHistory: [],
    screenContext: undefined,
    userQuery: "what's on my todo list?",
    ...overrides,
  };
}

function fakeProvider(id: string): LLMProvider {
  return {
    id,
    resolveModel: vi.fn().mockReturnValue({ modelId: "resolved-model" }),
  };
}

async function* fakeFullStream(parts: VercelAiSdkStreamPart[]): AsyncGenerator<VercelAiSdkStreamPart> {
  for (const part of parts) yield part;
}

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const item of iterable) out.push(item);
  return out;
}

describe("VercelAiSdkAgentBackend", () => {
  beforeEach(() => {
    streamTextMock.mockReset();
    generateObjectMock.mockReset();
    // Default: Director runs (whenever a GET tool succeeded) but produces no
    // decisions -- individual tests override this to assert layout wiring.
    generateObjectMock.mockResolvedValue({ object: { decisions: [] } });
  });

  it("yields a start event first", async () => {
    streamTextMock.mockReturnValue({ fullStream: fakeFullStream([]) });
    const provider = fakeProvider("openai");
    const backend = new VercelAiSdkAgentBackend(
      makeArtifact(),
      {} as ToolSet,
      new VercelAiSdkEventStreamAdapter(),
      [provider]
    );

    const events = await collect(backend.execute(makeRequest({ sessionId: "abc" }), new AbortController().signal));

    expect(events[0]).toEqual({ type: "start", sessionId: "abc" });
  });

  it("yields an error event when no provider matches artifact.model.provider", async () => {
    const backend = new VercelAiSdkAgentBackend(
      makeArtifact({ provider: "anthropic" }),
      {} as ToolSet,
      new VercelAiSdkEventStreamAdapter(),
      [fakeProvider("openai")]
    );

    const events = await collect(backend.execute(makeRequest(), new AbortController().signal));

    expect(events).toEqual([
      { type: "start", sessionId: "session_1" },
      { type: "error", message: expect.stringContaining("anthropic") },
    ]);
    expect(streamTextMock).not.toHaveBeenCalled();
  });

  it("resolves the model through the matching provider and calls streamText with the built prompt, tools, temperature, stopWhen and abortSignal", async () => {
    streamTextMock.mockReturnValue({ fullStream: fakeFullStream([]) });
    const provider = fakeProvider("openai");
    const toolSet = { getTodos: {} } as unknown as ToolSet;
    const backend = new VercelAiSdkAgentBackend(
      makeArtifact({ temperature: 0.5 }),
      toolSet,
      new VercelAiSdkEventStreamAdapter(),
      [provider]
    );
    const signal = new AbortController().signal;

    await collect(backend.execute(makeRequest({ userQuery: "list todos" }), signal));

    expect(provider.resolveModel).toHaveBeenCalledWith("gpt-4o");
    expect(streamTextMock).toHaveBeenCalledTimes(1);
    const callArgs = streamTextMock.mock.calls[0][0];
    expect(callArgs.model).toEqual({ modelId: "resolved-model" });
    expect(callArgs.tools).toBe(toolSet);
    expect(callArgs.temperature).toBe(0.5);
    expect(callArgs.abortSignal).toBe(signal);
    expect(callArgs.messages).toEqual([{ role: "user", content: "list todos" }]);
    expect(typeof callArgs.stopWhen).toBe("function");
  });

  it("adapts fullStream parts into AgentEvents via the provided adapter", async () => {
    streamTextMock.mockReturnValue({
      fullStream: fakeFullStream([
        { type: "text-start", id: "t1" },
        { type: "text-delta", id: "t1", text: "hi" },
        { type: "text-end", id: "t1" },
        { type: "finish", finishReason: "stop", rawFinishReason: "stop", totalUsage: {} as never },
      ]),
    });
    const backend = new VercelAiSdkAgentBackend(makeArtifact(), {} as ToolSet, new VercelAiSdkEventStreamAdapter(), [
      fakeProvider("openai"),
    ]);

    const events = await collect(backend.execute(makeRequest(), new AbortController().signal));

    expect(events).toEqual([
      { type: "start", sessionId: "session_1" },
      { type: "text-start", id: "t1" },
      { type: "text-delta", id: "t1", delta: "hi" },
      { type: "text-end", id: "t1" },
      { type: "finish", reason: "stop" },
    ]);
  });

  it("yields a suggestions event after finish, computed from tool calls made this turn", async () => {
    streamTextMock.mockReturnValue({
      fullStream: fakeFullStream([
        { type: "tool-call", toolCallId: "c1", toolName: "listTodos", input: {} },
        { type: "tool-result", toolCallId: "c1", toolName: "listTodos", input: {}, output: [] },
        { type: "finish", finishReason: "stop", rawFinishReason: "stop", totalUsage: {} as never },
      ]),
    });
    const tools: ToolSetArtifact["tools"] = [
      {
        name: "listTodos",
        description: "List todos",
        inputSchema: { type: "object", properties: {} },
        endpoint: { method: "GET", path: "/todos", baseUrl: "https://api.example.com", parameters: [] },
      },
      {
        name: "createTodo",
        description: "Create a todo",
        inputSchema: { type: "object", properties: {} },
        endpoint: { method: "POST", path: "/todos", baseUrl: "https://api.example.com", parameters: [] },
      },
    ];
    const backend = new VercelAiSdkAgentBackend(
      makeArtifact({}, tools),
      {} as ToolSet,
      new VercelAiSdkEventStreamAdapter(),
      [fakeProvider("openai")]
    );

    const events = await collect(backend.execute(makeRequest(), new AbortController().signal));

    expect(events.at(-1)).toEqual({
      type: "suggestions",
      suggestions: [{ toolName: "createTodo", label: expect.stringMatching(/create/i) }],
    });
  });

  it("does not yield a suggestions event when no tools were called this turn", async () => {
    streamTextMock.mockReturnValue({
      fullStream: fakeFullStream([
        { type: "text-start", id: "t1" },
        { type: "text-delta", id: "t1", text: "hi" },
        { type: "text-end", id: "t1" },
        { type: "finish", finishReason: "stop", rawFinishReason: "stop", totalUsage: {} as never },
      ]),
    });
    const backend = new VercelAiSdkAgentBackend(makeArtifact(), {} as ToolSet, new VercelAiSdkEventStreamAdapter(), [
      fakeProvider("openai"),
    ]);

    const events = await collect(backend.execute(makeRequest(), new AbortController().signal));

    expect(events.some((e) => e.type === "suggestions")).toBe(false);
  });

  it("runs the Director and yields a layout event when a GET tool succeeded this turn", async () => {
    streamTextMock.mockReturnValue({
      fullStream: fakeFullStream([
        { type: "tool-call", toolCallId: "c1", toolName: "listTodos", input: {} },
        { type: "tool-result", toolCallId: "c1", toolName: "listTodos", input: {}, output: [{ id: 1, title: "Buy milk" }] },
        { type: "finish", finishReason: "stop", rawFinishReason: "stop", totalUsage: {} as never },
      ]),
    });
    generateObjectMock.mockResolvedValue({
      object: { decisions: [{ slotId: "r1c1", sourcePath: "listTodos", component: "DataTable", fieldMapping: {} }] },
    });
    const tools: ToolSetArtifact["tools"] = [
      {
        name: "listTodos",
        description: "List todos",
        inputSchema: { type: "object", properties: {} },
        endpoint: { method: "GET", path: "/todos", baseUrl: "https://api.example.com", parameters: [] },
      },
    ];
    const backend = new VercelAiSdkAgentBackend(
      makeArtifact({}, tools),
      {} as ToolSet,
      new VercelAiSdkEventStreamAdapter(),
      [fakeProvider("openai")]
    );

    const events = await collect(backend.execute(makeRequest({ userQuery: "show my todos" }), new AbortController().signal));

    const layoutEvent = events.find((e): e is Extract<AgentEvent, { type: "layout" }> => e.type === "layout");
    expect(layoutEvent).toBeDefined();
    const slot = layoutEvent!.layout.slots.find((s) => s.slotId === "r1c1");
    expect(slot?.render?.component).toBe("DataTable");

    const finishIndex = events.findIndex((e) => e.type === "finish");
    const layoutPendingIndex = events.findIndex((e) => e.type === "layout-pending");
    const layoutIndex = events.findIndex((e) => e.type === "layout");
    const suggestionsIndex = events.findIndex((e) => e.type === "suggestions");

    expect(layoutPendingIndex).toBeGreaterThan(-1);
    // layout-pending fires as soon as we know the Director will run -- after
    // the chat turn's own finish, but strictly before the (possibly slow)
    // layout event it's meant to give the frontend advance warning about.
    expect(layoutPendingIndex).toBeGreaterThan(finishIndex);
    expect(layoutPendingIndex).toBeLessThan(layoutIndex);
    if (suggestionsIndex !== -1) expect(layoutIndex).toBeLessThan(suggestionsIndex);
  });

  it("does not yield layout-pending when only mutation tools were called", async () => {
    streamTextMock.mockReturnValue({
      fullStream: fakeFullStream([
        { type: "tool-call", toolCallId: "c1", toolName: "createTodo", input: {} },
        { type: "tool-result", toolCallId: "c1", toolName: "createTodo", input: {}, output: { id: 1 } },
        { type: "finish", finishReason: "stop", rawFinishReason: "stop", totalUsage: {} as never },
      ]),
    });
    const tools: ToolSetArtifact["tools"] = [
      {
        name: "createTodo",
        description: "Create a todo",
        inputSchema: { type: "object", properties: {} },
        endpoint: { method: "POST", path: "/todos", baseUrl: "https://api.example.com", parameters: [] },
      },
    ];
    const backend = new VercelAiSdkAgentBackend(
      makeArtifact({}, tools),
      {} as ToolSet,
      new VercelAiSdkEventStreamAdapter(),
      [fakeProvider("openai")]
    );

    const events = await collect(backend.execute(makeRequest({ userQuery: "add a todo" }), new AbortController().signal));

    expect(events.some((e) => e.type === "layout-pending")).toBe(false);
  });

  it("does not run the Director or yield a layout event when only mutation tools were called", async () => {
    streamTextMock.mockReturnValue({
      fullStream: fakeFullStream([
        { type: "tool-call", toolCallId: "c1", toolName: "createTodo", input: {} },
        { type: "tool-result", toolCallId: "c1", toolName: "createTodo", input: {}, output: { id: 1 } },
        { type: "finish", finishReason: "stop", rawFinishReason: "stop", totalUsage: {} as never },
      ]),
    });
    const tools: ToolSetArtifact["tools"] = [
      {
        name: "createTodo",
        description: "Create a todo",
        inputSchema: { type: "object", properties: {} },
        endpoint: { method: "POST", path: "/todos", baseUrl: "https://api.example.com", parameters: [] },
      },
    ];
    const backend = new VercelAiSdkAgentBackend(
      makeArtifact({}, tools),
      {} as ToolSet,
      new VercelAiSdkEventStreamAdapter(),
      [fakeProvider("openai")]
    );

    const events = await collect(backend.execute(makeRequest({ userQuery: "add a todo" }), new AbortController().signal));

    expect(events.some((e) => e.type === "layout")).toBe(false);
    expect(generateObjectMock).not.toHaveBeenCalled();
  });

  it("parses screenContext into the Director's currentLayout and applies decisions on top of it", async () => {
    streamTextMock.mockReturnValue({
      fullStream: fakeFullStream([
        { type: "tool-call", toolCallId: "c1", toolName: "listTodos", input: {} },
        { type: "tool-result", toolCallId: "c1", toolName: "listTodos", input: {}, output: [{ id: 1, title: "Buy milk" }] },
        { type: "finish", finishReason: "stop", rawFinishReason: "stop", totalUsage: {} as never },
      ]),
    });
    // No new decisions this turn -- existing canvas content should be preserved.
    generateObjectMock.mockResolvedValue({ object: { decisions: [] } });
    const tools: ToolSetArtifact["tools"] = [
      {
        name: "listTodos",
        description: "List todos",
        inputSchema: { type: "object", properties: {} },
        endpoint: { method: "GET", path: "/todos", baseUrl: "https://api.example.com", parameters: [] },
      },
    ];
    const backend = new VercelAiSdkAgentBackend(
      makeArtifact({}, tools),
      {} as ToolSet,
      new VercelAiSdkEventStreamAdapter(),
      [fakeProvider("openai")]
    );

    const existingLayout = {
      layoutId: "grid-2x2",
      slots: [
        { slotId: "r1c1", row: 1, col: 1, render: { component: "DataTable", slot: "r1c1", props: { rows: [] } } },
        { slotId: "r1c2", row: 1, col: 2, render: null },
        { slotId: "r2c1", row: 2, col: 1, render: null },
        { slotId: "r2c2", row: 2, col: 2, render: null },
      ],
    };

    const events = await collect(
      backend.execute(
        makeRequest({ userQuery: "what else is going on?", screenContext: existingLayout }),
        new AbortController().signal
      )
    );

    const layoutEvent = events.find((e): e is Extract<AgentEvent, { type: "layout" }> => e.type === "layout");
    expect(layoutEvent!.layout.slots.find((s) => s.slotId === "r1c1")?.render?.component).toBe("DataTable");
  });

  it("yields an error event instead of throwing when streamText/model resolution fails", async () => {
    const provider: LLMProvider = {
      id: "openai",
      resolveModel: vi.fn().mockImplementation(() => {
        throw new Error("boom");
      }),
    };
    const backend = new VercelAiSdkAgentBackend(makeArtifact(), {} as ToolSet, new VercelAiSdkEventStreamAdapter(), [
      provider,
    ]);

    const events = await collect(backend.execute(makeRequest(), new AbortController().signal));

    expect(events).toEqual([
      { type: "start", sessionId: "session_1" },
      { type: "error", message: "boom" },
    ]);
  });

  it("yields an error event instead of throwing when the fullStream iterator throws", async () => {
    async function* throwingStream(): AsyncGenerator<VercelAiSdkStreamPart> {
      yield { type: "text-start", id: "t1" };
      throw new Error("network exploded");
    }
    streamTextMock.mockReturnValue({ fullStream: throwingStream() });
    const backend = new VercelAiSdkAgentBackend(makeArtifact(), {} as ToolSet, new VercelAiSdkEventStreamAdapter(), [
      fakeProvider("openai"),
    ]);

    const events = await collect(backend.execute(makeRequest(), new AbortController().signal));

    expect(events).toEqual([
      { type: "start", sessionId: "session_1" },
      { type: "text-start", id: "t1" },
      { type: "error", message: "network exploded" },
    ]);
  });
});
