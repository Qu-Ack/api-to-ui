/**
 * Layout catalog — the single source of truth for every canvas layout.
 *
 * To add a layout:
 *   1. Add a LayoutDef entry below (id, type, slots with coordinates, description).
 *   2. Add the React layout container in client/src/components/LayoutPanel.tsx.
 *
 * Everything here is automatically picked up by the slot picker prompt,
 * slot validation, and the slot transformer — no other files need changing.
 */

import type { LayoutId } from "../types.js";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SlotDef {
  /** Slot identifier, encodes coordinates: "r1c1", "r1c2", etc. */
  id: string;
  /** 1-indexed row position. */
  row: number;
  /** Number of columns this slot spans (default 1). */
  colSpan?: number;
  /** 1-indexed column position. */
  col: number;
  /** Human-readable label for LLM prompts and UI. */
  label: string;
}

export interface GridLayoutDef {
  id: LayoutId;
  type: "grid";
  rows: number;
  cols: number;
  description: string;
  slots: SlotDef[];
}

/** Union-ready for future layout types (e.g. "sidebar"). */
export type LayoutDef = GridLayoutDef;

// ── Layout definitions ────────────────────────────────────────────────────────

export const LAYOUTS: LayoutDef[] = [
  {
    id: "grid-2x2",
    type: "grid",
    rows: 2,
    cols: 2,
    description: "2×2 grid of four equal slots",
    slots: [
      { id: "r1c1", row: 1, col: 1, label: "Top Left"     },
      { id: "r1c2", row: 1, col: 2, label: "Top Right"    },
      { id: "r2c1", row: 2, col: 1, label: "Bottom Left"  },
      { id: "r2c2", row: 2, col: 2, label: "Bottom Right" },
    ],
  },
];

// ── Derived exports ───────────────────────────────────────────────────────────

/** All valid layout IDs. Stays in sync with LAYOUTS automatically. */
export const ALL_LAYOUT_IDS: LayoutId[] = LAYOUTS.map((l) => l.id);

/** All valid slot IDs across all layouts (deduplicated). */
export const ALL_SLOT_IDS: string[] = [
  ...new Set(LAYOUTS.flatMap((l) => l.slots.map((s) => s.id))),
];

/** O(1) layout lookup by id. */
export const LAYOUT_MAP: Record<LayoutId, LayoutDef> = Object.fromEntries(
  LAYOUTS.map((l) => [l.id, l])
) as Record<LayoutId, LayoutDef>;

/** The default layout used when no layout is active. */
export const DEFAULT_LAYOUT_ID: LayoutId = LAYOUTS[0].id;
