export interface NumberCardProps {
  label: string;
  value: number;
  unit?: string;
}

export function NumberCard({ label, value, unit }: NumberCardProps) {
  const formatted = typeof value === "number" && !isNaN(value) ? value.toLocaleString() : String(value);

  return (
    <div className="flex min-h-[120px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-7 py-6">
      <div className="text-5xl font-extrabold leading-none tracking-tight text-slate-800">
        {formatted}
        {unit && <span className="ml-1.5 text-2xl font-medium text-slate-500">{unit}</span>}
      </div>
      <div className="mt-2.5 text-center text-sm font-medium text-slate-500">{label}</div>
    </div>
  );
}
