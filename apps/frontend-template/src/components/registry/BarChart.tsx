import {
  BarChart as RechartsBarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ResponsiveContainer,
} from "recharts";
import { CHART_PALETTE } from "./chartPalette.js";

export interface BarChartProps {
  title?: string;
  items: { label: string; value: number }[];
}

export function BarChart({ title, items }: BarChartProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
      {title && <div className="mb-4 text-sm font-semibold text-slate-800">{title}</div>}
      {items.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-400">No data to chart</div>
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <RechartsBarChart
            data={items.map((item) => ({ name: item.label, value: item.value }))}
            margin={{ top: 4, right: 16, left: -8, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ fill: "#f1f5f9" }} contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 12 }} />
            <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={60}>
              {items.map((_, i) => (
                <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
              ))}
            </Bar>
          </RechartsBarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
