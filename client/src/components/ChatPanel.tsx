import { useState, useRef, useEffect } from "react";
import type { ChatMessage, ChatResult } from "../types";

interface ChatPanelProps {
  onNewRender: (result: ChatResult) => void;
}

export function ChatPanel({ onNewRender }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function send() {
    const text = input.trim();
    if (!text || loading) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", text }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });

      const data = (await res.json()) as ChatResult;
      setMessages((prev) => [...prev, { role: "assistant", text: data.text }]);
      onNewRender(data);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: "Something went wrong. Is the server running?" },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function reset() {
    await fetch("/api/reset", { method: "POST" });
    setMessages([]);
    onNewRender({ text: "", activeLayout: null, mutatedResources: [] });
  }

  return (
    <div style={styles.panel}>
      <div style={styles.header}>
        <span style={styles.headerTitle}>Chat</span>
        <button style={styles.resetBtn} onClick={reset}>Clear</button>
      </div>

      <div style={styles.messages}>
        {messages.length === 0 && (
          <div style={styles.welcome}>
            Ask anything about your API — e.g. "show all todos" or "delete the one called Buy groceries"
          </div>
        )}
        {messages.map((msg, i) => (
          <div
            key={i}
            style={msg.role === "user" ? styles.userBubble : styles.assistantBubble}
          >
            {msg.text}
          </div>
        ))}
        {loading && (
          <div style={styles.assistantBubble}>
            <span style={styles.dots}>
              <span>.</span><span>.</span><span>.</span>
            </span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div style={styles.inputRow}>
        <input
          style={styles.input}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
          placeholder="Ask something..."
          disabled={loading}
        />
        <button style={loading ? styles.sendBtnDisabled : styles.sendBtn} onClick={send} disabled={loading}>
          Send
        </button>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  panel: {
    display: "flex", flexDirection: "column", height: "100%",
    background: "#fff", borderRight: "1px solid #e2e8f0",
  },
  header: {
    display: "flex", alignItems: "center", justifyContent: "space-between",
    padding: "14px 16px", borderBottom: "1px solid #e2e8f0", flexShrink: 0,
  },
  headerTitle: { fontSize: 14, fontWeight: 600, color: "#1e293b" },
  resetBtn: {
    fontSize: 12, color: "#64748b", background: "none", border: "1px solid #e2e8f0",
    borderRadius: 6, padding: "4px 10px", cursor: "pointer",
  },
  messages: { flex: 1, overflowY: "auto", padding: 16, display: "flex", flexDirection: "column", gap: 10 },
  welcome: {
    color: "#94a3b8", fontSize: 13, textAlign: "center",
    padding: "40px 20px", lineHeight: 1.7,
  },
  userBubble: {
    alignSelf: "flex-end", maxWidth: "80%", padding: "9px 13px",
    background: "#2563eb", color: "#fff", borderRadius: "14px 14px 2px 14px",
    fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-wrap",
  },
  assistantBubble: {
    alignSelf: "flex-start", maxWidth: "80%", padding: "9px 13px",
    background: "#f1f5f9", color: "#1e293b", borderRadius: "14px 14px 14px 2px",
    fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-wrap",
  },
  dots: { letterSpacing: 3 },
  inputRow: {
    display: "flex", gap: 8, padding: 12, borderTop: "1px solid #e2e8f0", flexShrink: 0,
  },
  input: {
    flex: 1, padding: "9px 13px", borderRadius: 8, border: "1px solid #e2e8f0",
    fontSize: 13, outline: "none", background: "#f8fafc",
  },
  sendBtn: {
    padding: "9px 16px", background: "#2563eb", color: "#fff",
    border: "none", borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: "pointer",
  },
  sendBtnDisabled: {
    padding: "9px 16px", background: "#93c5fd", color: "#fff",
    border: "none", borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: "not-allowed",
  },
};
