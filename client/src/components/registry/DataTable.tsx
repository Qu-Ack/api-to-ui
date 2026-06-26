interface DataTableProps {
  title?: string;
  columns: string[];
  rows: Record<string, string>[];
  emptyMessage?: string;
  displayAs?: "table" | "cards";
}

function CardsView({ columns, rows, emptyMessage }: Omit<DataTableProps, "title" | "displayAs">) {
  if (rows.length === 0) {
    return <p style={styles.empty}>{emptyMessage ?? "No items found."}</p>;
  }
  return (
    <div style={cardStyles.grid}>
      {rows.map((row, i) => (
        <div key={i} style={cardStyles.card}>
          {columns.map((col) => (
            <div key={col} style={cardStyles.field}>
              <span style={cardStyles.label}>{col}</span>
              <span style={cardStyles.value}>{row[col] ?? "—"}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function DataTable({
  title,
  columns,
  rows,
  emptyMessage = "No items found.",
  displayAs = "table",
}: DataTableProps) {
  return (
    <div style={styles.wrapper}>
      {title && <h3 style={styles.title}>{title}</h3>}
      {displayAs === "cards" ? (
        <CardsView columns={columns} rows={rows} emptyMessage={emptyMessage} />
      ) : rows.length === 0 ? (
        <p style={styles.empty}>{emptyMessage}</p>
      ) : (
        <div style={styles.tableWrapper}>
          <table style={styles.table}>
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col} style={styles.th}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} style={i % 2 === 0 ? styles.trEven : styles.trOdd}>
                  {columns.map((col) => (
                    <td key={col} style={styles.td}>{row[col] ?? "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: { width: "100%" },
  title: { margin: "0 0 10px", fontSize: 14, fontWeight: 600, color: "#1e293b" },
  empty: { color: "#94a3b8", fontSize: 13, textAlign: "center", padding: "24px 0" },
  tableWrapper: { overflowX: "auto", borderRadius: 8, border: "1px solid #e2e8f0" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: {
    padding: "8px 12px", textAlign: "left", fontSize: 12, fontWeight: 600,
    color: "#64748b", background: "#f8fafc", borderBottom: "1px solid #e2e8f0",
    whiteSpace: "nowrap",
  },
  td: { padding: "8px 12px", color: "#334155", borderBottom: "1px solid #f1f5f9" },
  trEven: { background: "#fff" },
  trOdd: { background: "#fafafa" },
};

const cardStyles: Record<string, React.CSSProperties> = {
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 },
  card: {
    border: "1px solid #e2e8f0", borderRadius: 10, padding: "12px 14px",
    background: "#fff", display: "flex", flexDirection: "column", gap: 6,
  },
  field: { display: "flex", flexDirection: "column", gap: 1 },
  label: { fontSize: 10, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" },
  value: { fontSize: 13, color: "#1e293b", wordBreak: "break-word" },
};
