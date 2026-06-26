import { useState } from "react";

interface JsonViewerProps {
  title?: string;
  data: unknown;
}

function JsonNode({ value, depth = 0 }: { value: unknown; depth?: number }) {
  const [collapsed, setCollapsed] = useState(depth > 1);

  if (value === null) return <span style={styles.null}>null</span>;
  if (typeof value === "boolean") return <span style={styles.bool}>{String(value)}</span>;
  if (typeof value === "number") return <span style={styles.number}>{value}</span>;
  if (typeof value === "string") return <span style={styles.string}>"{value}"</span>;

  if (Array.isArray(value)) {
    if (value.length === 0) return <span style={styles.bracket}>[]</span>;
    return (
      <span>
        <button style={styles.toggle} onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? "▶" : "▼"}
        </button>
        <span style={styles.bracket}>[</span>
        {collapsed ? (
          <span style={styles.ellipsis} onClick={() => setCollapsed(false)}>
            {value.length} items
          </span>
        ) : (
          <div style={{ paddingLeft: 16 }}>
            {value.map((v, i) => (
              <div key={i}>
                <JsonNode value={v} depth={depth + 1} />
                {i < value.length - 1 && <span style={styles.comma}>,</span>}
              </div>
            ))}
          </div>
        )}
        <span style={styles.bracket}>]</span>
      </span>
    );
  }

  if (typeof value === "object") {
    const entries = Object.entries(value as object);
    if (entries.length === 0) return <span style={styles.bracket}>{"{}"}</span>;
    return (
      <span>
        <button style={styles.toggle} onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? "▶" : "▼"}
        </button>
        <span style={styles.bracket}>{"{"}</span>
        {collapsed ? (
          <span style={styles.ellipsis} onClick={() => setCollapsed(false)}>
            {entries.length} keys
          </span>
        ) : (
          <div style={{ paddingLeft: 16 }}>
            {entries.map(([k, v], i) => (
              <div key={k}>
                <span style={styles.key}>"{k}"</span>
                <span style={styles.colon}>: </span>
                <JsonNode value={v} depth={depth + 1} />
                {i < entries.length - 1 && <span style={styles.comma}>,</span>}
              </div>
            ))}
          </div>
        )}
        <span style={styles.bracket}>{"}"}</span>
      </span>
    );
  }

  return <span>{String(value)}</span>;
}

export function JsonViewer({ title, data }: JsonViewerProps) {
  return (
    <div style={styles.wrapper}>
      {title && <h3 style={styles.title}>{title}</h3>}
      <div style={styles.pre}>
        <JsonNode value={data} depth={0} />
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: { width: "100%" },
  title: { margin: "0 0 8px", fontSize: 14, fontWeight: 600, color: "#1e293b" },
  pre: {
    fontFamily: "'Fira Mono', 'Cascadia Code', monospace", fontSize: 12,
    lineHeight: 1.6, background: "#1e293b", color: "#e2e8f0",
    padding: 16, borderRadius: 8, overflowX: "auto",
  },
  null:    { color: "#94a3b8" },
  bool:    { color: "#f97316" },
  number:  { color: "#34d399" },
  string:  { color: "#a5f3fc" },
  key:     { color: "#93c5fd" },
  colon:   { color: "#94a3b8" },
  comma:   { color: "#94a3b8" },
  bracket: { color: "#e2e8f0" },
  ellipsis: { color: "#fbbf24", cursor: "pointer", margin: "0 4px" },
  toggle: {
    background: "none", border: "none", cursor: "pointer",
    color: "#64748b", fontSize: 10, padding: "0 4px 0 0", verticalAlign: "middle",
  },
};
