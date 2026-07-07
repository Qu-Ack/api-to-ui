import type { StoredToolDef } from "../types.js";

export interface ActionSuggestion {
  toolName: string;
  label: string;
}

/**
 * Normalizes an OpenAPI-style path into its "resource" grouping key: the
 * first non-parameter path segment, so `/todos` and `/todos/{id}` (and every
 * method on either) are treated as the same resource for suggestion
 * purposes.
 */
function resourceKey(path: string): string {
  const firstSegment = path.split("/").find((segment) => segment.length > 0);
  return firstSegment ?? path;
}

function humanizeToolName(name: string): string {
  const spaced = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Deterministic, LLM-free "what might the user want to do next" suggestions:
 * after a tool call, suggest sibling operations on the same resource (e.g.
 * after GET /todos -> suggest POST /todos; after GET /todos/{id} -> suggest
 * PATCH/DELETE /todos/{id}), excluding whatever was just called.
 */
export function suggestNextActions(tools: StoredToolDef[], calledToolNames: string[]): ActionSuggestion[] {
  if (calledToolNames.length === 0) return [];

  const byName = new Map(tools.map((t) => [t.name, t]));
  const calledResourceKeys = new Set<string>();

  for (const name of calledToolNames) {
    const tool = byName.get(name);
    if (tool) calledResourceKeys.add(resourceKey(tool.endpoint.path));
  }

  if (calledResourceKeys.size === 0) return [];

  const calledNames = new Set(calledToolNames);
  const seen = new Set<string>();
  const suggestions: ActionSuggestion[] = [];

  for (const tool of tools) {
    if (calledNames.has(tool.name)) continue;
    if (!calledResourceKeys.has(resourceKey(tool.endpoint.path))) continue;
    if (seen.has(tool.name)) continue;

    seen.add(tool.name);
    suggestions.push({ toolName: tool.name, label: humanizeToolName(tool.name) });
  }

  return suggestions;
}
