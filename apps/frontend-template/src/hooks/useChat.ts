import { useCallback, useRef, useState } from "react";
import type { DisplayMessage } from "../components/ChatMessage.js";
import { applyAgentEvent, createEmptyTurn } from "../agent/chatReducer.js";
import { executeAgentRequest } from "../lib/sseClient.js";
import type { AgentChatMessage } from "../agent/types.js";
import { emptyActiveLayout } from "../layout/layouts.js";
import type { ActiveLayout } from "../layout/types.js";

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
}

function toChatHistory(messages: DisplayMessage[]): AgentChatMessage[] {
  return messages
    .filter((m) => m.role === "user" || (m.role === "assistant" && m.status === "done"))
    .map((m) => ({ role: m.role, content: m.content }));
}

/**
 * Owns the conversation with a deployed agent-backend: sends AgentRequests,
 * consumes the SSE AgentEvent stream via the pure applyAgentEvent reducer,
 * and exposes plain UI state (messages, isStreaming) for components to
 * render.
 */
export function useChat(agentBackendUrl: string) {
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeLayout, setActiveLayout] = useState<ActiveLayout>(emptyActiveLayout());
  // True from the moment the backend signals it's about to run the Director
  // (`layout-pending`) until the resulting `layout` event lands. The chat
  // turn itself can already be "done" while this is still true, since the
  // Director is a separate LLM call that runs after the main turn finishes.
  const [isLayoutPending, setIsLayoutPending] = useState(false);
  const sessionIdRef = useRef(newId());
  const abortRef = useRef<AbortController | null>(null);
  // Sending needs the *current* canvas synchronously (React state updates
  // are async), so this ref is kept in lockstep with `activeLayout`.
  const activeLayoutRef = useRef(activeLayout);
  activeLayoutRef.current = activeLayout;

  const sendMessage = useCallback(
    async (userQuery: string) => {
      const priorHistory = toChatHistory(messages);
      const userMessage: DisplayMessage = { id: newId(), role: "user", content: userQuery };
      const assistantId = newId();

      setMessages((prev) => [
        ...prev,
        userMessage,
        { id: assistantId, role: "assistant", content: "", thinking: [], suggestions: [], status: "streaming" },
      ]);
      setIsStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      const patchAssistant = (patch: Partial<DisplayMessage>) => {
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, ...patch } : m)));
      };

      try {
        const stream = await executeAgentRequest(
          agentBackendUrl,
          {
            sessionId: sessionIdRef.current,
            chatHistory: priorHistory,
            // AgentRequest.screenContext is deliberately loose
            // (Record<string, unknown> | undefined) since the wire protocol
            // doesn't know about ActiveLayout -- this is where we round-trip it.
            screenContext: activeLayoutRef.current as unknown as Record<string, unknown>,
            userQuery,
          },
          controller.signal
        );

        let turn = createEmptyTurn();
        for await (const event of stream) {
          if (event.type === "layout-pending") {
            setIsLayoutPending(true);
            continue;
          }
          if (event.type === "layout") {
            // Canvas-wide state, not scoped to this AssistantTurn -- handled
            // directly rather than folded into applyAgentEvent/chatReducer.
            setActiveLayout(event.layout);
            setIsLayoutPending(false);
            continue;
          }
          turn = applyAgentEvent(turn, event);
          patchAssistant({
            content: turn.text,
            thinking: turn.thinking,
            suggestions: turn.suggestions,
            status: turn.status,
            errorMessage: turn.errorMessage,
          });
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        patchAssistant({ status: "error", errorMessage: err instanceof Error ? err.message : String(err) });
      } finally {
        setIsStreaming(false);
        setIsLayoutPending(false);
      }
    },
    [agentBackendUrl, messages]
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return { messages, isStreaming, activeLayout, isLayoutPending, sendMessage, stop };
}
