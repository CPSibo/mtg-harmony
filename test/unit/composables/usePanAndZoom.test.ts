import { describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { usePanAndZoom } from '~/composables/usePanAndZoom';

function setup() {
  const scope = effectScope();
  const pz = scope.run(() =>
    usePanAndZoom({ size: { width: 5000, height: 5000 } }),
  )!;
  return pz;
}

// Plain objects: happy-dom's event classes leave some fields unset.
const mouse = (x: number, y: number) =>
  ({ clientX: x, clientY: y, button: 0, preventDefault() {} }) as MouseEvent;
const wheel = (x: number, y: number) =>
  ({
    clientX: x,
    clientY: y,
    deltaY: -100,
    deltaMode: 0,
    ctrlKey: false,
    preventDefault() {},
  }) as WheelEvent;

/** The board point under a screen point. */
const boardPoint = (pz: ReturnType<typeof setup>, x: number, y: number) => ({
  x: (x - pz.position.value.x) / pz.scale.value,
  y: (y - pz.position.value.y) / pz.scale.value,
});

describe('usePanAndZoom', () => {
  it('keeps the point under the cursor fixed when zooming after a pan', () => {
    const pz = setup();
    pz.onMouseDown(mouse(400, 300));
    pz.onMouseMove(mouse(300, 200));
    pz.onMouseUp(mouse(300, 200));

    for (let i = 0; i < 3; i++) {
      const before = boardPoint(pz, 500, 400);
      pz.onWheel(wheel(500, 400));
      const after = boardPoint(pz, 500, 400);
      expect(after.x).toBeCloseTo(before.x);
      expect(after.y).toBeCloseTo(before.y);
    }
  });

  // #170: Tab to a card off screen scrolls the board's wrapper; Board.vue
  // undoes the scroll and pans by it instead.
  it('pans by an offset, within the board, and reports the end', () => {
    const ends: unknown[] = [];
    const scope = effectScope();
    const pz = scope.run(() =>
      usePanAndZoom({
        size: { width: 5000, height: 5000 },
        onEnd: (p) => ends.push(p),
      }),
    )!;
    const start = { ...pz.position.value };

    pz.panBy(-200, 120);

    expect(pz.position.value).toEqual({ x: start.x - 200, y: start.y + 120 });
    expect(ends).toHaveLength(1);

    pz.panBy(1e6, 1e6);
    expect(pz.position.value).toEqual({ x: 0, y: 0 });
  });

  describe('touch', () => {
    const touch = (id: number, x: number, y: number) =>
      ({ identifier: id, clientX: x, clientY: y }) as Touch;
    const touchEvent = (...changed: Touch[]) => {
      let prevented = false;
      const e = {
        changedTouches: changed,
        preventDefault() {
          prevented = true;
        },
      } as unknown as TouchEvent;
      return { e, prevented: () => prevented };
    };

    // The board listens to touchend passively, so the browser can still
    // synthesize clicks; preventDefault there only logs an error.
    it('does not cancel touchend', () => {
      const pz = setup();
      pz.onTouchStart(touchEvent(touch(1, 0, 0)).e);
      const end = touchEvent(touch(1, 0, 0));
      pz.onTouchEnd(end.e);
      expect(end.prevented()).toBe(false);
    });

    it('forgets a canceled touch, so the next one pans', () => {
      const pz = setup();
      pz.onTouchStart(touchEvent(touch(1, 0, 0)).e);
      pz.onTouchCancel(touchEvent(touch(1, 0, 0)).e);

      const start = { ...pz.position.value };
      const scale = pz.scale.value;
      pz.onTouchStart(touchEvent(touch(2, 100, 100)).e);
      pz.onTouchMove(touchEvent(touch(2, 150, 120)).e);
      pz.onTouchEnd(touchEvent(touch(2, 150, 120)).e);
      expect(pz.scale.value).toBe(scale);
      expect(pz.position.value.x).not.toBe(start.x);
    });
  });
});

describe('usePanAndZoom centerOn (#219)', () => {
  it('puts a board point mid-screen, zooming in to at least the minimum', () => {
    const pz = setup();
    pz.scale.value = 0.5;
    pz.centerOn(1200, 3000, 1);
    expect(pz.scale.value).toBe(1);
    const center = boardPoint(
      pz,
      window.innerWidth / 2,
      window.innerHeight / 2,
    );
    expect(center.x).toBeCloseTo(1200);
    expect(center.y).toBeCloseTo(3000);
  });

  it('keeps a closer zoom', () => {
    const pz = setup();
    pz.centerOn(2500, 2500, 1);
    expect(pz.scale.value).toBe(1.5);
  });
});

describe('usePanAndZoom views (#218)', () => {
  const screenCenter = () => ({
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
  });

  it('fits a rect: centered on screen, as big as fits', () => {
    const pz = setup();
    const rect = { x: 1000, y: 2000, width: 800, height: 400 };
    pz.fitRect(rect);

    const center = boardPoint(pz, screenCenter().x, screenCenter().y);
    expect(center.x).toBeCloseTo(1400);
    expect(center.y).toBeCloseTo(2200);
    // The rect fits inside the window with room to spare.
    expect(rect.width * pz.scale.value).toBeLessThan(window.innerWidth);
    expect(rect.height * pz.scale.value).toBeLessThan(window.innerHeight);
  });

  it("doesn't zoom in past the default scale on a small rect", () => {
    const pz = setup();
    pz.fitRect({ x: 2500, y: 2500, width: 10, height: 10 });
    expect(pz.scale.value).toBe(1.5);
  });

  it('reports the new view when done', () => {
    const ends: unknown[] = [];
    const pz = effectScope().run(() =>
      usePanAndZoom({
        size: { width: 5000, height: 5000 },
        onEnd: (p) => ends.push(p),
      }),
    )!;
    pz.fitRect({ x: 1000, y: 1000, width: 500, height: 500 });
    expect(ends).toHaveLength(1);
  });

  it('resets to the middle of the board at the default scale', () => {
    const pz = setup();
    pz.fitRect({ x: 0, y: 0, width: 4000, height: 4000 });
    pz.resetView();

    expect(pz.scale.value).toBe(1.5);
    const center = boardPoint(pz, screenCenter().x, screenCenter().y);
    expect(center.x).toBeCloseTo(2500);
    expect(center.y).toBeCloseTo(2500);
  });

  describe('gliding to a view (#110)', () => {
    it('slides there over time, reporting the end once', async () => {
      const ends: unknown[] = [];
      const pz = effectScope().run(() =>
        usePanAndZoom({
          size: { width: 5000, height: 5000 },
          onEnd: (p) => ends.push(p),
        }),
      )!;
      const target = {
        x: pz.position.value.x - 200,
        y: pz.position.value.y - 100,
        scale: 1,
      };

      pz.glideTo(target, 100);
      // Not there at once: it slides.
      expect(pz.scale.value).not.toBe(1);

      await vi.waitFor(() => expect(pz.scale.value).toBe(1));
      expect(pz.position.value).toEqual({ x: target.x, y: target.y });
      expect(ends).toHaveLength(1);
    });

    it('jumps there with no duration, as under reduced motion', () => {
      const pz = setup();
      const target = {
        x: pz.position.value.x + 50,
        y: pz.position.value.y,
        scale: 2,
      };
      pz.glideTo(target, 0);
      expect(pz.scale.value).toBe(2);
      expect(pz.position.value).toEqual({ x: target.x, y: target.y });
    });
  });
});

describe('usePanAndZoom, from the 1.0 review (#341)', () => {
  it.each([0.5, 1.5, 3])('reports the center of the view at %s×', (scale) => {
    const pz = setup();
    pz.glideTo({ x: -1000, y: -900, scale }, 0);
    const middle = boardPoint(
      pz,
      window.innerWidth / 2,
      window.innerHeight / 2,
    );
    expect(pz.center().x).toBeCloseTo(middle.x);
    expect(pz.center().y).toBeCloseTo(middle.y);
  });

  it('keeps panning from where a wheel zoom mid-pan left it', () => {
    const pz = setup();
    pz.onMouseDown(mouse(400, 300));
    pz.onMouseMove(mouse(390, 300));
    pz.onWheel(wheel(390, 300));
    const zoomed = { ...pz.position.value };
    pz.onMouseMove(mouse(385, 302));
    expect(pz.position.value.x).toBeCloseTo(zoomed.x - 5);
    expect(pz.position.value.y).toBeCloseTo(zoomed.y + 2);
  });

  it('keeps the board filling a window that grows', async () => {
    const { innerWidth, innerHeight } = window;
    const pz = setup();
    pz.panBy(-1e6, -1e6);
    try {
      Object.assign(window, { innerWidth: 6000, innerHeight: 5500 });
      window.dispatchEvent(new Event('resize'));
      await nextTick();
      expect(pz.scale.value).toBeGreaterThanOrEqual(6000 / 5000);
      expect(
        pz.position.value.x + 5000 * pz.scale.value,
      ).toBeGreaterThanOrEqual(6000);
      expect(
        pz.position.value.y + 5000 * pz.scale.value,
      ).toBeGreaterThanOrEqual(5500);
    } finally {
      Object.assign(window, { innerWidth, innerHeight });
      window.dispatchEvent(new Event('resize'));
    }
  });
});
