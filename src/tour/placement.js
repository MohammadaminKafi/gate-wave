/** Where the guided tour's card goes next to the highlighted element (viewport pixels). */

/** Space between the highlighted element and the card. */
export const GAP = 12;
/** Smallest distance between the card and the edge of the window. */
export const EDGE = 8;
/** Below this window width the card is docked at the bottom of the screen. */
export const DOCK_WIDTH = 640;

/**
 * @param {{ top: number, left: number, right: number, bottom: number } | null} target
 *   the highlighted rectangle, or null when nothing is highlighted
 * @param {{ width: number, height: number }} card
 * @param {{ width: number, height: number, top?: number }} view  the window; `top` is the
 *   height covered by the sticky header
 * @returns {{ mode: 'dock' } | { mode: 'center'|'side'|'below'|'above'|'corner', top: number, left: number }}
 */
export function placeCard(target, card, view) {
  if (view.width < DOCK_WIDTH) return { mode: 'dock' };
  const minY = Math.max(EDGE, view.top ?? 0);
  const clampX = (x) => Math.round(Math.max(EDGE, Math.min(view.width - card.width - EDGE, x)));
  const clampY = (y) => Math.round(Math.max(minY, Math.min(view.height - card.height - EDGE, y)));
  if (!target) {
    return {
      mode: 'center',
      left: clampX((view.width - card.width) / 2),
      top: clampY((view.height - card.height) / 2),
    };
  }

  // Beside the target when there is room: the card then covers nothing the step is about.
  const spaceLeft = target.left;
  const spaceRight = view.width - target.right;
  if (Math.max(spaceLeft, spaceRight) >= card.width + GAP + EDGE) {
    const left = spaceRight >= spaceLeft ? target.right + GAP : target.left - GAP - card.width;
    return { mode: 'side', left: Math.round(left), top: clampY(target.top) };
  }

  const left = clampX((target.left + target.right - card.width) / 2);
  if (view.height - target.bottom >= card.height + GAP + EDGE) {
    return { mode: 'below', left, top: Math.round(target.bottom + GAP) };
  }
  if (target.top - minY >= card.height + GAP) {
    return { mode: 'above', left, top: Math.round(target.top - GAP - card.height) };
  }

  // No room anywhere: a bottom corner, away from the middle of the target.
  const middle = (target.left + target.right) / 2;
  return {
    mode: 'corner',
    left: middle > view.width / 2 ? EDGE * 2 : Math.round(view.width - card.width - EDGE * 2),
    top: clampY(view.height - card.height - EDGE * 2),
  };
}
