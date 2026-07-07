export interface KanbanCard {
  title: string;
  subtitle?: string;
  tags?: string[];
}

export interface KanbanColumn {
  name: string;
  cards: KanbanCard[];
}

export interface KanbanBoardProps {
  title?: string;
  columns: KanbanColumn[];
}

const COLUMN_COLORS = [
  { header: "bg-blue-100", accentText: "text-blue-600", accentBg: "bg-blue-600" },
  { header: "bg-green-100", accentText: "text-green-600", accentBg: "bg-green-600" },
  { header: "bg-yellow-100", accentText: "text-yellow-700", accentBg: "bg-yellow-700" },
  { header: "bg-red-100", accentText: "text-red-600", accentBg: "bg-red-600" },
  { header: "bg-violet-100", accentText: "text-violet-600", accentBg: "bg-violet-600" },
  { header: "bg-orange-100", accentText: "text-orange-600", accentBg: "bg-orange-600" },
];

export function KanbanBoard({ title, columns }: KanbanBoardProps) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white px-5 py-4">
      {title && <div className="mb-4 text-sm font-semibold text-slate-800">{title}</div>}
      {columns.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-400">No columns to display</div>
      ) : (
        <div
          className="grid min-w-0 gap-3"
          style={{ gridTemplateColumns: `repeat(${Math.min(columns.length, 4)}, minmax(200px, 1fr))` }}
        >
          {columns.map((col, ci) => {
            const color = COLUMN_COLORS[ci % COLUMN_COLORS.length];
            return (
              <div key={col.name} className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                <div className={`flex items-center justify-between px-3.5 py-2.5 ${color.header}`}>
                  <span className={`text-xs font-bold uppercase tracking-wide ${color.accentText}`}>{col.name}</span>
                  <span className={`min-w-5 rounded-full px-1.5 text-center text-xs font-bold text-white ${color.accentBg}`}>
                    {col.cards.length}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-2 px-2.5 pb-3 pt-2.5">
                  {col.cards.length === 0 ? (
                    <div className="py-4 text-center text-xs italic text-slate-300">Empty</div>
                  ) : (
                    col.cards.map((card, ki) => (
                      <div key={ki} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
                        <div className="text-sm font-medium leading-snug text-slate-800">{card.title}</div>
                        {card.subtitle && <div className="mt-1 text-xs text-slate-400">{card.subtitle}</div>}
                        {card.tags && card.tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {card.tags.map((tag, ti) => (
                              <span key={ti} className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
