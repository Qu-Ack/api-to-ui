import { useEffect, useRef } from "react";
import { ChatInput } from "./components/ChatInput.js";
import { ChatMessage } from "./components/ChatMessage.js";
import { useChat } from "./hooks/useChat.js";

const AGENT_BACKEND_URL = import.meta.env.VITE_AGENT_BACKEND_URL ?? "";

function MissingConfigNotice() {
  return (
    <div className="flex h-dvh items-center justify-center bg-slate-50 p-6 text-center">
      <div className="max-w-md rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
        <h1 className="mb-2 text-lg font-semibold">Agent backend URL not configured</h1>
        <p className="text-sm">
          Set <code className="rounded bg-amber-100 px-1">VITE_AGENT_BACKEND_URL</code> to your deployed
          agent-backend-template's URL before building/running this app.
        </p>
      </div>
    </div>
  );
}

export default function App() {
  const { messages, isStreaming, sendMessage } = useChat(AGENT_BACKEND_URL);
  const scrollAnchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (!AGENT_BACKEND_URL) return <MissingConfigNotice />;

  return (
    <div className="flex h-dvh flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-4 py-3">
        <h1 className="text-sm font-semibold text-slate-800">API Chat</h1>
      </header>

      <main className="flex-1 space-y-4 overflow-y-auto px-4 py-6">
        {messages.length === 0 && (
          <p className="mt-10 text-center text-sm text-slate-400">Ask me anything about your data.</p>
        )}
        {messages.map((message) => (
          <ChatMessage key={message.id} message={message} onSelectSuggestion={(s) => sendMessage(s.label)} />
        ))}
        <div ref={scrollAnchorRef} />
      </main>

      <ChatInput onSend={sendMessage} disabled={isStreaming} />
    </div>
  );
}
