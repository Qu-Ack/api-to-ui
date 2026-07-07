import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useChat } from "./useChat.js";
import type { AgentEvent } from "../agent/types.js";

function sseResponse(events: AgentEvent[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const event of events) controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      controller.close();
    },
  });
  return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
}

describe("useChat", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("appends a user message immediately, then streams the assistant reply", async () => {
    vi.mocked(fetch).mockResolvedValue(
      sseResponse([
        { type: "start", sessionId: "s1" },
        { type: "text-delta", id: "t1", delta: "Hi " },
        { type: "text-delta", id: "t1", delta: "there!" },
        { type: "finish", reason: "stop" },
      ])
    );

    const { result } = renderHook(() => useChat("https://agent.example.com"));

    await act(async () => {
      await result.current.sendMessage("hello");
    });

    await waitFor(() => expect(result.current.isStreaming).toBe(false));

    expect(result.current.messages).toEqual([
      { id: expect.any(String), role: "user", content: "hello" },
      expect.objectContaining({ role: "assistant", content: "Hi there!", status: "done" }),
    ]);
  });

  it("posts to POST {baseUrl}/v1/execution with the userQuery and a sessionId", async () => {
    vi.mocked(fetch).mockResolvedValue(sseResponse([{ type: "finish", reason: "stop" }]));

    const { result } = renderHook(() => useChat("https://agent.example.com/"));
    await act(async () => {
      await result.current.sendMessage("list my todos");
    });

    expect(fetch).toHaveBeenCalledWith(
      "https://agent.example.com/v1/execution",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining("list my todos"),
      })
    );
  });

  it("marks the assistant message as errored when the backend request fails", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 500 }));

    const { result } = renderHook(() => useChat("https://agent.example.com"));
    await act(async () => {
      await result.current.sendMessage("hello");
    });

    const assistantMessage = result.current.messages.find((m) => m.role === "assistant");
    expect(assistantMessage?.status).toBe("error");
  });

  it("captures a suggestions event on the assistant message", async () => {
    vi.mocked(fetch).mockResolvedValue(
      sseResponse([
        { type: "suggestions", suggestions: [{ toolName: "createTodo", label: "Create todo" }] },
        { type: "finish", reason: "stop" },
      ])
    );

    const { result } = renderHook(() => useChat("https://agent.example.com"));
    await act(async () => {
      await result.current.sendMessage("list my todos");
    });

    const assistantMessage = result.current.messages.find((m) => m.role === "assistant");
    expect(assistantMessage?.suggestions).toEqual([{ toolName: "createTodo", label: "Create todo" }]);
  });
});
