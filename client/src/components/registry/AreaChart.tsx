import {
  AreaChart as RechartsAreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

export interface AreaChartProps {
  title?: string;
  points: { x: string; y: number }[];
  xLabel?: string;
  yLabel?: string;
}

export function AreaChart({ title, points, xLabel, yLabel }: AreaChartProps) {
  if (points.length === 0) {
    return (
      <div style={styles.card}>
        {title && <div style={styles.title}>{title}</div>}
        <div style={styles.empty}>No data to chart</div>
      </div>
    );
  }

  const data = points.map((p) => ({ name: p.x, value: p.y }));

  return (
    <div style={styles.card}>
      {title && <div style={styles.title}>{title}</div>}
      <ResponsiveContainer width="100%" height={240}>
        <RechartsAreaChart data={data} margin={{ top: 4, right: 16, left: -8, bottom: xLabel ? 20 : 4 }}>
          <defs>
            <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#2563eb" stopOpacity={0.15} />
              <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 11, fill: "#64748b" }}
            axisLine={false}
            tickLine={false}
            label={xLabel ? { value: xLabel, position: "insideBottom", offset: -8, fontSize: 11, fill: "#94a3b8" } : undefined}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "#64748b" }}
            axisLine={false}
            tickLine={false}
            label={yLabel ? { value: yLabel, angle: -90, position: "insideLeft", offset: 10, fontSize: 11, fill: "#94a3b8" } : undefined}
          />
          <Tooltip
            contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 12 }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="#2563eb"
            strokeWidth={2}
            fill="url(#areaGradient)"
            dot={false}
            activeDot={{ r: 4, fill: "#2563eb" }}
          />
        </RechartsAreaChart>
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
  title: { fontSize: 14, fontWeight: 600, color: "#1e293b", marginBottom: 16 },
  empty: { textAlign: "center", color: "#94a3b8", fontSize: 13, padding: "40px 0" },
};
