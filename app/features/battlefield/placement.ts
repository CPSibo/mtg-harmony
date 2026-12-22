import type { ElementSize, Position } from '@vueuse/core';

/** A rectangle in board pixels. */
export interface Rect extends Position, ElementSize {}

/** Space kept between a new stack and its neighbors, in board pixels. */
const GAP = 16;

/** How much of a new stack must land inside the view. */
const MIN_VISIBLE_SHARE = 0.75;

/** The step between layers of the spiral, in board pixels. */
const LAYER_OFFSET = 40;

/** The board canvas, in board pixels. */
export const BOARD_SIZE = Object.freeze({ width: 5000, height: 5000 });

/** `p`, moved as little as it takes for a stack of `size` to be on the board. */
export function keepOnBoard(p: Position, size: ElementSize): Position {
  const clamp = (v: number, hi: number) => Math.min(Math.max(v, 0), hi);
  return {
    x: clamp(p.x, BOARD_SIZE.width - size.width),
    y: clamp(p.y, BOARD_SIZE.height - size.height),
  };
}

/**
 * `from` moved by `by`, or the other way on an axis where that would run off
 * the board (#340): panning stops at the edge, so a card past it is lost.
 */
export function stepOnBoard(
  from: Position,
  by: Position,
  size: ElementSize,
): Position {
  const step = (v: number, d: number, hi: number) =>
    v + d >= 0 && v + d <= hi ? v + d : v - d;
  return keepOnBoard(
    {
      x: step(from.x, by.x, BOARD_SIZE.width - size.width),
      y: step(from.y, by.y, BOARD_SIZE.height - size.height),
    },
    size,
  );
}

/** The smallest rect covering all of `rects`, or null for none. */
export function boundingRect(rects: readonly Rect[]): Rect | null {
  if (!rects.length) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const r of rects) {
    left = Math.min(left, r.x);
    top = Math.min(top, r.y);
    right = Math.max(right, r.x + r.width);
    bottom = Math.max(bottom, r.y + r.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function overlaps(a: Rect, b: Rect) {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

function visibleArea(r: Rect, view: Rect) {
  const w =
    Math.min(r.x + r.width, view.x + view.width) - Math.max(r.x, view.x);
  const h =
    Math.min(r.y + r.height, view.y + view.height) - Math.max(r.y, view.y);
  return Math.max(0, w) * Math.max(0, h);
}

function grow(r: Rect, by: number): Rect {
  return {
    x: r.x - by,
    y: r.y - by,
    width: r.width + by * 2,
    height: r.height + by * 2,
  };
}

/** Slot offsets in rings around (0, 0), nearest first. */
function spiral(rings: number): Position[] {
  const slots: Position[] = [{ x: 0, y: 0 }];
  for (let ring = 1; ring <= rings; ring++) {
    const ringSlots: Position[] = [];
    for (let x = -ring; x <= ring; x++) {
      for (let y = -ring; y <= ring; y++) {
        if (Math.max(Math.abs(x), Math.abs(y)) === ring)
          ringSlots.push({ x, y });
      }
    }
    // Sides before corners.
    ringSlots.sort((a, b) => a.x ** 2 + a.y ** 2 - (b.x ** 2 + b.y ** 2));
    slots.push(...ringSlots);
  }
  return slots;
}

/**
 * Shifts for each layer of the spiral: multiples of {@link LAYER_OFFSET} on
 * each axis, under half a step, so no two layers coincide. No shift first,
 * then nearest first, down and right before up and left.
 */
function layerShifts(step: Position): Position[] {
  const offsets = (span: number) => {
    const n = Math.floor((span / 2 - 1) / LAYER_OFFSET);
    return Array.from({ length: n * 2 + 1 }, (_, i) => (i - n) * LAYER_OFFSET);
  };
  const shifts = offsets(step.x).flatMap((x) =>
    offsets(step.y).map((y) => ({ x, y })),
  );
  const rank = (p: Position) =>
    Math.max(Math.abs(p.x), Math.abs(p.y)) * 4 -
    Math.sign(p.x) -
    Math.sign(p.y);
  return shifts.sort((a, b) => rank(a) - rank(b));
}

/**
 * The top-left corner for a new stack of `size`: the first slot, spiralling
 * out from the middle of `view` in card-sized steps (plus a gap), that has
 * at least 75% of the card in view (not counting `cardInset`) and doesn't overlap another stack. When the view has no such slot, the spiral
 * starts again shifted by a multiple of {@link LAYER_OFFSET} on each axis,
 * nearest shift first, so new cards sit offset from the ones below rather
 * than on top; a slot then only needs no stack already on that spot. Only
 * stacks that touch the view count.
 */
export function findFreeSpot(
  view: Rect,
  occupied: readonly Rect[],
  size: ElementSize,
  /** How much of a stack's left side isn't card (its action buttons). */
  cardInset = 0,
): Position {
  const middle = {
    x: view.x + (view.width - size.width) / 2,
    y: view.y + (view.height - size.height) / 2,
  };
  if (size.width > view.width || size.height > view.height) return middle;

  const nearby = occupied.filter((r) => overlaps(grow(r, GAP), view));
  const step = { x: size.width + GAP, y: size.height + GAP };
  const rings =
    Math.ceil(Math.max(view.width / step.x, view.height / step.y) / 2) + 1;
  const slots = spiral(rings);
  const shifts = layerShifts(step);
  const cardArea = (size.width - cardInset) * size.height;

  for (const [layer, shift] of shifts.entries()) {
    for (const slot of slots) {
      const spot = {
        x: middle.x + slot.x * step.x + shift.x,
        y: middle.y + slot.y * step.y + shift.y,
      };
      const rect = { ...spot, ...size };
      const card = {
        ...rect,
        x: rect.x + cardInset,
        width: rect.width - cardInset,
      };
      if (visibleArea(card, view) < cardArea * MIN_VISIBLE_SHARE) continue;

      const taken =
        layer === 0
          ? nearby.some((r) => overlaps(r, rect))
          : nearby.some(
              (r) =>
                Math.abs(r.x - spot.x) < LAYER_OFFSET / 2 &&
                Math.abs(r.y - spot.y) < LAYER_OFFSET / 2,
            );
      if (!taken) return spot;
    }
  }
  return middle;
}
