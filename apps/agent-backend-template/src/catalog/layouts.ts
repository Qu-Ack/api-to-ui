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

import { isPlainObject } from "./helpers.js";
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

/**
 * Parses `AgentRequest.screenContext` back into an `ActiveLayout`. The
 * agent-backend is stateless per request, so the frontend owns canvas state
 * and round-trips it as `screenContext` on every call. Falls back to an
 * empty canvas whenever the value is missing, malformed, or references an
 * unknown layout -- e.g. a fresh session, or a frontend that predates this
 * feature.
 */
export function parseActiveLayout(raw: unknown): ActiveLayout {
  if (raw === null || typeof raw !== "object") return emptyActiveLayout();

  const candidate = raw as Record<string, unknown>;
  const layoutId = candidate.layoutId;
  if (typeof layoutId !== "string" || !(layoutId in LAYOUT_MAP)) return emptyActiveLayout();
  if (!Array.isArray(candidate.slots)) return emptyActiveLayout();

  const def = LAYOUT_MAP[layoutId as LayoutId];
  const bySlotId = new Map<string, unknown>(
    (candidate.slots as unknown[])
      .filter((s): s is Record<string, unknown> => typeof s === "object" && s !== null)
      .map((s) => [s.slotId as string, s])
  );

  const slots = def.slots.map((slotDef) => {
    const raw = bySlotId.get(slotDef.id) as Record<string, unknown> | undefined;
    const render = raw?.render;
    return {
      slotId: slotDef.id,
      row: slotDef.row,
      col: slotDef.col,
      colSpan: slotDef.colSpan,
      render: isPlainObject(render) ? (render as unknown as ActiveLayout["slots"][number]["render"]) : null,
    };
  });

  return { layoutId: layoutId as LayoutId, slots };
}
