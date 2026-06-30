import type { ActiveLayout, LayoutSlotState, RenderInstruction } from "../types";
import { DataTable } from "./registry/DataTable";
import { DetailCard } from "./registry/DetailCard";
import { ConfirmationBanner } from "./registry/ConfirmationBanner";
import { StatsList } from "./registry/StatsList";
import { NumberCard } from "./registry/NumberCard";
import { BarChart } from "./registry/BarChart";
import { PieChart } from "./registry/PieChart";
import { KanbanBoard } from "./registry/KanbanBoard";
import { EmptyState } from "./registry/EmptyState";
import { JsonViewer } from "./registry/JsonViewer";
import { LineChart } from "./registry/LineChart";
import { AreaChart } from "./registry/AreaChart";
import { ScatterPlot } from "./registry/ScatterPlot";
import { MetricGrid } from "./registry/MetricGrid";
import { Timeline } from "./registry/Timeline";

// ── Component renderer ────────────────────────────────────────────────────────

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
    case "NumberCard":
      return (
        <NumberCard
          key={key}
          label={(props.label as string) ?? ""}
          value={(props.value as number) ?? 0}
          unit={props.unit as string | undefined}
        />
      );
    case "BarChart":
      return (
        <BarChart
          key={key}
          title={props.title as string | undefined}
          items={(props.items as { label: string; value: number }[]) ?? []}
        />
      );
    case "PieChart":
      return (
        <PieChart
          key={key}
          title={props.title as string | undefined}
          items={(props.items as { label: string; value: number }[]) ?? []}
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
    case "LineChart":
      return (
        <LineChart
          key={key}
          title={props.title as string | undefined}
          points={(props.points as { x: string; y: number }[]) ?? []}
          xLabel={props.xLabel as string | undefined}
          yLabel={props.yLabel as string | undefined}
        />
      );
    case "AreaChart":
      return (
        <AreaChart
          key={key}
          title={props.title as string | undefined}
          points={(props.points as { x: string; y: number }[]) ?? []}
          xLabel={props.xLabel as string | undefined}
          yLabel={props.yLabel as string | undefined}
        />
      );
    case "ScatterPlot":
      return (
        <ScatterPlot
          key={key}
          title={props.title as string | undefined}
          points={(props.points as { x: number; y: number; label?: string }[]) ?? []}
          xLabel={props.xLabel as string | undefined}
          yLabel={props.yLabel as string | undefined}
        />
      );
    case "MetricGrid":
      return (
        <MetricGrid
          key={key}
          title={props.title as string | undefined}
          metrics={
            (props.metrics as { label: string; value: string; trend?: "up" | "down" | "neutral" }[]) ?? []
          }
        />
      );
    case "Timeline":
      return (
        <Timeline
          key={key}
          title={props.title as string | undefined}
          events={
            (props.events as { time: string; title: string; description?: string; tag?: string }[]) ?? []
          }
        />
      );
    default:
      return null;
  }
}

// ── Empty slot placeholder ────────────────────────────────────────────────────

function EmptySlot({ row, col }: { row: number; col: number }) {
  return (
    <div style={slotStyles.empty}>
      <span style={slotStyles.emptyCoord}>{row},{col}</span>
    </div>
  );
}

// ── Error slot ────────────────────────────────────────────────────────────────

function ErrorSlot({
  slotId,
  errorMessage,
  onRetry,
}: {
  slotId: string;
  errorMessage: string;
  onRetry: (slotId: string, errorMessage: string) => void;
}) {
  return (
    <div style={slotStyles.error}>
      <span style={slotStyles.errorIcon}>⚠</span>
      <p style={slotStyles.errorText}>{errorMessage}</p>
      <button
        style={slotStyles.retryBtn}
        onClick={() => onRetry(slotId, errorMessage)}
        title="Re-run the component selection for this slot"
      >
        ↺ Retry
      </button>
    </div>
  );
}

// ── Slot wrapper ──────────────────────────────────────────────────────────────

function GridSlot({
  slot,
  isRefreshing,
  onRetry,
}: {
  slot: LayoutSlotState;
  isRefreshing: boolean;
  onRetry: (slotId: string, errorMessage: string) => void;
}) {
  if (slot.renderError) {
    return <ErrorSlot slotId={slot.slotId} errorMessage={slot.renderError} onRetry={onRetry} />;
  }

  if (!slot.render) {
    return <EmptySlot row={slot.row} col={slot.col} />;
  }

  return (
    <div style={slotStyles.filled}>
      {isRefreshing && (
        <div style={slotStyles.refreshOverlay}>
          <span style={slotStyles.refreshSpinner}>↻</span>
          <span style={slotStyles.refreshLabel}>Refreshing…</span>
        </div>
      )}
      <div style={{ opacity: isRefreshing ? 0.4 : 1, transition: "opacity 0.2s", height: "100%", overflowY: "auto" }}>
        {renderComponent(slot.render, `${slot.slotId}-${slot.render.component}`)}
      </div>
    </div>
  );
}

// ── Grid 2×2 layout ───────────────────────────────────────────────────────────

function Grid2x2Layout({
  layout,
  isRefreshing,
  onRetry,
}: {
  layout: ActiveLayout;
  isRefreshing: boolean;
  onRetry: (slotId: string, errorMessage: string) => void;
}) {
  const sorted = [...layout.slots].sort((a, b) =>
    a.row !== b.row ? a.row - b.row : a.col - b.col
  );

  return (
    <div style={gridStyles.container}>
      {sorted.map((slot) => (
        <GridSlot key={slot.slotId} slot={slot} isRefreshing={isRefreshing} onRetry={onRetry} />
      ))}
    </div>
  );
}

// ── Public component ──────────────────────────────────────────────────────────

interface LayoutPanelProps {
  activeLayout: ActiveLayout | null;
  isRefreshing: boolean;
  onRetrySlot: (slotId: string, errorMessage: string) => void;
}

export function LayoutPanel({ activeLayout, isRefreshing, onRetrySlot }: LayoutPanelProps) {
  if (!activeLayout) {
    return (
      <div style={panelStyles.empty}>
        <div style={panelStyles.placeholderIcon}>⬜</div>
        <p style={panelStyles.placeholderText}>
          UI will appear here when you query the API
        </p>
      </div>
    );
  }

  return (
    <div style={panelStyles.panel}>
      <Grid2x2Layout layout={activeLayout} isRefreshing={isRefreshing} onRetry={onRetrySlot} />
    </div>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const panelStyles: Record<string, React.CSSProperties> = {
  panel: {
    height: "100%",
    boxSizing: "border-box",
    overflow: "hidden",
  },
  empty: {
    height: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    color: "#94a3b8",
  },
  placeholderIcon: { fontSize: 40, marginBottom: 12, opacity: 0.3 },
  placeholderText: { fontSize: 13, textAlign: "center", maxWidth: 200, lineHeight: 1.6 },
};

const gridStyles: Record<string, React.CSSProperties> = {
  container: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gridTemplateRows: "1fr 1fr",
    gap: 2,                    // gap color = grid lines
    background: "#e2e8f0",     // the line color
    height: "100%",
    boxSizing: "border-box",
  },
};

const slotStyles: Record<string, React.CSSProperties> = {
  filled: {
    position: "relative",
    background: "#fff",
    padding: 16,
    overflow: "hidden",
  },
  empty: {
    background: "#f8fafc",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    border: "none",
  },
  emptyCoord: {
    fontSize: 11,
    fontWeight: 600,
    color: "#cbd5e1",
    letterSpacing: "0.1em",
    fontFamily: "monospace",
  },
  error: {
    background: "#fff7f7",
    border: "1px solid #fecaca",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 20,
    textAlign: "center",
  },
  errorIcon: { fontSize: 22, color: "#ef4444" },
  errorText: {
    fontSize: 11,
    color: "#7f1d1d",
    lineHeight: 1.5,
    maxWidth: 240,
    margin: 0,
  },
  retryBtn: {
    marginTop: 4,
    padding: "5px 14px",
    fontSize: 12,
    fontWeight: 600,
    color: "#fff",
    background: "#ef4444",
    border: "none",
    borderRadius: 6,
    cursor: "pointer",
  },
  refreshOverlay: {
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    zIndex: 10,
    pointerEvents: "none",
    background: "rgba(255,255,255,0.6)",
  },
  refreshSpinner: { fontSize: 18, color: "#2563eb" },
  refreshLabel: { fontSize: 12, color: "#2563eb", fontWeight: 500 },
};
