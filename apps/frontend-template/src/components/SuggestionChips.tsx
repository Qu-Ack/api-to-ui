import type { ActionSuggestion } from "../agent/types.js";
import { Button } from "./ui/Button.js";

export interface SuggestionChipsProps {
  suggestions: ActionSuggestion[];
  onSelect: (suggestion: ActionSuggestion) => void;
}

/**
 * Deterministic "you might also want to..." chips, rendered from a
 * `suggestions` AgentEvent. Clicking one sends its label as the next
 * message straight away rather than merely pre-filling the input, keeping
 * the interaction to a single click.
 */
export function SuggestionChips({ suggestions, onSelect }: SuggestionChipsProps) {
  if (suggestions.length === 0) return null;

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {suggestions.map((suggestion) => (
        <Button
          key={suggestion.toolName}
          type="button"
          variant="chip"
          size="sm"
          onClick={() => onSelect(suggestion)}
        >
          {suggestion.label}
        </Button>
      ))}
    </div>
  );
}
