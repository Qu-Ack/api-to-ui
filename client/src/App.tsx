import { useCallback, useEffect, useRef, useState } from "react";
import { ChatPanel } from "./components/ChatPanel";
import { RenderPanel } from "./components/RenderPanel";
import { StaleDataProvider, useStaleData } from "./contexts/StaleDataContext";
import { ToastProvider, useToast } from "./contexts/ToastContext";
import type { ChatResult, ComposedRender } from "./types";

function AppInner() {
  const [compositions, setCompositions] = useState<ComposedRender[]>([]);
  const [availableCompositions, setAvailableCompositions] = useState<string[]>([]);
  const [activeComposition, setActiveComposition] = useState<string>("");
  const [rerenderLoading, setRerenderLoading] = useState(false);
  const [refreshingIds, setRefreshingIds] = useState<Set<string>>(new Set());

  const { staleResources, notifyMutation, clearStale } = useStaleData();
  const { showToast } = useToast();

  // Avoid double-firing the stale effect on the same set of IDs
  const refreshingIdsRef = useRef<Set<string>>(new Set());

  function handleNewRender(result: ChatResult) {
    if (result.composed) {
      setCompositions((prev) =>
        result.isRerender
          ? [...prev.slice(0, -1), result.composed!]  // swap last — same data, different view
          : [...prev, result.composed!]               // new data — append
      );
      setActiveComposition(result.composed.compositionName);
      setAvailableCompositions(result.availableCompositions ?? []);
    }

    if (result.mutatedResources.length > 0) {
      // Determine toast message from the agent's text response
      const msg = result.text.trim() || `Updated: ${result.mutatedResources.join(", ")}`;
      showToast(msg, "success");
      notifyMutation(result.mutatedResources);
    }
  }

  // Per-composition stale check — runs whenever staleResources changes
  useEffect(() => {
    if (staleResources.size === 0 || compositions.length === 0) return;

    const staleCompIds = compositions
      .filter(
        (comp) =>
          comp.sourceResources.some((r) => staleResources.has(r)) &&
          !refreshingIdsRef.current.has(comp.compositionId)
      )
      .map((comp) => comp.compositionId);

    if (staleCompIds.length === 0) return;

    // Mark all as refreshing upfront
    staleCompIds.forEach((id) => refreshingIdsRef.current.add(id));
    setRefreshingIds((prev) => {
      const next = new Set(prev);
      staleCompIds.forEach((id) => next.add(id));
      return next;
    });

    // Refresh each stale composition independently
    Promise.all(
      staleCompIds.map(async (compositionId) => {
        try {
          const res = await fetch("/api/refresh", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ compositionId }),
          });
          const data = (await res.json()) as { composed: ComposedRender | null };
          return { compositionId, fresh: data.composed };
        } catch {
          return { compositionId, fresh: null };
        }
      })
    ).then((results) => {
      setCompositions((prev) => {
        let next = [...prev];
        const refreshedResources: string[] = [];
        for (const { compositionId, fresh } of results) {
          if (fresh) {
            next = next.map((c) => (c.compositionId === compositionId ? fresh : c));
            refreshedResources.push(...fresh.sourceResources);
          }
        }
        if (refreshedResources.length > 0) {
          clearStale([...new Set(refreshedResources)]);
        }
        return next;
      });

      // Clear refreshing flags
      staleCompIds.forEach((id) => refreshingIdsRef.current.delete(id));
      setRefreshingIds((prev) => {
        const next = new Set(prev);
        staleCompIds.forEach((id) => next.delete(id));
        return next;
      });
    });
  }, [staleResources, compositions, clearStale]);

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
      if (data.composed) {
        // Replace the last composition — pill cycling swaps the current view, it doesn't add one
        setCompositions((prev) => [...prev.slice(0, -1), data.composed!]);
        setActiveComposition(data.composed.compositionName);
      }
    } catch {
      setActiveComposition(compositions.at(-1)?.compositionName ?? "");
    } finally {
      setRerenderLoading(false);
    }
  }

  // The "active" composition for the pills/badge is the last one rendered
  const activeComposedItem = compositions.at(-1) ?? null;

  const handleClearAll = useCallback(() => {
    setCompositions([]);
    setAvailableCompositions([]);
    setActiveComposition("");
  }, []);

  return (
    <div style={styles.root}>
      <div style={styles.chatCol}>
        <ChatPanel onNewRender={handleNewRender} />
      </div>
      <div style={styles.renderCol}>
        <div style={styles.renderHeader}>
          <span>Preview</span>
          {compositions.length > 0 && (
            <button style={styles.clearBtn} onClick={handleClearAll}>
              Clear
            </button>
          )}
        </div>
        <RenderPanel
          compositions={compositions}
          activeComposition={activeComposition}
          availableCompositions={availableCompositions}
          rerenderLoading={rerenderLoading}
          refreshingIds={refreshingIds}
          onSelectComposition={handleSelectComposition}
        />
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
  root: { display: "flex", height: "100vh", fontFamily: "'Inter', system-ui, sans-serif", background: "#f8fafc" },
  chatCol: { width: 380, minWidth: 320, flexShrink: 0, display: "flex", flexDirection: "column" },
  renderCol: { flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
  renderHeader: {
    padding: "14px 20px", fontSize: 14, fontWeight: 600, color: "#1e293b",
    borderBottom: "1px solid #e2e8f0", background: "#fff", flexShrink: 0,
    display: "flex", alignItems: "center", justifyContent: "space-between",
  },
  clearBtn: {
    fontSize: 12, fontWeight: 500, color: "#64748b",
    background: "none", border: "1px solid #e2e8f0", borderRadius: 6,
    padding: "3px 10px", cursor: "pointer",
  },
};
