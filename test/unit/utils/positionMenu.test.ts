import { describe, expect, it } from 'vitest';
import { positionMenu, type Rect } from '~/utils/positionMenu';

const viewport = { width: 800, height: 600 };
const menu = { width: 200, height: 300 };
const rect = (left: number, top: number, width = 40, height = 40): Rect => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe('positionMenu', () => {
  it('hangs below the anchor, aligned to its start, with the offset', () => {
    expect(
      positionMenu({ anchor: rect(100, 100), menu, viewport, offset: 4 }),
    ).toEqual({ x: 100, y: 144, side: 'bottom', maxHeight: 448 });
  });

  it('takes a DOMRect, which has x and y too, as a rect', () => {
    const anchor = { ...rect(100, 100), x: 100, y: 100, width: 40, height: 40 };
    expect(positionMenu({ anchor, menu, viewport, offset: 4 }).y).toBe(144);
  });

  it('aligns to the center or the end of the anchor', () => {
    const anchor = rect(300, 100, 100);
    expect(
      positionMenu({ anchor, menu, viewport, align: 'center', offset: 0 }).x,
    ).toBe(250);
    expect(
      positionMenu({ anchor, menu, viewport, align: 'end', offset: 0 }).x,
    ).toBe(200);
  });

  it('flips above when it does not fit below and there is more room above', () => {
    const placed = positionMenu({
      anchor: rect(100, 450),
      menu,
      viewport,
      offset: 4,
    });
    expect(placed.side).toBe('top');
    expect(placed.y).toBe(450 - 4 - 300);
    expect(placed.maxHeight).toBe(450 - 4 - 8);
  });

  it('stays below when it does not fit either way but below has more room', () => {
    const tall = { width: 200, height: 500 };
    const placed = positionMenu({
      anchor: rect(100, 200),
      menu: tall,
      viewport,
      offset: 0,
    });
    expect(placed.side).toBe('bottom');
    expect(placed.y).toBe(240);
    // Capped to the room below, padding kept.
    expect(placed.maxHeight).toBe(600 - 8 - 240);
  });

  it('caps the height to the room above after flipping, and keeps to the padding', () => {
    const tall = { width: 200, height: 500 };
    const placed = positionMenu({
      anchor: rect(100, 400),
      menu: tall,
      viewport,
      offset: 0,
    });
    expect(placed).toMatchObject({ side: 'top', y: 8, maxHeight: 392 });
  });

  it('shifts along the cross axis to stay inside the viewport', () => {
    expect(positionMenu({ anchor: rect(700, 100), menu, viewport }).x).toBe(
      800 - 8 - 200,
    );
    expect(
      positionMenu({ anchor: rect(-50, 100), menu, viewport, align: 'start' })
        .x,
    ).toBe(8);
  });

  it('pins to the start padding when it is wider than the viewport', () => {
    const wide = { width: 900, height: 100 };
    expect(
      positionMenu({ anchor: rect(400, 100), menu: wide, viewport }).x,
    ).toBe(8);
  });

  it('opens at a point, as a context menu', () => {
    expect(
      positionMenu({ anchor: { x: 300, y: 200 }, menu, viewport }),
    ).toEqual({ x: 300, y: 200, side: 'bottom', maxHeight: 392 });
    // Near the bottom right corner: flipped up and shifted left.
    expect(
      positionMenu({ anchor: { x: 790, y: 580 }, menu, viewport }),
    ).toEqual({ x: 592, y: 280, side: 'top', maxHeight: 572 });
  });

  it('places at the right or left side, flipping and shifting vertically', () => {
    const anchor = rect(100, 500);
    const right = positionMenu({ anchor, menu, viewport, side: 'right' });
    expect(right).toMatchObject({ side: 'right', x: 144 });
    // Shifted up to fit: its full height fits in the viewport.
    expect(right.y).toBe(600 - 8 - 300);
    expect(right.maxHeight).toBe(584);

    const left = positionMenu({
      anchor: rect(750, 100),
      menu,
      viewport,
      side: 'right',
    });
    expect(left).toMatchObject({ side: 'left', x: 750 - 4 - 200, y: 100 });
  });
});
