import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useChat } from "./useChat.js";
import { emptyActiveLayout } from "../layout/layouts.js";
import type { ActiveLayout } from "../layout/types.js";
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

  it("starts with an empty activeLayout canvas", () => {
    const { result } = renderHook(() => useChat("https://agent.example.com"));
    expect(result.current.activeLayout).toEqual(emptyActiveLayout());
  });

  it("updates activeLayout when a layout event arrives, without touching the assistant message", async () => {
    const layout: ActiveLayout = {
      layoutId: "grid-2x2",
      slots: [
        { slotId: "r1c1", row: 1, col: 1, render: { component: "DataTable", slot: "r1c1", props: { rows: [] } } },
        { slotId: "r1c2", row: 1, col: 2, render: null },
        { slotId: "r2c1", row: 2, col: 1, render: null },
        { slotId: "r2c2", row: 2, col: 2, render: null },
      ],
    };
    vi.mocked(fetch).mockResolvedValue(
      sseResponse([
        { type: "text-delta", id: "t1", delta: "Here you go" },
        { type: "layout", layout },
        { type: "finish", reason: "stop" },
      ])
    );

    const { result } = renderHook(() => useChat("https://agent.example.com"));
    await act(async () => {
      await result.current.sendMessage("show my todos");
    });

    expect(result.current.activeLayout).toEqual(layout);
    const assistantMessage = result.current.messages.find((m) => m.role === "assistant");
    expect(assistantMessage?.content).toBe("Here you go");
  });

  it("sets isLayoutPending as soon as layout-pending arrives and clears it when layout arrives", async () => {
    const layout: ActiveLayout = {
      layoutId: "grid-2x2",
      slots: [
        { slotId: "r1c1", row: 1, col: 1, render: { component: "DataTable", slot: "r1c1", props: { rows: [] } } },
        { slotId: "r1c2", row: 1, col: 2, render: null },
        { slotId: "r2c1", row: 2, col: 1, render: null },
        { slotId: "r2c2", row: 2, col: 2, render: null },
      ],
    };

    let releaseStream: (() => void) | undefined;
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "finish", reason: "stop" })}\n\n`));
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "layout-pending" })}\n\n`));
        releaseStream = () => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "layout", layout })}\n\n`));
          controller.close();
        };
      },
    });
    vi.mocked(fetch).mockResolvedValue(new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } }));

    const { result } = renderHook(() => useChat("https://agent.example.com"));

    let sendPromise!: Promise<void>;
    act(() => {
      sendPromise = result.current.sendMessage("show my todos");
    });

    await waitFor(() => expect(result.current.isLayoutPending).toBe(true));
    // The chat turn is already "done" while the Director is still pending.
    expect(result.current.messages.find((m) => m.role === "assistant")?.status).toBe("done");

    await act(async () => {
      releaseStream?.();
      await sendPromise;
    });

    expect(result.current.isLayoutPending).toBe(false);
    expect(result.current.activeLayout).toEqual(layout);
  });

  it("clears isLayoutPending if the stream ends without a layout event", async () => {
    vi.mocked(fetch).mockResolvedValue(
      sseResponse([{ type: "layout-pending" }, { type: "finish", reason: "stop" }])
    );

    const { result } = renderHook(() => useChat("https://agent.example.com"));
    await act(async () => {
      await result.current.sendMessage("show my todos");
    });

    expect(result.current.isLayoutPending).toBe(false);
  });

  it("sends the current activeLayout as screenContext on the next request", async () => {
    const layout: ActiveLayout = {
      layoutId: "grid-2x2",
      slots: [
        { slotId: "r1c1", row: 1, col: 1, render: { component: "NumberCard", slot: "r1c1", props: { label: "Total", value: 5 } } },
        { slotId: "r1c2", row: 1, col: 2, render: null },
        { slotId: "r2c1", row: 2, col: 1, render: null },
        { slotId: "r2c2", row: 2, col: 2, render: null },
      ],
    };
    vi.mocked(fetch)
      .mockResolvedValueOnce(sseResponse([{ type: "layout", layout }, { type: "finish", reason: "stop" }]))
      .mockResolvedValueOnce(sseResponse([{ type: "finish", reason: "stop" }]));

    const { result } = renderHook(() => useChat("https://agent.example.com"));
    await act(async () => {
      await result.current.sendMessage("show my total");
    });
    await act(async () => {
      await result.current.sendMessage("what else is going on?");
    });

    const secondCallBody = JSON.parse(vi.mocked(fetch).mock.calls[1][1]?.body as string);
    expect(secondCallBody.screenContext).toEqual(layout);
  });
});
