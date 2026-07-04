import { describe, expect, it } from "vitest";
import { VercelAiSdkEventStreamAdapter } from "./VercelAiSdkEventStreamAdapter.js";
import type { VercelAiSdkStreamPart } from "./VercelAiSdkEventStreamAdapter.js";

describe("VercelAiSdkEventStreamAdapter", () => {
  const adapter = new VercelAiSdkEventStreamAdapter();

  it("maps text-start to a text-start AgentEvent", () => {
    const part: VercelAiSdkStreamPart = { type: "text-start", id: "txt_1" };
    expect(adapter.adapt(part)).toEqual([{ type: "text-start", id: "txt_1" }]);
  });

  it("maps text-delta to a text-delta AgentEvent", () => {
    const part: VercelAiSdkStreamPart = { type: "text-delta", id: "txt_1", text: "hello" };
    expect(adapter.adapt(part)).toEqual([{ type: "text-delta", id: "txt_1", delta: "hello" }]);
  });

  it("maps text-end to a text-end AgentEvent", () => {
    const part: VercelAiSdkStreamPart = { type: "text-end", id: "txt_1" };
    expect(adapter.adapt(part)).toEqual([{ type: "text-end", id: "txt_1" }]);
  });

  it("maps tool-call to a tool-call AgentEvent", () => {
    const part: VercelAiSdkStreamPart = {
      type: "tool-call",
      toolCallId: "call_1",
      toolName: "getTodo",
      input: { id: 1 },
    };
    expect(adapter.adapt(part)).toEqual([
      { type: "tool-call", toolCallId: "call_1", toolName: "getTodo", input: { id: 1 } },
    ]);
  });

  it("maps tool-result to a tool-result AgentEvent", () => {
    const part: VercelAiSdkStreamPart = {
      type: "tool-result",
      toolCallId: "call_1",
      toolName: "getTodo",
      input: { id: 1 },
      output: { id: 1, title: "Buy milk" },
    };
    expect(adapter.adapt(part)).toEqual([
      { type: "tool-result", toolCallId: "call_1", toolName: "getTodo", output: { id: 1, title: "Buy milk" } },
    ]);
  });

  it("maps tool-error to a tool-error AgentEvent with a stringified error", () => {
    const part: VercelAiSdkStreamPart = {
      type: "tool-error",
      toolCallId: "call_1",
      toolName: "getTodo",
      input: { id: 1 },
      error: new Error("boom"),
    };
    expect(adapter.adapt(part)).toEqual([
      { type: "tool-error", toolCallId: "call_1", toolName: "getTodo", error: "Error: boom" },
    ]);
  });

  it("maps a stream-level error part to an error AgentEvent with a stringified error", () => {
    const part: VercelAiSdkStreamPart = { type: "error", error: "network exploded" };
    expect(adapter.adapt(part)).toEqual([{ type: "error", message: "network exploded" }]);
  });

  it("maps finish to a finish AgentEvent carrying the finish reason", () => {
    const part: VercelAiSdkStreamPart = {
      type: "finish",
      finishReason: "stop",
      rawFinishReason: "stop",
      totalUsage: {} as never,
    };
    expect(adapter.adapt(part)).toEqual([{ type: "finish", reason: "stop" }]);
  });

  it.each(["start", "start-step", "finish-step", "reasoning-start", "reasoning-delta", "reasoning-end", "abort"])(
    "ignores %s parts (returns no events)",
    (type) => {
      const part = { type } as unknown as VercelAiSdkStreamPart;
      expect(adapter.adapt(part)).toEqual([]);
    }
  );
});
