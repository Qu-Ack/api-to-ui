import { useState } from "react";
import { ChatPanel } from "./components/ChatPanel";
import { RenderPanel } from "./components/RenderPanel";
import type { ChatResult, ComposedRender } from "./types";

export default function App() {
  const [composed, setComposed] = useState<ComposedRender | null>(null);

  function handleNewRender(result: ChatResult) {
    if (result.composed) setComposed(result.composed);
  }

  return (
    <div style={styles.root}>
      <div style={styles.chatCol}>
        <ChatPanel onNewRender={handleNewRender} />
      </div>
      <div style={styles.renderCol}>
        <div style={styles.renderHeader}>Preview</div>
        <RenderPanel composed={composed} />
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
