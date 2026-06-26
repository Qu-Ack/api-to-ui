interface StatsItem {
  label: string;
  value: string;
}

interface StatsListProps {
  title?: string;
  items: StatsItem[];
}

export function StatsList({ title, items }: StatsListProps) {
  return (
    <div style={styles.wrapper}>
      {title && <h3 style={styles.title}>{title}</h3>}
      <div style={styles.grid}>
        {items.map((item, i) => (
          <div key={i} style={styles.card}>
            <span style={styles.value}>{item.value}</span>
            <span style={styles.label}>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: { width: "100%" },
  title: { margin: "0 0 10px", fontSize: 14, fontWeight: 600, color: "#1e293b" },
  grid: { display: "flex", flexWrap: "wrap", gap: 8 },
  card: {
    flex: "1 1 80px", display: "flex", flexDirection: "column", alignItems: "center",
    padding: "12px 16px", borderRadius: 8, background: "#f8fafc",
    border: "1px solid #e2e8f0", minWidth: 80,
  },
  value: { fontSize: 22, fontWeight: 700, color: "#1e293b", lineHeight: 1.2 },
  label: { fontSize: 11, color: "#64748b", marginTop: 4, textAlign: "center" },
};
