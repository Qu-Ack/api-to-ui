import type { ComposedRender, RenderInstruction } from "../types";
import { DataTable } from "./registry/DataTable";
import { DetailCard } from "./registry/DetailCard";
import { ConfirmationBanner } from "./registry/ConfirmationBanner";
import { StatsList } from "./registry/StatsList";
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

interface RenderPanelProps {
  composed: ComposedRender | null;
}

export function RenderPanel({ composed }: RenderPanelProps) {
  if (!composed || composed.renders.length === 0) {
    return (
      <div style={styles.placeholder}>
        <div style={styles.placeholderIcon}>⬜</div>
        <p style={styles.placeholderText}>UI will appear here when you query the API</p>
      </div>
    );
  }

  const { layout, renders, compositionName } = composed;

  return (
    <div style={styles.panel}>
      <div style={styles.badge}>{compositionName}</div>
      {layout === "grid-2col" ? (
        <Grid2ColLayout renders={renders} />
      ) : layout === "sidebar-main" ? (
        <SidebarMainLayout renders={renders} />
      ) : (
        <StackLayout renders={renders} />
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  panel: { padding: 20, height: "100%", overflowY: "auto", boxSizing: "border-box" },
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
