/**
 * Grid slot coordinates for the "grid-2x2" layout -- mirrors
 * apps/agent-backend-template/src/catalog/layouts.ts by hand. Needed here so
 * this frontend can lay out an empty canvas before the first `layout`
 * AgentEvent ever arrives.
 */

import type { ActiveLayout, LayoutId } from "./types.js";

export const DEFAULT_LAYOUT_ID: LayoutId = "grid-2x2";

const GRID_2X2_SLOT_IDS = ["r1c1", "r1c2", "r2c1", "r2c2"] as const;

export function emptyActiveLayout(): ActiveLayout {
  return {
    layoutId: DEFAULT_LAYOUT_ID,
    slots: GRID_2X2_SLOT_IDS.map((slotId, i) => ({
      slotId,
      row: Math.floor(i / 2) + 1,
      col: (i % 2) + 1,
      render: null,
    })),
  };
}
