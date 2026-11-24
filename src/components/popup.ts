export interface PopupAnchor {
  left: number;
  top: number;
  bottom: number;
  width: number;
}

const GAP = 6;
const MARGIN = 8;

/**
 * Viewport position for a popup next to an anchor: below it and centred on it, or above it when there is no room below,
 * and always inside the viewport with `MARGIN` px to spare.
 */
export function placePopup(
  anchor: PopupAnchor,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
): { left: number; top: number } {
  const left = Math.max(MARGIN, Math.min(anchor.left + anchor.width / 2 - size.width / 2, viewport.width - size.width - MARGIN));
  let top = anchor.bottom + GAP;
  if (top + size.height > viewport.height - MARGIN) top = anchor.top - GAP - size.height;
  return { left, top: Math.max(MARGIN, Math.min(top, viewport.height - size.height - MARGIN)) };
}
