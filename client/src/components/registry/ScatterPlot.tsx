import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Label,
} from "recharts";

export interface ScatterPlotProps {
  title?: string;
  points: { x: number; y: number; label?: string }[];
  xLabel?: string;
  yLabel?: string;
}

export function ScatterPlot({ title, points, xLabel, yLabel }: ScatterPlotProps) {
  if (points.length === 0) {
    return (
      <div style={styles.card}>
        {title && <div style={styles.title}>{title}</div>}
        <div style={styles.empty}>No data to plot</div>
      </div>
    );
  }

  return (
    <div style={styles.card}>
      {title && <div style={styles.title}>{title}</div>}
      <ResponsiveContainer width="100%" height={240}>
        <ScatterChart margin={{ top: 4, right: 16, left: -8, bottom: xLabel ? 20 : 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis
            dataKey="x"
            type="number"
            tick={{ fontSize: 11, fill: "#64748b" }}
            axisLine={false}
            tickLine={false}
            name={xLabel}
          >
            {xLabel && <Label value={xLabel} position="insideBottom" offset={-8} fontSize={11} fill="#94a3b8" />}
          </XAxis>
          <YAxis
            dataKey="y"
            type="number"
            tick={{ fontSize: 11, fill: "#64748b" }}
            axisLine={false}
            tickLine={false}
            name={yLabel}
          >
            {yLabel && <Label value={yLabel} angle={-90} position="insideLeft" offset={10} fontSize={11} fill="#94a3b8" />}
          </YAxis>
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 12 }}
            formatter={(value, name, props) => {
              const label = props.payload?.label;
              return [label ? `${value} (${label})` : value, name];
            }}
          />
          <Scatter data={points} fill="#2563eb" opacity={0.7} />
        </ScatterChart>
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
