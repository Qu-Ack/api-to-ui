import type { ComposedRender, RenderInstruction } from "../types";
import { DataTable } from "./registry/DataTable";
import { DetailCard } from "./registry/DetailCard";
import { ConfirmationBanner } from "./registry/ConfirmationBanner";
import { StatsList } from "./registry/StatsList";
import { StatsChart } from "./registry/StatsChart";
import { KanbanBoard } from "./registry/KanbanBoard";
import { EmptyState } from "./registry/EmptyState";
import { JsonViewer } from "./registry/JsonViewer";

function renderComponent(instruction: RenderInstruction, key: string) {
  const { component, props } = instruction;

  switch (component) {
    case "DataTable":
      return (
        <DataTable
          key={key}
          title={props.title as string | undefined}
          columns={(props.columns as string[]) ?? []}
          rows={(props.rows as Record<string, string>[]) ?? []}
          emptyMessage={props.emptyMessage as string | undefined}
          displayAs={(props.displayAs as "table" | "cards") ?? "table"}
        />
      );
    case "DetailCard":
      return (
        <DetailCard
          key={key}
          title={props.title as string | undefined}
          fields={(props.fields as { label: string; value: string }[]) ?? []}
        />
      );
    case "ConfirmationBanner":
      return (
        <ConfirmationBanner
          key={key}
          type={(props.type as "success" | "error" | "info") ?? "info"}
          message={(props.message as string) ?? ""}
          details={props.details as string | undefined}
        />
      );
    case "StatsList":
      return (
        <StatsList
          key={key}
          title={props.title as string | undefined}
          items={(props.items as { label: string; value: string }[]) ?? []}
        />
      );
    case "StatsChart":
      return (
        <StatsChart
          key={key}
          title={props.title as string | undefined}
          items={(props.items as { label: string; value: number }[]) ?? []}
          type={(props.type as "bar" | "pie") ?? "bar"}
        />
      );
    case "KanbanBoard":
      return (
        <KanbanBoard
          key={key}
          title={props.title as string | undefined}
          columns={
            (props.columns as {
              name: string;
              cards: { title: string; subtitle?: string; tags?: string[] }[];
            }[]) ?? []
          }
        />
      );
    case "EmptyState":
      return (
        <EmptyState
          key={key}
          message={(props.message as string) ?? "No results"}
          hint={props.hint as string | undefined}
        />
      );
    case "JsonViewer":
      return (
        <JsonViewer
          key={key}
          title={props.title as string | undefined}
          data={props.data}
        />
      );
    default:
      return null;
  }
}

function StackLayout({ renders }: { renders: RenderInstruction[] }) {
  return (
    <div style={layoutStyles.stack}>
      {renders.map((r, i) => (
        <div key={`${r.slot}-${i}`} style={layoutStyles.stackItem}>
          {renderComponent(r, `${r.slot}-${i}`)}
        </div>
      ))}
    </div>
  );
}

function Grid2ColLayout({ renders }: { renders: RenderInstruction[] }) {
  return (
    <div style={layoutStyles.grid2col}>
      {renders.map((r, i) => (
        <div key={`${r.slot}-${i}`}>
          {renderComponent(r, `${r.slot}-${i}`)}
        </div>
      ))}
    </div>
  );
}

function SidebarMainLayout({ renders }: { renders: RenderInstruction[] }) {
  const [sidebar, ...main] = renders;
  return (
    <div style={layoutStyles.sidebarMain}>
      <div style={layoutStyles.sidebar}>
        {sidebar && renderComponent(sidebar, `${sidebar.slot}-0`)}
      </div>
      <div style={layoutStyles.mainArea}>
        {main.map((r, i) => (
          <div key={`${r.slot}-${i}`} style={layoutStyles.stackItem}>
            {renderComponent(r, `${r.slot}-${i}`)}
          </div>
        ))}
      </div>
    </div>
  );
}

function CompositionBlock({
  comp,
  isRefreshing,
}: {
  comp: ComposedRender;
  isRefreshing: boolean;
}) {
  const { layout, renders } = comp;

  return (
    <div style={styles.compositionBlock}>
      {/* Per-composition refresh overlay */}
      {isRefreshing && (
        <div style={styles.refreshOverlay}>
          <span style={styles.refreshSpinner}>↻</span>
          <span style={styles.refreshLabel}>Refreshing…</span>
        </div>
      )}
      <div style={{ opacity: isRefreshing ? 0.4 : 1, transition: "opacity 0.2s" }}>
        {layout === "grid-2col" ? (
          <Grid2ColLayout renders={renders} />
        ) : layout === "sidebar-main" ? (
          <SidebarMainLayout renders={renders} />
        ) : (
          <StackLayout renders={renders} />
        )}
      </div>
    </div>
  );
}

interface RenderPanelProps {
  compositions: ComposedRender[];
  availableCompositions: string[];
  activeComposition: string;
  rerenderLoading: boolean;
  refreshingIds: Set<string>;
  onSelectComposition: (name: string) => void;
}

export function RenderPanel({
  compositions,
  availableCompositions,
  activeComposition,
  rerenderLoading,
  refreshingIds,
  onSelectComposition,
}: RenderPanelProps) {
  const showPills = availableCompositions.length > 1;

  const pillBar = showPills ? (
    <div style={styles.pills}>
      {availableCompositions.map((name) => {
        const isActive = name === activeComposition;
        const isLoading = rerenderLoading && isActive;
        return (
          <button
            key={name}
            style={isActive ? styles.pillActive : styles.pill}
            onClick={() => !rerenderLoading && onSelectComposition(name)}
            disabled={rerenderLoading && !isActive}
            title={name}
          >
            {isLoading ? "…" : name}
          </button>
        );
      })}
    </div>
  ) : activeComposition ? (
    <div style={styles.badge}>{activeComposition}</div>
  ) : null;

  if (compositions.length === 0) {
    return (
      <div style={styles.emptyPanel}>
        {pillBar && <div style={styles.pillBarStandalone}>{pillBar}</div>}
        <div style={styles.placeholder}>
          <div style={styles.placeholderIcon}>⬜</div>
          <p style={styles.placeholderText}>
            {availableCompositions.length > 1
              ? "Click a view above to render the data"
              : "UI will appear here when you query the API"}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.panel}>
      {pillBar}
      <div style={styles.compositionList}>
        {compositions.map((comp) => (
          <CompositionBlock
            key={comp.compositionId}
            comp={comp}
            isRefreshing={refreshingIds.has(comp.compositionId)}
          />
        ))}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  panel: { padding: 20, height: "100%", overflowY: "auto", boxSizing: "border-box" },
  emptyPanel: { height: "100%", display: "flex", flexDirection: "column" },
  pillBarStandalone: { padding: "16px 20px 0", flexShrink: 0 },
  compositionList: { display: "flex", flexDirection: "column", gap: 24, marginTop: 12 },
  compositionBlock: { position: "relative" },
  refreshOverlay: {
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    zIndex: 10,
    pointerEvents: "none",
  },
  refreshSpinner: {
    fontSize: 18,
    color: "#2563eb",
    animation: "spin 1s linear infinite",
    display: "inline-block",
  },
  refreshLabel: { fontSize: 12, color: "#2563eb", fontWeight: 500 },
  pills: { display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 16 },
  pill: {
    padding: "4px 12px", borderRadius: 20, fontSize: 11, fontWeight: 500,
    cursor: "pointer", border: "1px solid #cbd5e1", background: "#fff",
    color: "#475569", letterSpacing: "0.03em", transition: "all 0.1s",
  },
  pillActive: {
    padding: "4px 12px", borderRadius: 20, fontSize: 11, fontWeight: 600,
    cursor: "default", border: "1px solid #2563eb", background: "#2563eb",
    color: "#fff", letterSpacing: "0.03em",
  },
  badge: {
    display: "inline-block", marginBottom: 16,
    padding: "2px 10px", borderRadius: 20,
    fontSize: 11, fontWeight: 600, letterSpacing: "0.05em",
    background: "#eff6ff", color: "#2563eb", border: "1px solid #bfdbfe",
    textTransform: "uppercase",
  },
  placeholder: {
    height: "100%", display: "flex", flexDirection: "column",
    alignItems: "center", justifyContent: "center", color: "#94a3b8",
  },
  placeholderIcon: { fontSize: 40, marginBottom: 12, opacity: 0.3 },
  placeholderText: { fontSize: 13, textAlign: "center", maxWidth: 200, lineHeight: 1.6 },
};

const layoutStyles: Record<string, React.CSSProperties> = {
  stack: { display: "flex", flexDirection: "column", gap: 16 },
  stackItem: {},
  grid2col: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 },
  sidebarMain: { display: "flex", gap: 16 },
  sidebar: { width: 200, flexShrink: 0 },
  mainArea: { flex: 1, display: "flex", flexDirection: "column", gap: 16 },
};
