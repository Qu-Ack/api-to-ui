import type { ActionSuggestion } from "../agent/types.js";
import type { ThinkingStep, TurnStatus } from "../agent/chatReducer.js";
import { cn } from "../lib/utils.js";
import { SuggestionChips } from "./SuggestionChips.js";
import { ThinkingTrace } from "./ThinkingTrace.js";

export interface DisplayMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  thinking?: ThinkingStep[];
  suggestions?: ActionSuggestion[];
  status?: TurnStatus;
  errorMessage?: string;
}

export interface ChatMessageProps {
  message: DisplayMessage;
  onSelectSuggestion: (suggestion: ActionSuggestion) => void;
}

export function ChatMessage({ message, onSelectSuggestion }: ChatMessageProps) {
  const isUser = message.role === "user";

  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[85%]", isUser && "flex flex-col items-end")}>
        {!isUser && <ThinkingTrace steps={message.thinking ?? []} />}
        {message.content ? (
          <div
            className={cn(
              "whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
              isUser ? "bg-slate-900 text-white" : "bg-white text-slate-800 shadow-sm ring-1 ring-slate-200"
            )}
          >
            {message.content}
          </div>
        ) : (
          !isUser &&
          message.status === "streaming" && (
            <div className="rounded-2xl bg-white px-4 py-2.5 shadow-sm ring-1 ring-slate-200" data-testid="typing-indicator">
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
              </span>
            </div>
          )
        )}
        {message.status === "error" && (
          <p className="mt-1 text-xs text-red-500">{message.errorMessage ?? "Something went wrong."}</p>
        )}
        {!isUser && message.status !== "streaming" && (
          <SuggestionChips suggestions={message.suggestions ?? []} onSelect={onSelectSuggestion} />
        )}
      </div>
    </div>
  );
}
