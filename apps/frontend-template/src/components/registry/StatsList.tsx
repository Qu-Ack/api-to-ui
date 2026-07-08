export interface StatsItem {
  label: string;
  value: string;
}

export interface StatsListProps {
  title?: string;
  items: StatsItem[];
}

export function StatsList({ title, items }: StatsListProps) {
  return (
    <div className="w-full">
      {title && <h3 className="mb-2.5 text-sm font-semibold text-slate-800">{title}</h3>}
      <div className="flex flex-wrap gap-2">
        {items.map((item, i) => (
          <div
            key={i}
            className="flex min-w-20 flex-1 basis-20 flex-col items-center rounded-lg border border-slate-200 bg-slate-50 px-4 py-3"
          >
            <span className="text-xl font-bold leading-tight text-slate-800">{item.value}</span>
            <span className="mt-1 text-center text-xs text-slate-500">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
