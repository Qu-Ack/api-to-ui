import { useState } from "react";
import { ChevronRight, CircleCheck, CircleX, LoaderCircle } from "lucide-react";
import type { ThinkingStep } from "../agent/chatReducer.js";
import { cn } from "../lib/utils.js";

function statusLabel(status: ThinkingStep["status"]): string {
  if (status === "calling") return "running";
  if (status === "error") return "error";
  return "done";
}

function StatusIcon({ status }: { status: ThinkingStep["status"] }) {
  if (status === "calling") return <LoaderCircle className="size-3.5 animate-spin text-slate-400" />;
  if (status === "error") return <CircleX className="size-3.5 text-red-500" />;
  return <CircleCheck className="size-3.5 text-emerald-500" />;
}

/**
 * A collapsible "what did the agent actually do" trace, rendered from
 * tool-call/tool-result/tool-error AgentEvents so the user can see which API
 * operations were invoked to answer their question.
 */
export function ThinkingTrace({ steps }: { steps: ThinkingStep[] }) {
  const [expanded, setExpanded] = useState(false);

  if (steps.length === 0) return null;

  return (
    <div className="mb-2 rounded-lg border border-slate-200 bg-slate-50 text-sm">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-slate-600 hover:text-slate-900"
      >
        <ChevronRight className={cn("size-3.5 transition-transform", expanded && "rotate-90")} />
        <span className="font-medium">Thought for {steps.length} step{steps.length === 1 ? "" : "s"}</span>
      </button>
      <ul className="flex flex-col gap-1 px-3 pb-2">
        {steps.map((step) => (
          <li key={step.toolCallId} className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-slate-700">
              <StatusIcon status={step.status} />
              <code className="text-xs">{step.toolName}</code>
              <span className="text-xs text-slate-400">({statusLabel(step.status)})</span>
            </div>
            {expanded && (
              <pre className="ml-5 max-w-full overflow-x-auto rounded bg-white p-2 text-xs text-slate-600">
                {JSON.stringify(
                  { input: step.input, output: step.output, error: step.error },
                  null,
                  2
                )}
              </pre>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
