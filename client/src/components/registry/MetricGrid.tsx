export interface MetricGridProps {
  title?: string;
  metrics: { label: string; value: string; trend?: "up" | "down" | "neutral" }[];
}

const TREND_CONFIG = {
  up:      { arrow: "↑", color: "#16a34a" },
  down:    { arrow: "↓", color: "#dc2626" },
  neutral: { arrow: "→", color: "#94a3b8" },
};

export function MetricGrid({ title, metrics }: MetricGridProps) {
  if (metrics.length === 0) {
    return (
      <div style={styles.card}>
        {title && <div style={styles.title}>{title}</div>}
        <div style={styles.empty}>No metrics available</div>
      </div>
    );
  }

  return (
    <div style={styles.card}>
      {title && <div style={styles.title}>{title}</div>}
      <div style={styles.grid}>
        {metrics.map((m, i) => {
          const trend = m.trend ? TREND_CONFIG[m.trend] : null;
          return (
            <div key={i} style={styles.tile}>
              <div style={styles.metricValue}>
                {m.value}
                {trend && (
                  <span style={{ ...styles.trendArrow, color: trend.color }}>
                    {trend.arrow}
                  </span>
                )}
              </div>
              <div style={styles.metricLabel}>{m.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: "16px 20px",
  },
  title: {
    fontSize: 14,
    fontWeight: 600,
    color: "#1e293b",
    marginBottom: 16,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))",
    gap: 12,
  },
  tile: {
    background: "#f8fafc",
    borderRadius: 10,
    padding: "14px 16px",
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  metricValue: {
    fontSize: 22,
    fontWeight: 700,
    color: "#1e293b",
    lineHeight: 1,
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  trendArrow: {
    fontSize: 16,
    fontWeight: 700,
  },
  metricLabel: {
    fontSize: 11,
    color: "#64748b",
    fontWeight: 500,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  empty: { textAlign: "center", color: "#94a3b8", fontSize: 13, padding: "40px 0" },
};
