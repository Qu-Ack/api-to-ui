import { AreaChart as RechartsAreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

export interface AreaChartProps {
  title?: string;
  points: { x: string; y: number }[];
  xLabel?: string;
  yLabel?: string;
}

export function AreaChart({ title, points, xLabel, yLabel }: AreaChartProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
      {title && <div className="mb-4 text-sm font-semibold text-slate-800">{title}</div>}
      {points.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-400">No data to chart</div>
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <RechartsAreaChart
            data={points.map((p) => ({ name: p.x, value: p.y }))}
            margin={{ top: 4, right: 16, left: -8, bottom: xLabel ? 20 : 4 }}
          >
            <defs>
              <linearGradient id="frontendTemplateAreaGradient" x1="0" y1="0" x2="0" y2="1">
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
            <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 12 }} />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#2563eb"
              strokeWidth={2}
              fill="url(#frontendTemplateAreaGradient)"
              dot={false}
              activeDot={{ r: 4, fill: "#2563eb" }}
            />
          </RechartsAreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
