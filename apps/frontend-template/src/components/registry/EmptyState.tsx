export interface EmptyStateProps {
  message: string;
  hint?: string;
}

export function EmptyState({ message, hint }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-slate-400">
      <div className="mb-3 text-3xl opacity-50">○</div>
      <p className="m-0 text-center text-sm font-medium text-slate-500">{message}</p>
      {hint && <p className="mt-2 text-center text-xs text-slate-400">{hint}</p>}
    </div>
  );
}
