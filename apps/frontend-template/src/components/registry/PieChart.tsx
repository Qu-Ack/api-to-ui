import { PieChart as RechartsPieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { CHART_PALETTE } from "./chartPalette.js";

export interface PieChartProps {
  title?: string;
  items: { label: string; value: number }[];
}

export function PieChart({ title, items }: PieChartProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
      {title && <div className="mb-4 text-sm font-semibold text-slate-800">{title}</div>}
      {items.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-400">No data to chart</div>
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <RechartsPieChart>
            <Pie
              data={items.map((item) => ({ name: item.label, value: item.value }))}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              outerRadius={90}
              label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
            >
              {items.map((_, i) => (
                <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => [v, "Count"]} />
            <Legend />
          </RechartsPieChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
