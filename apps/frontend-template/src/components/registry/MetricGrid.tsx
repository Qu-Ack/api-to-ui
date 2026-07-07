export interface MetricGridItem {
  label: string;
  value: string;
  trend?: "up" | "down" | "neutral";
}

export interface MetricGridProps {
  title?: string;
  metrics: MetricGridItem[];
}

const TREND_CONFIG: Record<NonNullable<MetricGridItem["trend"]>, { arrow: string; className: string }> = {
  up: { arrow: "↑", className: "text-green-600" },
  down: { arrow: "↓", className: "text-red-600" },
  neutral: { arrow: "→", className: "text-slate-400" },
};

export function MetricGrid({ title, metrics }: MetricGridProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
      {title && <div className="mb-4 text-sm font-semibold text-slate-800">{title}</div>}
      {metrics.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-400">No metrics available</div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-3">
          {metrics.map((m, i) => {
            const trend = m.trend ? TREND_CONFIG[m.trend] : null;
            return (
              <div key={i} className="flex flex-col gap-1.5 rounded-lg bg-slate-50 px-4 py-3.5">
                <div className="flex items-center gap-1.5 text-xl font-bold leading-none text-slate-800">
                  {m.value}
                  {trend && <span className={`text-base font-bold ${trend.className}`}>{trend.arrow}</span>}
                </div>
                <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{m.label}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
