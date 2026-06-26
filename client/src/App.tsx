import { useState } from "react";
import { ChatPanel } from "./components/ChatPanel";
import { RenderPanel } from "./components/RenderPanel";
import type { ChatResult, ComposedRender } from "./types";

export default function App() {
  const [composed, setComposed] = useState<ComposedRender | null>(null);
  const [availableCompositions, setAvailableCompositions] = useState<string[]>([]);
  const [activeComposition, setActiveComposition] = useState<string>("");
  const [rerenderLoading, setRerenderLoading] = useState(false);

  function handleNewRender(result: ChatResult) {
    if (result.composed) {
      setComposed(result.composed);
      setActiveComposition(result.composed.compositionName);
      // Only update the pill list when a new render is actually produced —
      // conversational turns return composed:null and should leave the panel alone.
      setAvailableCompositions(result.availableCompositions ?? []);
    }
  }

  async function handleSelectComposition(name: string) {
    if (name === activeComposition || rerenderLoading) return;
    setActiveComposition(name);
    setRerenderLoading(true);
    try {
      const res = await fetch("/api/rerender", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ compositionName: name }),
      });
      const data = (await res.json()) as { composed: ComposedRender | null };
      if (data.composed) setComposed(data.composed);
    } catch {
      setActiveComposition(composed?.compositionName ?? "");
    } finally {
      setRerenderLoading(false);
    }
  }

  return (
    <div style={styles.root}>
      <div style={styles.chatCol}>
        <ChatPanel onNewRender={handleNewRender} />
      </div>
      <div style={styles.renderCol}>
        <div style={styles.renderHeader}>Preview</div>
        <RenderPanel
          composed={composed}
          availableCompositions={availableCompositions}
          activeComposition={activeComposition}
          rerenderLoading={rerenderLoading}
          onSelectComposition={handleSelectComposition}
        />
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: { display: "flex", height: "100vh", fontFamily: "'Inter', system-ui, sans-serif", background: "#f8fafc" },
  chatCol: { width: 380, minWidth: 320, flexShrink: 0, display: "flex", flexDirection: "column" },
  renderCol: { flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
  renderHeader: {
    padding: "14px 20px", fontSize: 14, fontWeight: 600, color: "#1e293b",
    borderBottom: "1px solid #e2e8f0", background: "#fff", flexShrink: 0,
  },
};
