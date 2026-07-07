export interface TimelineEvent {
  time: string;
  title: string;
  description?: string;
  tag?: string;
}

export interface TimelineProps {
  title?: string;
  events: TimelineEvent[];
}

function tagClassName(tag: string): string {
  const lower = tag.toLowerCase();
  if (lower.includes("error") || lower.includes("fail") || lower.includes("cancel")) return "bg-red-50 text-red-600";
  if (lower.includes("success") || lower.includes("deliver") || lower.includes("complet")) return "bg-green-50 text-green-600";
  if (lower.includes("pending") || lower.includes("wait")) return "bg-yellow-50 text-yellow-700";
  return "bg-blue-50 text-blue-600";
}

export function Timeline({ title, events }: TimelineProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
      {title && <div className="mb-4 text-sm font-semibold text-slate-800">{title}</div>}
      {events.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-400">No events to display</div>
      ) : (
        <div className="flex flex-col">
          {events.map((event, i) => (
            <div key={i} className="flex min-h-10 gap-3">
              <div className="flex w-4 shrink-0 flex-col items-center pt-1">
                <div className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                {i < events.length - 1 && <div className="mt-1 min-h-4 w-0.5 flex-1 bg-slate-200" />}
              </div>
              <div className="min-w-0 flex-1 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-800">{event.title}</span>
                  {event.tag && (
                    <span className={`rounded-full px-1.5 py-0.5 text-xs font-semibold ${tagClassName(event.tag)}`}>{event.tag}</span>
                  )}
                </div>
                {event.description && <div className="mt-0.5 text-xs leading-relaxed text-slate-500">{event.description}</div>}
                <div className="mt-1 text-xs text-slate-400">{event.time}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
