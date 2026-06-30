import { useCallback, useEffect, useRef, useState } from "react";
import { ChatPanel } from "./components/ChatPanel";
import { LayoutPanel } from "./components/LayoutPanel";
import { StaleDataProvider, useStaleData } from "./contexts/StaleDataContext";
import { ToastProvider, useToast } from "./contexts/ToastContext";
import type { ActiveLayout, ChatResult } from "./types";

function AppInner() {
  const [activeLayout, setActiveLayout] = useState<ActiveLayout | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { staleResources, notifyMutation, clearStale } = useStaleData();
  const { showToast } = useToast();

  const refreshingRef = useRef(false);

  function handleNewRender(result: ChatResult) {
    if (result.activeLayout !== undefined) {
      setActiveLayout(result.activeLayout ?? null);
    }

    if (result.mutatedResources.length > 0) {
      const msg = result.text.trim() || `Updated: ${result.mutatedResources.join(", ")}`;
      showToast(msg, "success");
      notifyMutation(result.mutatedResources);
    }
  }

  // Staleness refresh — fires when mutations touch resources the active layout depends on
  useEffect(() => {
    if (staleResources.size === 0 || !activeLayout || refreshingRef.current) return;

    const isStale = activeLayout.sourceResources.some((r) => staleResources.has(r));
    if (!isStale) return;

    refreshingRef.current = true;
    setIsRefreshing(true);

    fetch("/api/refresh", { method: "POST" })
      .then((res) => res.json())
      .then((data: { activeLayout: ActiveLayout | null; isAdditive: boolean }) => {
        if (data.activeLayout) {
          setActiveLayout(data.activeLayout);
          clearStale(data.activeLayout.sourceResources);
        }
      })
      .catch(() => {
        // Refresh failed — canvas stays as-is
      })
      .finally(() => {
        refreshingRef.current = false;
        setIsRefreshing(false);
      });
  }, [staleResources, activeLayout, clearStale]);

  const handleClearAll = useCallback(() => {
    setActiveLayout(null);
  }, []);

  const handleRetrySlot = useCallback(async (slotId: string, errorMessage: string) => {
    try {
      const res = await fetch("/api/retry-slot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slotId, errorMessage }),
      });
      const data = await res.json() as { activeLayout?: ActiveLayout; error?: string };
      if (data.activeLayout) setActiveLayout(data.activeLayout);
    } catch {
      // Retry request failed — leave the error slot as-is
    }
  }, []);

  return (
    <div style={styles.root}>
      <div style={styles.chatCol}>
        <ChatPanel onNewRender={handleNewRender} />
      </div>
      <div style={styles.renderCol}>
        <div style={styles.renderHeader}>
          <span>Preview</span>
          {activeLayout && (
            <button style={styles.clearBtn} onClick={handleClearAll}>
              Clear
            </button>
          )}
        </div>
        <div style={styles.renderBody}>
          <LayoutPanel activeLayout={activeLayout} isRefreshing={isRefreshing} onRetrySlot={handleRetrySlot} />
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <StaleDataProvider>
      <ToastProvider>
        <AppInner />
      </ToastProvider>
    </StaleDataProvider>
  );
}

const styles: Record<string, React.CSSProperties> = {
  root: {
    display: "flex",
    height: "100vh",
    fontFamily: "'Inter', system-ui, sans-serif",
    background: "#f8fafc",
  },
  chatCol: {
    width: 380,
    minWidth: 320,
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
  },
  renderCol: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
  renderHeader: {
    padding: "14px 20px",
    fontSize: 14,
    fontWeight: 600,
    color: "#1e293b",
    borderBottom: "1px solid #e2e8f0",
    background: "#fff",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  renderBody: {
    flex: 1,
    overflow: "hidden",
    position: "relative",
  },
  clearBtn: {
    fontSize: 12,
    fontWeight: 500,
    color: "#64748b",
    background: "none",
    border: "1px solid #e2e8f0",
    borderRadius: 6,
    padding: "3px 10px",
    cursor: "pointer",
  },
};
