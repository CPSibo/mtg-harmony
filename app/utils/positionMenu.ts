// Places a menu next to an element or at a point (#306): our own small
// positioner, in place of floating-ui. Not CSS anchor positioning: iOS 26,
// the first to have it, is on only about 78% of iOS devices (November 2026).
// (Chromium's does follow the board's pan and zoom `transform`; checked.)
// Measure the anchor with `getBoundingClientRect()`, which includes it.

export type Side = 'top' | 'bottom' | 'left' | 'right';
export type Align = 'start' | 'center' | 'end';

/** A box in viewport pixels, as `getBoundingClientRect()` gives it. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface MenuPlacement {
  /** An element's rect, or a point (a context menu opens at the pointer). */
  anchor: Rect | { x: number; y: number };
  /** The menu's natural size. */
  menu: { width: number; height: number };
  viewport: { width: number; height: number };
  /** Which side of the anchor it hangs from; flipped when it doesn't fit. */
  side?: Side;
  align?: Align;
  /** The gap from the anchor. A point has none. */
  offset?: number;
  /** The space kept free at the viewport's edges. */
  padding?: number;
}

export interface MenuPosition {
  x: number;
  y: number;
  side: Side;
  /** The room there is for it, to cap its height and scroll the rest. */
  maxHeight: number;
}

const OPPOSITE: Record<Side, Side> = {
  top: 'bottom',
  bottom: 'top',
  left: 'right',
  right: 'left',
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, max));

export function positionMenu({
  anchor,
  menu,
  viewport,
  side = 'bottom',
  align = 'start',
  offset = 4,
  padding = 8,
}: MenuPlacement): MenuPosition {
  // A DOMRect has `x` and `y` too: tell them apart by `left`.
  const isPoint = !('left' in anchor);
  const a: Rect = isPoint
    ? { left: anchor.x, top: anchor.y, right: anchor.x, bottom: anchor.y }
    : anchor;
  const gap = isPoint ? 0 : offset;
  const vertical = side === 'top' || side === 'bottom';

  // The room on each side of the anchor, along the main axis.
  const room: Record<Side, number> = {
    top: a.top - gap - padding,
    bottom: viewport.height - padding - a.bottom - gap,
    left: a.left - gap - padding,
    right: viewport.width - padding - a.right - gap,
  };
  const size = vertical ? menu.height : menu.width;
  const placed =
    size > room[side] && room[OPPOSITE[side]] > room[side]
      ? OPPOSITE[side]
      : side;

  // Only the height is capped: for a side menu, to the viewport's.
  const maxHeight = vertical
    ? Math.max(0, room[placed])
    : viewport.height - 2 * padding;
  const height = Math.min(menu.height, maxHeight);

  // The main axis: against the anchor's side.
  const main = {
    top: a.top - gap - height,
    bottom: a.bottom + gap,
    left: a.left - gap - menu.width,
    right: a.right + gap,
  }[placed];

  // The cross axis: aligned, then shifted to stay inside the viewport.
  const [start, end, length, limit] = vertical
    ? [a.left, a.right, menu.width, viewport.width]
    : [a.top, a.bottom, height, viewport.height];
  const aligned = {
    start,
    center: (start + end - length) / 2,
    end: end - length,
  }[align];
  const cross = Math.max(
    padding,
    clamp(aligned, padding, limit - padding - length),
  );

  return vertical
    ? { x: cross, y: main, side: placed, maxHeight }
    : { x: main, y: cross, side: placed, maxHeight };
}
