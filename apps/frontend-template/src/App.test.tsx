import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App.js";
import type { AgentEvent } from "./agent/types.js";
import type { ActiveLayout } from "./layout/types.js";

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

describe("App", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    vi.stubEnv("VITE_AGENT_BACKEND_URL", "https://agent.example.com");
    // jsdom doesn't implement scrollIntoView; App calls it on every message update.
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("shows the empty-canvas placeholder before any query is sent", () => {
    render(<App />);
    expect(screen.getByText(/UI will appear here/i)).toBeInTheDocument();
  });

  it("renders the assistant reply and the resulting layout after a full SSE round-trip", async () => {
    const layout: ActiveLayout = {
      layoutId: "grid-2x2",
      slots: [
        {
          slotId: "r1c1",
          row: 1,
          col: 1,
          render: { component: "DataTable", slot: "r1c1", props: { columns: ["Title"], rows: [{ Title: "Buy milk" }] } },
        },
        { slotId: "r1c2", row: 1, col: 2, render: null },
        { slotId: "r2c1", row: 2, col: 1, render: null },
        { slotId: "r2c2", row: 2, col: 2, render: null },
      ],
    };
    vi.mocked(fetch).mockResolvedValue(
      sseResponse([
        { type: "start", sessionId: "s1" },
        { type: "text-delta", id: "t1", delta: "Here are your todos." },
        { type: "layout", layout },
        { type: "finish", reason: "stop" },
      ])
    );

    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByPlaceholderText(/ask something/i), "show my todos");
    await user.click(screen.getByRole("button", { name: /send/i }));

    expect(await screen.findByText("Here are your todos.")).toBeInTheDocument();
    expect(await screen.findByText("Buy milk")).toBeInTheDocument();
  });

  it("round-trips the current canvas as screenContext on the next request", async () => {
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

    const user = userEvent.setup();
    render(<App />);

    const input = screen.getByPlaceholderText(/ask something/i);
    const sendButton = screen.getByRole("button", { name: /send/i });

    await user.type(input, "show my total");
    await user.click(sendButton);
    await screen.findByText("Total");

    await user.type(input, "what else is going on?");
    await user.click(sendButton);

    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.length).toBe(2));
    const secondCallBody = JSON.parse(vi.mocked(fetch).mock.calls[1][1]?.body as string);
    expect(secondCallBody.screenContext).toEqual(layout);
  });
});
