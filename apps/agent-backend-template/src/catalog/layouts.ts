/**
 * Layout catalog -- the single source of truth for every canvas layout.
 * Ported near-verbatim from the pre-refactor src/catalog/layouts.ts.
 *
 * To add a layout:
 *   1. Add a LayoutDef entry below (id, type, slots with coordinates, description).
 *   2. Add the React layout container in
 *      apps/frontend-template/src/components/LayoutPanel.tsx.
 *
 * Everything here is automatically picked up by the Director prompt, slot
 * validation, and applyDecisions -- no other files need changing.
 */

import type { ActiveLayout, LayoutDef, LayoutId } from "./types.js";

export const LAYOUTS: LayoutDef[] = [
  {
    id: "grid-2x2",
    type: "grid",
    rows: 2,
    cols: 2,
    description: "2×2 grid of four equal slots",
    slots: [
      { id: "r1c1", row: 1, col: 1, label: "Top Left" },
      { id: "r1c2", row: 1, col: 2, label: "Top Right" },
      { id: "r2c1", row: 2, col: 1, label: "Bottom Left" },
      { id: "r2c2", row: 2, col: 2, label: "Bottom Right" },
    ],
  },
];

export const ALL_LAYOUT_IDS: LayoutId[] = LAYOUTS.map((l) => l.id);

export const ALL_SLOT_IDS: string[] = [...new Set(LAYOUTS.flatMap((l) => l.slots.map((s) => s.id)))];

export const LAYOUT_MAP: Record<LayoutId, LayoutDef> = Object.fromEntries(
  LAYOUTS.map((l) => [l.id, l])
) as Record<LayoutId, LayoutDef>;

export const DEFAULT_LAYOUT_ID: LayoutId = LAYOUTS[0].id;

/** A fresh, empty canvas for the default layout -- every slot cleared. */
export function emptyActiveLayout(): ActiveLayout {
  const def = LAYOUT_MAP[DEFAULT_LAYOUT_ID];
  return {
    layoutId: DEFAULT_LAYOUT_ID,
    slots: def.slots.map((s) => ({ slotId: s.id, row: s.row, col: s.col, colSpan: s.colSpan, render: null })),
  };
}
