import { describe, expect, it } from "vitest";
import { parseAgentEventStream } from "./sseClient.js";

function streamFrom(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const item of iterable) out.push(item);
  return out;
}

describe("parseAgentEventStream", () => {
  it("parses complete SSE frames delivered in a single chunk", async () => {
    const body = streamFrom([
      `data: ${JSON.stringify({ type: "start", sessionId: "s1" })}\n\n` +
        `data: ${JSON.stringify({ type: "finish", reason: "stop" })}\n\n`,
    ]);

    const events = await collect(parseAgentEventStream(body));

    expect(events).toEqual([
      { type: "start", sessionId: "s1" },
      { type: "finish", reason: "stop" },
    ]);
  });

  it("reassembles a single SSE frame split across multiple chunks", async () => {
    const full = `data: ${JSON.stringify({ type: "text-delta", id: "t1", delta: "hello" })}\n\n`;
    const mid = Math.floor(full.length / 2);
    const body = streamFrom([full.slice(0, mid), full.slice(mid)]);

    const events = await collect(parseAgentEventStream(body));

    expect(events).toEqual([{ type: "text-delta", id: "t1", delta: "hello" }]);
  });

  it("ignores blank lines / keep-alive frames with no data", async () => {
    const body = streamFrom([`\n\n`, `data: ${JSON.stringify({ type: "finish", reason: "stop" })}\n\n`]);

    const events = await collect(parseAgentEventStream(body));

    expect(events).toEqual([{ type: "finish", reason: "stop" }]);
  });

  it("yields nothing for an empty stream", async () => {
    const events = await collect(parseAgentEventStream(streamFrom([])));
    expect(events).toEqual([]);
  });
});
