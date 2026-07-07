import { describe, expect, it } from "vitest";
import { applyAgentEvent, createEmptyTurn } from "./chatReducer.js";
import type { AgentEvent } from "./types.js";

describe("applyAgentEvent", () => {
  it("accumulates text-delta events into the turn's text", () => {
    let turn = createEmptyTurn();
    turn = applyAgentEvent(turn, { type: "text-start", id: "t1" });
    turn = applyAgentEvent(turn, { type: "text-delta", id: "t1", delta: "Hello, " });
    turn = applyAgentEvent(turn, { type: "text-delta", id: "t1", delta: "world!" });
    turn = applyAgentEvent(turn, { type: "text-end", id: "t1" });

    expect(turn.text).toBe("Hello, world!");
    expect(turn.status).toBe("streaming");
  });

  it("records a tool-call as a 'calling' thinking step", () => {
    let turn = createEmptyTurn();
    turn = applyAgentEvent(turn, { type: "tool-call", toolCallId: "c1", toolName: "listTodos", input: { limit: 5 } });

    expect(turn.thinking).toEqual([
      { toolCallId: "c1", toolName: "listTodos", input: { limit: 5 }, status: "calling" },
    ]);
  });

  it("resolves a tool-call to 'done' with its output on tool-result", () => {
    let turn = createEmptyTurn();
    turn = applyAgentEvent(turn, { type: "tool-call", toolCallId: "c1", toolName: "listTodos", input: {} });
    turn = applyAgentEvent(turn, { type: "tool-result", toolCallId: "c1", toolName: "listTodos", output: [{ id: 1 }] });

    expect(turn.thinking).toEqual([
      { toolCallId: "c1", toolName: "listTodos", input: {}, output: [{ id: 1 }], status: "done" },
    ]);
  });

  it("resolves a tool-call to 'error' with its error message on tool-error", () => {
    let turn = createEmptyTurn();
    turn = applyAgentEvent(turn, { type: "tool-call", toolCallId: "c1", toolName: "listTodos", input: {} });
    turn = applyAgentEvent(turn, { type: "tool-error", toolCallId: "c1", toolName: "listTodos", error: "boom" });

    expect(turn.thinking[0]).toMatchObject({ status: "error", error: "boom" });
  });

  it("tracks multiple concurrent tool calls independently", () => {
    let turn = createEmptyTurn();
    turn = applyAgentEvent(turn, { type: "tool-call", toolCallId: "c1", toolName: "listTodos", input: {} });
    turn = applyAgentEvent(turn, { type: "tool-call", toolCallId: "c2", toolName: "listUsers", input: {} });
    turn = applyAgentEvent(turn, { type: "tool-result", toolCallId: "c1", toolName: "listTodos", output: [] });

    expect(turn.thinking).toHaveLength(2);
    expect(turn.thinking.find((s) => s.toolCallId === "c1")?.status).toBe("done");
    expect(turn.thinking.find((s) => s.toolCallId === "c2")?.status).toBe("calling");
  });

  it("stores suggestions from a suggestions event", () => {
    let turn = createEmptyTurn();
    turn = applyAgentEvent(turn, {
      type: "suggestions",
      suggestions: [{ toolName: "createTodo", label: "Create todo" }],
    });

    expect(turn.suggestions).toEqual([{ toolName: "createTodo", label: "Create todo" }]);
  });

  it("marks the turn done on finish", () => {
    let turn = createEmptyTurn();
    turn = applyAgentEvent(turn, { type: "finish", reason: "stop" });

    expect(turn.status).toBe("done");
  });

  it("marks the turn errored on an error event, capturing the message", () => {
    let turn = createEmptyTurn();
    turn = applyAgentEvent(turn, { type: "error", message: "model unavailable" });

    expect(turn.status).toBe("error");
    expect(turn.errorMessage).toBe("model unavailable");
  });

  it("does not let a later finish clear an earlier error status", () => {
    let turn = createEmptyTurn();
    turn = applyAgentEvent(turn, { type: "error", message: "boom" });
    turn = applyAgentEvent(turn, { type: "finish", reason: "stop" });

    expect(turn.status).toBe("error");
  });

  it("ignores a start event (no-op) since it carries no turn content", () => {
    const before = createEmptyTurn();
    const after = applyAgentEvent(before, { type: "start", sessionId: "s1" });

    expect(after).toEqual(before);
  });

  it("reduces a realistic full sequence of events into the expected final turn", () => {
    const events: AgentEvent[] = [
      { type: "start", sessionId: "s1" },
      { type: "tool-call", toolCallId: "c1", toolName: "listTodos", input: {} },
      { type: "tool-result", toolCallId: "c1", toolName: "listTodos", output: [{ id: 1, title: "Buy milk" }] },
      { type: "text-start", id: "t1" },
      { type: "text-delta", id: "t1", delta: "You have one todo: " },
      { type: "text-delta", id: "t1", delta: "Buy milk." },
      { type: "text-end", id: "t1" },
      { type: "suggestions", suggestions: [{ toolName: "createTodo", label: "Create todo" }] },
      { type: "finish", reason: "stop" },
    ];

    const finalTurn = events.reduce(applyAgentEvent, createEmptyTurn());

    expect(finalTurn).toEqual({
      text: "You have one todo: Buy milk.",
      thinking: [
        {
          toolCallId: "c1",
          toolName: "listTodos",
          input: {},
          output: [{ id: 1, title: "Buy milk" }],
          status: "done",
        },
      ],
      suggestions: [{ toolName: "createTodo", label: "Create todo" }],
      status: "done",
    });
  });
});
