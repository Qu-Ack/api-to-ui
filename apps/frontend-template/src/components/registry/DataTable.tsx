export interface DataTableProps {
  title?: string;
  columns: string[];
  rows: Record<string, string>[];
  emptyMessage?: string;
}

export function DataTable({ title, columns, rows, emptyMessage = "No items found." }: DataTableProps) {
  return (
    <div className="w-full">
      {title && <h3 className="mb-2.5 text-sm font-semibold text-slate-800">{title}</h3>}
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">{emptyMessage}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                {columns.map((col) => (
                  <th
                    key={col}
                    className="whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-semibold text-slate-500"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-slate-50/50"}>
                  {columns.map((col) => (
                    <td key={col} className="border-b border-slate-100 px-3 py-2 text-slate-700">
                      {row[col] ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
