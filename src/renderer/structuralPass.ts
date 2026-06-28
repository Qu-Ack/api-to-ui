import type { CandidateMatch, ComponentName } from "../types.js";
import { CONTRACT_REGISTRY, isPlainObject } from "./componentContracts.js";

// ── Tree walker ───────────────────────────────────────────────────────────────

/**
 * Recursively evaluates every plain-object node against all contracts.
 * Arrays are evaluated as a whole — we do NOT recurse into array items.
 */
function walk(
  node: unknown,
  path: string,
  results: CandidateMatch[]
): void {
  const qualifying = CONTRACT_REGISTRY
    .filter((c) => c.check(node))
    .map((c) => c.component);

  // Deduplicate (multiple contracts can map to the same component)
  const candidates = [...new Set<ComponentName>(qualifying)];

  if (candidates.length > 0) {
    results.push({ sourcePath: path, node, candidates });
  }

  // Only recurse into plain objects when they have at least one nested (non-primitive)
  // value. Flat objects (all-primitive values like { pending: 43, active: 67 }) are
  // terminal — recursing into their leaves would produce shallow number/string matches
  // that then suppress the parent node via containment resolution.
  if (isPlainObject(node)) {
    const values = Object.values(node);
    const hasNestedStructure = values.some((v) => typeof v === "object" && v !== null);
    if (hasNestedStructure) {
      for (const [key, child] of Object.entries(node)) {
        walk(child, path ? `${path}.${key}` : key, results);
      }
    }
  }
}

// ── Containment resolution ────────────────────────────────────────────────────

function pathDepth(p: string): number {
  return p === "" ? 0 : p.split(".").length;
}

function isAncestorOf(ancestor: string, descendant: string): boolean {
  if (ancestor === "") return descendant !== "";
  return (
    descendant.startsWith(ancestor + ".") ||
    descendant.startsWith(ancestor + "[")
  );
}

/**
 * When a child node is claimed, its ancestor matches are discarded.
 * Deepest path wins.
 */
export function resolveContainment(matches: CandidateMatch[]): CandidateMatch[] {
  const sorted = [...matches].sort(
    (a, b) => pathDepth(b.sourcePath) - pathDepth(a.sourcePath)
  );

  const claimed = new Set<string>();
  const resolved: CandidateMatch[] = [];

  for (const match of sorted) {
    const childAlreadyClaimed = [...claimed].some((claimedPath) =>
      isAncestorOf(match.sourcePath, claimedPath)
    );

    if (!childAlreadyClaimed) {
      resolved.push(match);
      claimed.add(match.sourcePath);
    }
  }

  return resolved;
}

// ── Public entry point ────────────────────────────────────────────────────────

export function runStructuralPass(data: unknown): CandidateMatch[] {
  const raw: CandidateMatch[] = [];
  walk(data, "", raw);
  return resolveContainment(raw);
}
