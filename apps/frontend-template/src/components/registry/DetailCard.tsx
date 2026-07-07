export interface DetailCardField {
  label: string;
  value: string;
}

export interface DetailCardProps {
  title?: string;
  fields: DetailCardField[];
}

export function DetailCard({ title, fields }: DetailCardProps) {
  return (
    <div className="w-full overflow-hidden rounded-lg border border-slate-200">
      {title && (
        <h3 className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800">
          {title}
        </h3>
      )}
      <dl className="m-0">
        {fields.map((f, i) => (
          <div
            key={i}
            className={`flex px-4 py-2.5 ${i < fields.length - 1 ? "border-b border-slate-100" : ""}`}
          >
            <dt className="w-36 min-w-36 pr-3 text-xs font-semibold text-slate-500">{f.label}</dt>
            <dd className="m-0 flex-1 break-words text-sm text-slate-700">{f.value || "—"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
