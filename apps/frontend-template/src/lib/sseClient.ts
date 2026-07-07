import type { AgentEvent, AgentRequest } from "../agent/types.js";

/**
 * Parses a raw SSE byte stream (as produced by
 * apps/agent-backend-template's POST /v1/execution) into AgentEvents,
 * handling frames arriving split across multiple chunks.
 */
export async function* parseAgentEventStream(body: ReadableStream<Uint8Array>): AsyncGenerator<AgentEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);

        const dataLine = frame.split("\n").find((line) => line.startsWith("data:"));
        if (dataLine) {
          const json = dataLine.slice("data:".length).trim();
          if (json.length > 0) yield JSON.parse(json) as AgentEvent;
        }

        boundary = buffer.indexOf("\n\n");
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export class AgentExecutionError extends Error {}

/**
 * Calls a deployed agent-backend's POST /v1/execution and returns an
 * async generator of AgentEvents. No server-side proxy involved — this is
 * a direct browser -> agent-backend call, which is why the agent backend
 * has to enable CORS for this template's origin.
 */
export async function executeAgentRequest(
  baseUrl: string,
  request: AgentRequest,
  signal?: AbortSignal
): Promise<AsyncGenerator<AgentEvent>> {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/v1/execution`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });

  if (!res.ok || !res.body) {
    throw new AgentExecutionError(`Agent backend request failed with status ${res.status}`);
  }

  return parseAgentEventStream(res.body);
}
