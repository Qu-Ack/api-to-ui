import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Label } from "recharts";

export interface ScatterPlotProps {
  title?: string;
  points: { x: number; y: number; label?: string }[];
  xLabel?: string;
  yLabel?: string;
}

export function ScatterPlot({ title, points, xLabel, yLabel }: ScatterPlotProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
      {title && <div className="mb-4 text-sm font-semibold text-slate-800">{title}</div>}
      {points.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-400">No data to plot</div>
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <ScatterChart margin={{ top: 4, right: 16, left: -8, bottom: xLabel ? 20 : 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="x" type="number" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} name={xLabel}>
              {xLabel && <Label value={xLabel} position="insideBottom" offset={-8} fontSize={11} fill="#94a3b8" />}
            </XAxis>
            <YAxis dataKey="y" type="number" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} name={yLabel}>
              {yLabel && <Label value={yLabel} angle={-90} position="insideLeft" offset={10} fontSize={11} fill="#94a3b8" />}
            </YAxis>
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 12 }}
              formatter={(value, name, item) => {
                const label = (item?.payload as { label?: string } | undefined)?.label;
                return [label ? `${value} (${label})` : value, name];
              }}
            />
            <Scatter data={points} fill="#2563eb" opacity={0.7} />
          </ScatterChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
