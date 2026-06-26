interface Field {
  label: string;
  value: string;
}

interface DetailCardProps {
  title?: string;
  fields: Field[];
}

export function DetailCard({ title, fields }: DetailCardProps) {
  return (
    <div style={styles.card}>
      {title && <h3 style={styles.title}>{title}</h3>}
      <dl style={styles.dl}>
        {fields.map((f, i) => (
          <div key={i} style={i < fields.length - 1 ? styles.rowBorder : styles.row}>
            <dt style={styles.dt}>{f.label}</dt>
            <dd style={styles.dd}>{f.value || "—"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    border: "1px solid #e2e8f0", borderRadius: 10, overflow: "hidden", width: "100%",
  },
  title: {
    margin: 0, padding: "12px 16px", fontSize: 14, fontWeight: 600,
    color: "#1e293b", background: "#f8fafc", borderBottom: "1px solid #e2e8f0",
  },
  dl: { margin: 0 },
  row: { display: "flex", padding: "10px 16px" },
  rowBorder: { display: "flex", padding: "10px 16px", borderBottom: "1px solid #f1f5f9" },
  dt: { width: 140, minWidth: 140, fontSize: 12, fontWeight: 600, color: "#64748b", paddingRight: 12 },
  dd: { margin: 0, fontSize: 13, color: "#334155", flex: 1, wordBreak: "break-word" },
};
