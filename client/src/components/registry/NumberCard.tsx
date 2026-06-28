export interface NumberCardProps {
  label: string;
  value: number;
  unit?: string;
}

export function NumberCard({ label, value, unit }: NumberCardProps) {
  const formatted = typeof value === "number" && !isNaN(value)
    ? value.toLocaleString()
    : String(value);

  return (
    <div style={styles.card}>
      <div style={styles.value}>
        {formatted}
        {unit && <span style={styles.unit}>{unit}</span>}
      </div>
      <div style={styles.label}>{label}</div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: "24px 28px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 120,
  },
  value: {
    fontSize: 52,
    fontWeight: 800,
    color: "#1e293b",
    lineHeight: 1,
    letterSpacing: "-0.02em",
  },
  unit: {
    fontSize: 22,
    fontWeight: 500,
    color: "#64748b",
    marginLeft: 6,
  },
  label: {
    fontSize: 14,
    color: "#64748b",
    marginTop: 10,
    textAlign: "center",
    fontWeight: 500,
  },
};
