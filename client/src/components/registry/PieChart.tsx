import {
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

export interface PieChartProps {
  title?: string;
  items: { label: string; value: number }[];
}

const PALETTE = [
  "#2563eb", "#16a34a", "#d97706", "#dc2626", "#7c3aed",
  "#0891b2", "#be185d", "#65a30d", "#ea580c", "#6366f1",
];

export function PieChart({ title, items }: PieChartProps) {
  if (items.length === 0) {
    return (
      <div style={styles.card}>
        {title && <div style={styles.title}>{title}</div>}
        <div style={styles.empty}>No data to chart</div>
      </div>
    );
  }

  const data = items.map((item) => ({ name: item.label, value: item.value }));

  return (
    <div style={styles.card}>
      {title && <div style={styles.title}>{title}</div>}
      <ResponsiveContainer width="100%" height={260}>
        <RechartsPieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            outerRadius={90}
            label={({ name, percent }) =>
              `${name} ${(percent * 100).toFixed(0)}%`
            }
          >
            {data.map((_, i) => (
              <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(v: number) => [v, "Count"]} />
          <Legend />
        </RechartsPieChart>
      </ResponsiveContainer>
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
  empty: {
    textAlign: "center",
    color: "#94a3b8",
    fontSize: 13,
    padding: "40px 0",
  },
};
